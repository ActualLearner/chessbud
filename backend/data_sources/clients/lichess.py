import io

import chess.pgn
import httpx
from backend.data_sources.parser import ParsedGameData, parse_game_pgn


class LichessClient:
    def __init__(self, base_url: str = "https://lichess.org") -> None:
        self.base_url = base_url

    async def fetch_games(self, username: str, max_games: int = 100) -> list[ParsedGameData]:
        headers = {"Accept": "application/x-chess-pgn"}
        games: list[ParsedGameData] = []

        async with httpx.AsyncClient(headers=headers, timeout=20.0) as client:
            resp = await client.get(
                f"{self.base_url}/api/games/user/{username}",
                params={"max": max_games, "opening": "true"},
            )
            if resp.status_code != 200:
                return []

            stream = io.StringIO(resp.text)
            while True:
                game = chess.pgn.read_game(stream)
                if not game:
                    break

                site = str(game.headers.get("Site", ""))
                external_id = site.rstrip("/").split("/")[-1] if site else ""
                if not external_id:
                    continue

                pgn_str = str(game)
                parsed = parse_game_pgn(
                    pgn_text=pgn_str,
                    username=username,
                    external_id=external_id,
                )
                if parsed:
                    games.append(parsed)

        return games
