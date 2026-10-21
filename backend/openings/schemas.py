from __future__ import annotations

from sqlmodel import SQLModel


class MoveTreeEntry(SQLModel):
    san: str
    uci: str
    next_fen: str
    games: int = 0
    wins: int = 0
    draws: int = 0
    losses: int = 0
    win_rate: float = 0.0
    is_theory: bool = False
    theory_note: str | None = None
    eco: str | None = None
    opening_name: str | None = None


class OpeningTreeResponse(SQLModel):
    fen: str
    fen_key: str
    eco: str | None = None
    opening_name: str
    total_matching_games: int
    moves: list[MoveTreeEntry]


class OpeningTrapItem(SQLModel):
    id: str
    eco: str
    name: str
    side: str
    difficulty: str
    moves: list[str]
    trigger_fen: str
    punishment: str
    explanation: str
