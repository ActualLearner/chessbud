from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlmodel import Field, SQLModel


class TacticalPuzzle(SQLModel, table=True):
    __tablename__ = "tactical_puzzles"  # type: ignore[assignment]

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    player_id: uuid.UUID | None = Field(default=None, foreign_key="players.id", index=True)
    source_game_id: uuid.UUID | None = Field(default=None, foreign_key="games.id")
    title: str
    motif: str
    difficulty: str = "Intermediate"
    rating: int = 1400
    fen: str
    solution_moves_json: str
    explanation: str
    hint_text: str
    is_personal: bool = False
    attempts_count: int = 0
    solved_count: int = 0
    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))


class PuzzleAttempt(SQLModel, table=True):
    __tablename__ = "puzzle_attempts"  # type: ignore[assignment]

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    player_id: uuid.UUID = Field(foreign_key="players.id", index=True)
    puzzle_id: uuid.UUID = Field(foreign_key="tactical_puzzles.id", index=True)
    solved: bool = False
    moves_played_json: str = "[]"
    attempted_at: datetime = Field(default_factory=lambda: datetime.now(UTC))


class PuzzlePublic(SQLModel):
    id: uuid.UUID
    source_game_id: uuid.UUID | None = None
    title: str
    motif: str
    difficulty: str
    rating: int
    fen: str
    solution_length: int
    hint_text: str
    explanation: str
    is_personal: bool
    attempts_count: int
    solved_count: int
    solved_by_player: bool = False


class PuzzleStatsResponse(SQLModel):
    tactical_rating: int
    total_solved: int
    total_attempts: int
    personal_puzzles: int
    puzzles: list[PuzzlePublic]


class PuzzleAttemptRequest(SQLModel):
    moves: list[str]


class PuzzleAttemptResponse(SQLModel):
    status: str  # "solved" | "continue" | "wrong_move"
    correct: bool
    next_move: str | None = None
    explanation: str | None = None
    tactical_rating: int


class GeneratePuzzlesResponse(SQLModel):
    created_count: int
    puzzles: list[PuzzlePublic]
