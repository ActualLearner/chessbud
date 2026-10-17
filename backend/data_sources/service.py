import uuid
from datetime import UTC, datetime

from backend.core import database
from backend.data_sources.clients.chessdotcom import ChessDotComClient
from backend.data_sources.clients.lichess import LichessClient
from backend.data_sources.models import DataSource, DataSourceType, Game
from backend.data_sources.parser import ParsedGameData
from sqlmodel import Session, select


async def sync_data_source(
    data_source_id: uuid.UUID,
    player_id: uuid.UUID,
    db_session: Session | None = None,
) -> None:
    session = db_session if db_session is not None else Session(database.engine)
    try:
        ds = session.get(DataSource, data_source_id)
        if not ds:
            return

        parsed_games: list[ParsedGameData] = []
        if ds.type == DataSourceType.chessdotcom:
            client = ChessDotComClient()
            parsed_games = await client.fetch_games(ds.username)
        elif ds.type == DataSourceType.lichess:
            client = LichessClient()
            parsed_games = await client.fetch_games(ds.username)

        for g in parsed_games:
            existing = session.exec(
                select(Game).where(
                    Game.player_id == player_id,
                    Game.data_source_id == data_source_id,
                    Game.external_id == g.external_id,
                )
            ).first()
            if not existing:
                new_game = Game(
                    player_id=player_id,
                    data_source_id=data_source_id,
                    external_id=g.external_id,
                    pgn=g.pgn,
                    result=g.result,
                    opening_eco=g.opening_eco,
                    opening_name=g.opening_name,
                    player_color=g.player_color,
                    player_elo=g.player_elo,
                    played_at=g.played_at,
                )
                session.add(new_game)

        ds.last_synced_at = datetime.now(UTC)
        session.add(ds)
        session.commit()
    finally:
        if db_session is None:
            session.close()
