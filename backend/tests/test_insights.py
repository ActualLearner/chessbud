import uuid
from datetime import UTC, datetime
from typing import Any
from unittest.mock import AsyncMock, patch

import httpx
from backend.core import database
from backend.data_sources.models import Game, PlayerColor
from backend.insights.engine import calculate_confidence
from backend.insights.schemas import ConfidenceScore
from fastapi.testclient import TestClient
from sqlmodel import Session

CARO_KANN_LOSS_PGN = """[Event "Live Chess"]
[Site "https://lichess.org/caro1"]
[Date "2026.01.01"]
[White "Opponent"]
[Black "TestPlayer"]
[Result "1-0"]
[ECO "B12"]
[Opening "Caro-Kann Defense"]
[Termination "Normal"]

1. e4 c6 2. d4 d5 3. e5 Bf5 4. Nf3 e6 5. Be2 c5 6. O-O Nc6 1-0"""

BLUNDER_PGN = """[Event "Live Chess"]
[Site "https://lichess.org/drop1"]
[Date "2026.01.01"]
[White "Opponent"]
[Black "TestPlayer"]
[Result "1-0"]
[ECO "C20"]
[Opening "King Pawn Game"]
[Termination "TestPlayer resigned"]

1. e4 e5 2. Qh5 Nf6 3. Qxf7# { dropped queen and blundered mate } 1-0"""


def test_confidence_score_boundaries() -> None:
    assert calculate_confidence(0) == ConfidenceScore.Low
    assert calculate_confidence(5) == ConfidenceScore.Low
    assert calculate_confidence(19) == ConfidenceScore.Low
    assert calculate_confidence(20) == ConfidenceScore.Moderate
    assert calculate_confidence(50) == ConfidenceScore.Moderate
    assert calculate_confidence(60) == ConfidenceScore.Moderate
    assert calculate_confidence(61) == ConfidenceScore.High
    assert calculate_confidence(100) == ConfidenceScore.High


def test_insights_generation_and_patterns(client: TestClient) -> None:
    # 1. Register player
    reg_resp: httpx.Response = client.post(
        "/api/auth/register",
        json={"email": "insights_player@example.com", "password": "pass"},
    )
    assert reg_resp.status_code == 200
    token: str = reg_resp.json()["access_token"]
    player_id = uuid.UUID(reg_resp.json()["player"]["id"])
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Seed deliberate patterns in games
    # 3 Caro-Kann losses
    with Session(database.engine) as session:
        for i in range(3):
            session.add(
                Game(
                    player_id=player_id,
                    external_id=f"caro_{i}",
                    pgn=CARO_KANN_LOSS_PGN,
                    result="1-0",
                    opening_eco="B12",
                    opening_name="Caro-Kann Defense",
                    player_color=PlayerColor.black,
                    played_at=datetime.now(UTC),
                )
            )
        # 2 Blunder drop games
        for i in range(2):
            session.add(
                Game(
                    player_id=player_id,
                    external_id=f"drop_{i}",
                    pgn=BLUNDER_PGN,
                    result="1-0",
                    opening_eco="C20",
                    opening_name="King Pawn Game",
                    player_color=PlayerColor.black,
                    played_at=datetime.now(UTC),
                )
            )
        session.commit()

    # 3. Call GET /api/profile/insights with Gemini mocked
    mock_suggestions = [
        "Practice French or Sicilian setups to avoid Caro-Kann pawn structures.",
        "Solve 15 minutes of tactical board-vision puzzles daily.",
    ]
    with patch(
        "backend.director.service.DirectorService.generate_practice_suggestions",
        new_callable=AsyncMock,
        return_value=mock_suggestions,
    ):
        resp: httpx.Response = client.get("/api/profile/insights", headers=headers)
        assert resp.status_code == 200
        data: dict[str, Any] = resp.json()

        # Assert confidence is Low for 5 games
        assert data["confidence_score"] == "Low"
        assert data["total_games"] == 5

        # Assert Caro-Kann appears in weaknesses
        weaknesses: list[dict[str, Any]] = data["weaknesses"]
        caro_weakness = next(
            (w for w in weaknesses if "Caro-Kann" in w["title"] or "Caro-Kann" in w["focus_area"]),
            None,
        )
        assert caro_weakness is not None
        assert "0% win rate" in caro_weakness["metric"]

        # Assert piece drops appeared in weaknesses
        piece_safety_weakness = next(
            (w for w in weaknesses if w["category"] == "piece_safety"),
            None,
        )
        assert piece_safety_weakness is not None

        # Assert strengths are surfaced with equal weight
        strengths: list[dict[str, Any]] = data["strengths"]
        assert len(strengths) > 0

        # Assert suggestions
        assert data["suggestions"] == mock_suggestions
