import uuid
from datetime import UTC, datetime
from typing import Any
from unittest.mock import AsyncMock, patch

import httpx
from backend.core import database
from backend.data_sources.models import Game, PlayerColor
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

QUEENS_GAMBIT_WIN_PGN = """[Event "FIDE Candidates 2024"]
[Site "Toronto CAN"]
[Date "2024.04.05"]
[White "TestPlayer"]
[Black "Opponent"]
[Result "1-0"]
[ECO "D35"]
[Opening "Queen's Gambit Declined"]
[Termination "Normal"]

1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. cxd5 exd5 5. Bg5 Be7 6. e3 O-O 7. Bd3 Nbd7 8. Nf3 Re8 9. O-O c6 10. Qc2 Nf8 11. h3 Ne4 12. Bf4 f5 13. Ne5 Ng6 14. f3 Nxc3 15. bxc3 Nxe5 16. Bxe5 g6 17. e4 dxe4 18. Bc4+ Kf8 19. fxe4 1-0"""

QUEENS_GAMBIT_LOSS_PGN = """[Event "FIDE Candidates 2024"]
[Site "Toronto CAN"]
[Date "2024.04.06"]
[White "TestPlayer"]
[Black "Opponent"]
[Result "0-1"]
[ECO "D35"]
[Opening "Queen's Gambit Declined"]
[Termination "Normal"]

1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. cxd5 exd5 5. Bg5 Be7 6. e3 O-O 7. Bd3 c6 8. Qc2 Nbd7 9. Nge2 Re8 10. O-O Nf8 11. f3 Ng6 12. Rae1 Be6 13. Kh1 Rc8 14. Qd2 c5 15. dxc5 Bxc5 16. Nd4 h6 17. Nxe6 Rxe6 18. Bxf6 Rxf6 19. Bxg6 Rxg6 20. Nxd5 0-1"""


def test_player_with_empty_games_receives_empty_insights_and_low_confidence(
    client: TestClient,
) -> None:
    # Register player with no games
    reg_resp: httpx.Response = client.post(
        "/api/auth/register",
        json={"email": "empty_player@example.com", "password": "pass"},
    )
    assert reg_resp.status_code == 200
    token: str = reg_resp.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    with patch(
        "backend.director.service.DirectorService.generate_practice_suggestions",
        new_callable=AsyncMock,
        return_value=[],
    ):
        resp: httpx.Response = client.get("/api/profile/insights", headers=headers)
        assert resp.status_code == 200
        data: dict[str, Any] = resp.json()
        assert data["total_games"] == 0
        assert data["confidence_score"] == "Low"
        assert data["strengths"] == []
        assert data["weaknesses"] == []
        assert data["suggestions"] == []


def test_player_with_5_games_receives_low_confidence_score(client: TestClient) -> None:
    reg_resp: httpx.Response = client.post(
        "/api/auth/register",
        json={"email": "player_5_games@example.com", "password": "pass"},
    )
    assert reg_resp.status_code == 200
    token: str = reg_resp.json()["access_token"]
    player_id = uuid.UUID(reg_resp.json()["player"]["id"])
    headers = {"Authorization": f"Bearer {token}"}

    with Session(database.engine) as session:
        for i in range(5):
            session.add(
                Game(
                    player_id=player_id,
                    external_id=f"g_5_{i}",
                    pgn=CARO_KANN_LOSS_PGN,
                    result="1-0",
                    opening_eco="B12",
                    opening_name="Caro-Kann Defense",
                    player_color=PlayerColor.black,
                    played_at=datetime.now(UTC),
                )
            )
        session.commit()

    with patch(
        "backend.director.service.DirectorService.generate_practice_suggestions",
        new_callable=AsyncMock,
        return_value=["Practice suggestions"],
    ):
        resp: httpx.Response = client.get("/api/profile/insights", headers=headers)
        assert resp.status_code == 200
        data: dict[str, Any] = resp.json()
        assert data["total_games"] == 5
        assert data["confidence_score"] == "Low"


def test_player_with_25_games_receives_moderate_confidence_score(
    client: TestClient,
) -> None:
    reg_resp: httpx.Response = client.post(
        "/api/auth/register",
        json={"email": "player_25_games@example.com", "password": "pass"},
    )
    assert reg_resp.status_code == 200
    token: str = reg_resp.json()["access_token"]
    player_id = uuid.UUID(reg_resp.json()["player"]["id"])
    headers = {"Authorization": f"Bearer {token}"}

    with Session(database.engine) as session:
        for i in range(25):
            session.add(
                Game(
                    player_id=player_id,
                    external_id=f"g_25_{i}",
                    pgn=CARO_KANN_LOSS_PGN,
                    result="1-0",
                    opening_eco="B12",
                    opening_name="Caro-Kann Defense",
                    player_color=PlayerColor.black,
                    played_at=datetime.now(UTC),
                )
            )
        session.commit()

    with patch(
        "backend.director.service.DirectorService.generate_practice_suggestions",
        new_callable=AsyncMock,
        return_value=["Practice suggestions"],
    ):
        resp: httpx.Response = client.get("/api/profile/insights", headers=headers)
        assert resp.status_code == 200
        data: dict[str, Any] = resp.json()
        assert data["total_games"] == 25
        assert data["confidence_score"] == "Moderate"


def test_player_with_65_games_receives_high_confidence_score(
    client: TestClient,
) -> None:
    reg_resp: httpx.Response = client.post(
        "/api/auth/register",
        json={"email": "player_65_games@example.com", "password": "pass"},
    )
    assert reg_resp.status_code == 200
    token: str = reg_resp.json()["access_token"]
    player_id = uuid.UUID(reg_resp.json()["player"]["id"])
    headers = {"Authorization": f"Bearer {token}"}

    with Session(database.engine) as session:
        for i in range(65):
            session.add(
                Game(
                    player_id=player_id,
                    external_id=f"g_65_{i}",
                    pgn=CARO_KANN_LOSS_PGN,
                    result="1-0",
                    opening_eco="B12",
                    opening_name="Caro-Kann Defense",
                    player_color=PlayerColor.black,
                    played_at=datetime.now(UTC),
                )
            )
        session.commit()

    with patch(
        "backend.director.service.DirectorService.generate_practice_suggestions",
        new_callable=AsyncMock,
        return_value=["Practice suggestions"],
    ):
        resp: httpx.Response = client.get("/api/profile/insights", headers=headers)
        assert resp.status_code == 200
        data: dict[str, Any] = resp.json()
        assert data["total_games"] == 65
        assert data["confidence_score"] == "High"


def test_player_who_repeatedly_loses_with_caro_kann_has_it_in_weaknesses(
    client: TestClient,
) -> None:
    reg_resp: httpx.Response = client.post(
        "/api/auth/register",
        json={"email": "caro_kann_player@example.com", "password": "pass"},
    )
    assert reg_resp.status_code == 200
    token: str = reg_resp.json()["access_token"]
    player_id = uuid.UUID(reg_resp.json()["player"]["id"])
    headers = {"Authorization": f"Bearer {token}"}

    with Session(database.engine) as session:
        for i in range(4):
            session.add(
                Game(
                    player_id=player_id,
                    external_id=f"caro_loss_{i}",
                    pgn=CARO_KANN_LOSS_PGN,
                    result="1-0",
                    opening_eco="B12",
                    opening_name="Caro-Kann Defense",
                    player_color=PlayerColor.black,
                    played_at=datetime.now(UTC),
                )
            )
        session.commit()

    with patch(
        "backend.director.service.DirectorService.generate_practice_suggestions",
        new_callable=AsyncMock,
        return_value=["Improve Caro-Kann pawn structures"],
    ):
        resp: httpx.Response = client.get("/api/profile/insights", headers=headers)
        assert resp.status_code == 200
        data: dict[str, Any] = resp.json()
        weaknesses: list[dict[str, Any]] = data["weaknesses"]
        caro_weakness = next(
            (
                w
                for w in weaknesses
                if "Caro-Kann" in w["title"]
                or "caro_kann" in w["focus_area"].lower()
                or "caro-kann" in w["focus_area"].lower()
            ),
            None,
        )
        assert caro_weakness is not None
        assert "0% win rate" in caro_weakness["metric"]


def test_player_with_high_win_rate_in_queens_gambit_has_it_in_strengths(
    client: TestClient,
) -> None:
    reg_resp: httpx.Response = client.post(
        "/api/auth/register",
        json={"email": "qgd_player@example.com", "password": "pass"},
    )
    assert reg_resp.status_code == 200
    token: str = reg_resp.json()["access_token"]
    player_id = uuid.UUID(reg_resp.json()["player"]["id"])
    headers = {"Authorization": f"Bearer {token}"}

    with Session(database.engine) as session:
        # 3 wins with Queen's Gambit Declined as White
        for i in range(3):
            session.add(
                Game(
                    player_id=player_id,
                    external_id=f"qgd_win_{i}",
                    pgn=QUEENS_GAMBIT_WIN_PGN,
                    result="1-0",
                    opening_eco="D35",
                    opening_name="Queen's Gambit Declined",
                    player_color=PlayerColor.white,
                    played_at=datetime.now(UTC),
                )
            )
        # 1 loss with Queen's Gambit Declined as White -> 75% win rate (> 70%)
        session.add(
            Game(
                player_id=player_id,
                external_id="qgd_loss_1",
                pgn=QUEENS_GAMBIT_LOSS_PGN,
                result="0-1",
                opening_eco="D35",
                opening_name="Queen's Gambit Declined",
                player_color=PlayerColor.white,
                played_at=datetime.now(UTC),
            )
        )
        session.commit()

    with patch(
        "backend.director.service.DirectorService.generate_practice_suggestions",
        new_callable=AsyncMock,
        return_value=["Keep executing Queen's Gambit ideas"],
    ):
        resp: httpx.Response = client.get("/api/profile/insights", headers=headers)
        assert resp.status_code == 200
        data: dict[str, Any] = resp.json()
        strengths: list[dict[str, Any]] = data["strengths"]
        qgd_strength = next(
            (
                s
                for s in strengths
                if "Queen's Gambit" in s["title"] or "Queen's Gambit" in s["focus_area"]
            ),
            None,
        )
        assert qgd_strength is not None
        assert "75% win rate" in qgd_strength["metric"]


def test_insights_endpoint_filters_by_selected_data_source_ids(
    client: TestClient,
) -> None:
    reg_resp: httpx.Response = client.post(
        "/api/auth/register",
        json={"email": "filter_player@example.com", "password": "pass"},
    )
    assert reg_resp.status_code == 200
    token: str = reg_resp.json()["access_token"]
    player_id = uuid.UUID(reg_resp.json()["player"]["id"])
    headers = {"Authorization": f"Bearer {token}"}

    source_a = uuid.uuid4()
    source_b = uuid.uuid4()

    with Session(database.engine) as session:
        # 3 games under source_a
        for i in range(3):
            session.add(
                Game(
                    player_id=player_id,
                    data_source_id=source_a,
                    external_id=f"src_a_{i}",
                    pgn=QUEENS_GAMBIT_WIN_PGN,
                    result="1-0",
                    opening_eco="D35",
                    opening_name="Queen's Gambit Declined",
                    player_color=PlayerColor.white,
                    played_at=datetime.now(UTC),
                )
            )
        # 2 games under source_b
        for i in range(2):
            session.add(
                Game(
                    player_id=player_id,
                    data_source_id=source_b,
                    external_id=f"src_b_{i}",
                    pgn=CARO_KANN_LOSS_PGN,
                    result="1-0",
                    opening_eco="B12",
                    opening_name="Caro-Kann Defense",
                    player_color=PlayerColor.black,
                    played_at=datetime.now(UTC),
                )
            )
        session.commit()

    with patch(
        "backend.director.service.DirectorService.generate_practice_suggestions",
        new_callable=AsyncMock,
        return_value=["Focused suggestion"],
    ):
        # Request filtering only source_a
        resp_a: httpx.Response = client.get(
            f"/api/profile/insights?sources={source_a}", headers=headers
        )
        assert resp_a.status_code == 200
        data_a: dict[str, Any] = resp_a.json()
        assert data_a["total_games"] == 3
        assert any("Queen's Gambit" in s["title"] for s in data_a["strengths"])
        assert not any("Caro-Kann" in w["title"] for w in data_a["weaknesses"])

        # Request filtering only source_b
        resp_b: httpx.Response = client.get(
            f"/api/profile/insights?sources={source_b}", headers=headers
        )
        assert resp_b.status_code == 200
        data_b: dict[str, Any] = resp_b.json()
        assert data_b["total_games"] == 2
        assert any("Caro-Kann" in w["title"] for w in data_b["weaknesses"])
        assert not any("Queen's Gambit" in s["title"] for s in data_b["strengths"])


def test_ai_suggestions_endpoint_returns_gemini_suggestions(
    client: TestClient,
) -> None:
    reg_resp: httpx.Response = client.post(
        "/api/auth/register",
        json={"email": "ai_sug_player@example.com", "password": "pass"},
    )
    assert reg_resp.status_code == 200
    token: str = reg_resp.json()["access_token"]
    player_id = uuid.UUID(reg_resp.json()["player"]["id"])
    headers = {"Authorization": f"Bearer {token}"}

    with Session(database.engine) as session:
        session.add(
            Game(
                player_id=player_id,
                external_id="single_game_1",
                pgn=QUEENS_GAMBIT_WIN_PGN,
                result="1-0",
                opening_eco="D35",
                opening_name="Queen's Gambit Declined",
                player_color=PlayerColor.white,
                played_at=datetime.now(UTC),
            )
        )
        session.commit()

    mock_gemini_suggestions = [
        "Master the minority attack in Queen's Gambit Declined structures.",
        "Practice converting small positional advantages in rook endgames.",
    ]
    with patch(
        "backend.director.service.DirectorService.generate_practice_suggestions",
        new_callable=AsyncMock,
        return_value=mock_gemini_suggestions,
    ) as mock_service:
        resp: httpx.Response = client.get("/api/profile/insights", headers=headers)
        assert resp.status_code == 200
        data: dict[str, Any] = resp.json()
        assert data["suggestions"] == mock_gemini_suggestions
        mock_service.assert_awaited_once()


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


KNIGHT_FORK_PGN = """[Event "Knight Fork Test"]
[Site "ChessBud"]
[Date "2026.01.01"]
[White "TestPlayer"]
[Black "Opponent"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7 Kxf7 7. Qf3+ 1-0"""

HANGING_PIECE_PGN = """[Event "Hanging Piece Test"]
[Site "ChessBud"]
[Date "2026.01.01"]
[White "TestPlayer"]
[Black "Opponent"]
[Result "1-0"]

1. e4 d5 2. exd5 Qxd5 3. Nc3 Qa5 4. d4 c6 5. Nf3 Bg4 6. h3 Nd7 7. Be2 1-0"""


def test_tactical_motifs_detects_knight_fork() -> None:
    from backend.insights.engine import detect_tactical_motifs

    motifs = detect_tactical_motifs(KNIGHT_FORK_PGN)
    assert motifs.get("knight_fork_opportunities", 0) >= 1


def test_tactical_motifs_detects_hanging_piece_missed() -> None:
    from backend.insights.engine import detect_tactical_motifs

    motifs = detect_tactical_motifs(HANGING_PIECE_PGN)
    assert motifs.get("hanging_piece_missed", 0) > 0


def test_compute_insights_with_tactical_motifs_detects_weakness() -> None:
    from backend.insights.engine import compute_insights

    games = [
        Game(
            player_id=uuid.uuid4(),
            external_id=f"hang_{i}",
            pgn=HANGING_PIECE_PGN,
            result="1-0",
            opening_eco="B01",
            opening_name="Scandinavian Defense",
            player_color=PlayerColor.white,
            played_at=datetime.now(UTC),
        )
        for i in range(3)
    ]
    _, _, weaknesses = compute_insights(games)
    weakness_titles = [w.title for w in weaknesses]
    assert "Misses Hanging Piece Opportunities" in weakness_titles


PIN_PGN = """[Event "Pin Test"]
[Site "ChessBud"]
[Date "2026.01.01"]
[White "TestPlayer"]
[Black "Opponent"]
[Result "1/2-1/2"]

1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. e3 Bb4 5. Bd2 O-O 6. a3 Be7 1/2-1/2"""


def test_tactical_motifs_detects_pins_and_computes_weakness() -> None:
    from backend.insights.engine import compute_insights, detect_tactical_motifs

    motifs = detect_tactical_motifs(PIN_PGN)
    assert motifs.get("positions_with_pin", 0) >= 1

    games = [
        Game(
            player_id=uuid.uuid4(),
            external_id=f"pin_{i}",
            pgn=PIN_PGN,
            result="1/2-1/2",
            opening_eco="D30",
            opening_name="Queen's Gambit Declined",
            player_color=PlayerColor.white,
            played_at=datetime.now(UTC),
        )
        for i in range(4)
    ]
    _, _, weaknesses = compute_insights(games)
    weakness_titles = [w.title for w in weaknesses]
    assert "Frequently Plays Into Absolute Pins" in weakness_titles


def test_compute_insights_with_knight_forks_detects_strength() -> None:
    from backend.insights.engine import compute_insights

    games = [
        Game(
            player_id=uuid.uuid4(),
            external_id=f"fork_{i}",
            pgn=KNIGHT_FORK_PGN,
            result="1-0",
            opening_eco="C57",
            opening_name="Italian Game",
            player_color=PlayerColor.white,
            played_at=datetime.now(UTC),
        )
        for i in range(3)
    ]
    _, strengths, _ = compute_insights(games)
    strength_titles = [s.title for s in strengths]
    assert "Knight Fork Vision" in strength_titles


def test_detect_tactical_motifs_handles_exceptions_gracefully() -> None:
    from backend.insights.engine import detect_tactical_motifs

    assert detect_tactical_motifs("") == {}
    assert detect_tactical_motifs("invalid pgn syntax %%%") == {}


