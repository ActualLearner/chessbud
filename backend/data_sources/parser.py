import io
from dataclasses import dataclass
from datetime import UTC, datetime

import chess.pgn
from backend.data_sources.models import PlayerColor


@dataclass
class ParsedGameData:
    external_id: str
    pgn: str
    result: str
    opening_eco: str | None
    opening_name: str | None
    player_color: PlayerColor
    played_at: datetime


def parse_game_pgn(
    pgn_text: str,
    username: str,
    external_id: str,
    played_at: datetime | None = None,
) -> ParsedGameData | None:
    game = chess.pgn.read_game(io.StringIO(pgn_text))
    if not game:
        return None

    white = str(game.headers.get("White", "")).lower()
    player_color = PlayerColor.white if username.lower() == white else PlayerColor.black

    opening_eco = game.headers.get("ECO") or None
    opening_name = game.headers.get("Opening") or None

    if not opening_name and game.headers.get("ECOUrl"):
        url = str(game.headers.get("ECOUrl"))
        parts = url.rstrip("/").split("/")
        if parts:
            import re
            slug = parts[-1].replace("-", " ")
            slug = re.sub(r"\s+\d+\.{1,3}.*$", "", slug).strip()
            if slug:
                opening_name = slug

    if not opening_name and opening_eco:
        from backend.core.openings import get_opening_name_from_eco
        opening_name = get_opening_name_from_eco(opening_eco)

    result = str(game.headers.get("Result", "*"))

    if not played_at:
        date_str = game.headers.get("UTCDate") or game.headers.get("Date")
        time_str = game.headers.get("UTCTime") or "00:00:00"
        if date_str and "?" not in date_str:
            try:
                dt = datetime.strptime(f"{date_str} {time_str}", "%Y.%m.%d %H:%M:%S")
                played_at = dt.replace(tzinfo=UTC)
            except ValueError:
                played_at = datetime.now(UTC)
        else:
            played_at = datetime.now(UTC)

    return ParsedGameData(
        external_id=external_id,
        pgn=pgn_text.strip(),
        result=result,
        opening_eco=opening_eco,
        opening_name=opening_name,
        player_color=player_color,
        played_at=played_at,
    )
