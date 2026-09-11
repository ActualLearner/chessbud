from datetime import UTC, datetime
from typing import Any, cast

import httpx
from backend.data_sources.parser import ParsedGameData, parse_game_pgn


class ChessDotComClient:
    def __init__(self, base_url: str = "https://api.chess.com") -> None:
        self.base_url = base_url

    async def fetch_games(self, username: str) -> list[ParsedGameData]:
        headers = {"User-Agent": "ChessBud/1.0 (contact@chessbud.local)"}
        games: list[ParsedGameData] = []

        async with httpx.AsyncClient(headers=headers, timeout=20.0) as client:
            archives_resp = await client.get(
                f"{self.base_url}/pub/player/{username}/games/archives"
            )
            if archives_resp.status_code != 200:
                return []

            archives_data = cast(dict[str, Any], archives_resp.json())
            archive_urls = cast(list[str], archives_data.get("archives", []))

            # Fetch each archive (latest first)
            for archive_url in reversed(archive_urls):
                resp = await client.get(archive_url)
                if resp.status_code != 200:
                    continue

                month_data = cast(dict[str, Any], resp.json())
                raw_games = cast(list[dict[str, Any]], month_data.get("games", []))

                for raw_game in raw_games:
                    pgn = str(raw_game.get("pgn", ""))
                    if not pgn:
                        continue

                    url = str(raw_game.get("url", ""))
                    external_id = url.rstrip("/").split("/")[-1] if url else ""
                    if not external_id:
                        continue

                    end_time = raw_game.get("end_time")
                    played_at = (
                        datetime.fromtimestamp(float(end_time), tz=UTC) if end_time else None
                    )

                    parsed = parse_game_pgn(
                        pgn_text=pgn,
                        username=username,
                        external_id=external_id,
                        played_at=played_at,
                    )
                    if parsed:
                        games.append(parsed)

        return games
