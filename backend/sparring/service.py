import io
from datetime import UTC, datetime

import chess
import chess.pgn
from backend.data_sources.models import DataSource, DataSourceType, Game
from backend.sparring.models import SparringSession
from sqlmodel import Session, select


def save_completed_game(
    session_db: Session,
    sparring_session: SparringSession,
    pgn_text: str,
    result: str,
) -> Game:
    """Store the finished game on the session and as a reviewable Game row."""
    sparring_session.pgn = pgn_text
    sparring_session.result = result
    sparring_session.ended_at = datetime.now(UTC)
    session_db.add(sparring_session)

    # Ensure chessbud data source exists for player
    ds_stmt = select(DataSource).where(
        DataSource.player_id == sparring_session.player_id,
        DataSource.type == DataSourceType.chessbud,
    )
    chessbud_ds = session_db.exec(ds_stmt).first()
    if not chessbud_ds:
        chessbud_ds = DataSource(
            player_id=sparring_session.player_id,
            type=DataSourceType.chessbud,
            username="ChessBud",
            last_synced_at=datetime.now(UTC),
        )
        session_db.add(chessbud_ds)
        session_db.flush()

    # Parse PGN headers for ECO and opening name
    game = chess.pgn.read_game(io.StringIO(pgn_text))
    eco = game.headers.get("ECO") if game else None
    opening_name = game.headers.get("Opening") if game else None

    # Check if a Game row for this session already exists
    ext_id = f"sparring-{sparring_session.id}"
    game_stmt = select(Game).where(
        Game.player_id == sparring_session.player_id,
        Game.external_id == ext_id,
    )
    existing_game = session_db.exec(game_stmt).first()
    if existing_game:
        existing_game.pgn = pgn_text
        existing_game.result = result
        existing_game.opening_eco = eco
        existing_game.opening_name = opening_name
        session_db.add(existing_game)
        saved = existing_game
    else:
        new_game = Game(
            player_id=sparring_session.player_id,
            data_source_id=chessbud_ds.id,
            external_id=ext_id,
            pgn=pgn_text,
            result=result,
            opening_eco=eco,
            opening_name=opening_name,
            player_color=sparring_session.player_color,
            played_at=sparring_session.ended_at or datetime.now(UTC),
        )
        session_db.add(new_game)
        saved = new_game
    session_db.commit()
    session_db.refresh(saved)
    return saved


def find_saved_game(session_db: Session, sparring_session: SparringSession) -> Game | None:
    """The Game row created when this sparring session finished, if any."""
    return session_db.exec(
        select(Game).where(
            Game.player_id == sparring_session.player_id,
            Game.external_id == f"sparring-{sparring_session.id}",
        )
    ).first()
