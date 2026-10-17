import io
import re
from dataclasses import dataclass, field
from datetime import UTC, datetime

import chess
import chess.pgn
from backend.data_sources.models import PlayerColor

_CLK_RE = re.compile(r"\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]")


@dataclass
class ParsedGameData:
    external_id: str
    pgn: str
    result: str
    opening_eco: str | None
    opening_name: str | None
    player_color: PlayerColor
    played_at: datetime
    player_elo: int | None = None
    moves_san: list[str] = field(default_factory=list)


def _parse_int_elo(raw: str | None) -> int | None:
    if not raw:
        return None
    cleaned = raw.strip()
    if cleaned.isdigit():
        val = int(cleaned)
        return val if 100 <= val <= 3500 else None
    return None


def extract_player_clocks(pgn_text: str, player_color: PlayerColor) -> list[float]:
    """Extract remaining clock times (seconds) for *player_color* from PGN [%clk] tags."""
    game = chess.pgn.read_game(io.StringIO(pgn_text))
    if not game:
        return []
    target_turn = chess.WHITE if player_color == PlayerColor.white else chess.BLACK
    clocks: list[float] = []
    node = game
    board = game.board()
    while node.variations:
        next_node = node.variations[0]
        if board.turn == target_turn and next_node.comment:
            m = _CLK_RE.search(next_node.comment)
            if m:
                sec = int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))
                clocks.append(sec)
        board.push(next_node.move)
        node = next_node
    return clocks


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

    elo_header = "WhiteElo" if player_color == PlayerColor.white else "BlackElo"
    player_elo = _parse_int_elo(game.headers.get(elo_header))

    opening_eco = game.headers.get("ECO") or None
    opening_name = game.headers.get("Opening") or None

    if not opening_name and game.headers.get("ECOUrl"):
        url = str(game.headers.get("ECOUrl"))
        parts = url.rstrip("/").split("/")
        if parts:
            slug = parts[-1].replace("-", " ")
            slug = re.sub(r"\s+\d+\.{1,3}.*$", "", slug).strip()
            if slug:
                opening_name = slug

    if not opening_name and opening_eco:
        from backend.core.openings import get_opening_name_from_eco

        opening_name = get_opening_name_from_eco(opening_eco)

    result = str(game.headers.get("Result", "*"))

    board = game.board()
    moves_san: list[str] = []
    for move in game.mainline_moves():
        moves_san.append(board.san(move))
        board.push(move)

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
        player_elo=player_elo,
        moves_san=moves_san,
    )
