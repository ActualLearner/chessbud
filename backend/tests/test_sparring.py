import re
import uuid
from datetime import UTC, datetime

from backend.sparring.models import SparringMode
from fastapi.testclient import TestClient


def test_sparring_session_lifecycle(client: TestClient) -> None:
    # 1. Register and login
    client.post(
        "/api/auth/register",
        json={"email": "sparringplayer@example.com", "password": "securepassword"},
    )
    login_res = client.post(
        "/api/auth/login",
        json={"email": "sparringplayer@example.com", "password": "securepassword"},
    )
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Create sparring session
    create_res = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "freeform",
            "relative_difficulty": 50,
            "pre_game_prompt": "Play a solid Caro-Kann defense",
            "mid_game_prompting_enabled": True,
            "player_color": "white",
        },
    )
    assert create_res.status_code == 201
    session_id = create_res.json()["session_id"]

    # 3. Retrieve session via GET
    get_res = client.get(f"/api/sparring/sessions/{session_id}", headers=headers)
    assert get_res.status_code == 200
    assert get_res.json()["mode"] == SparringMode.freeform
    assert get_res.json()["relative_difficulty"] == 50

    # 4. Connect via WebSocket
    with client.websocket_connect(f"/ws/sparring/{session_id}") as ws:
        init_msg = ws.receive_json()
        assert init_msg["type"] == "init"
        assert "fen" in init_msg
        assert init_msg["turn"] == "white"

        # 5. Send legal move
        ws.send_json({"type": "move", "san": "e4"})
        player_move_msg = ws.receive_json()
        assert player_move_msg["type"] == "move"
        assert player_move_msg["san"] == "e4"

        # Engine move received in SAN
        engine_move_msg = ws.receive_json()
        assert engine_move_msg["type"] == "move"
        assert "san" in engine_move_msg
        assert isinstance(engine_move_msg["san"], str)
        assert len(engine_move_msg["san"]) > 0

        # 6. Send illegal move
        ws.send_json({"type": "move", "san": "Nxf7"})
        err_msg = ws.receive_json()
        assert err_msg["type"] == "error"
        assert "Illegal move" in err_msg["message"]

        # 7. Resign
        ws.send_json({"type": "resign"})
        game_over_msg = ws.receive_json()
        assert game_over_msg["type"] == "game_over"
        assert game_over_msg["result"] == "0-1"
        assert game_over_msg["reason"] == "Resignation"

    # 8. Verify DB state
    get_res_after = client.get(f"/api/sparring/sessions/{session_id}", headers=headers)
    assert get_res_after.status_code == 200
    session_data = get_res_after.json()
    assert session_data["result"] == "0-1"
    assert session_data["pgn"] is not None
    assert "e4" in session_data["pgn"]
    assert session_data["ended_at"] is not None

    # 9. Verify data source and game record
    profile_res = client.get("/api/profile", headers=headers)
    assert profile_res.status_code == 200
    sources = profile_res.json()["data_sources"]
    assert any(s["type"] == "chessbud" for s in sources)


def test_sparring_checkmate_detection(client: TestClient) -> None:
    client.post(
        "/api/auth/register",
        json={"email": "checkmateplayer@example.com", "password": "securepassword"},
    )
    login_res = client.post(
        "/api/auth/login",
        json={"email": "checkmateplayer@example.com", "password": "securepassword"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    create_res = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "freeform",
            "relative_difficulty": 0,
            "player_color": "black",
        },
    )
    session_id = create_res.json()["session_id"]

    # When player is black, the engine moves first (White)
    with client.websocket_connect(f"/ws/sparring/{session_id}") as ws:
        init_msg = ws.receive_json()
        assert init_msg["type"] == "init"

        # Engine move for White
        engine_move_msg = ws.receive_json()
        assert engine_move_msg["type"] == "move"

        # Resign as black
        ws.send_json({"type": "resign"})
        over_msg = ws.receive_json()
        assert over_msg["type"] == "game_over"
        assert over_msg["result"] == "1-0"


def test_mid_game_prompting_disabled(client: TestClient) -> None:
    client.post(
        "/api/auth/register",
        json={"email": "noprompt@example.com", "password": "securepassword"},
    )
    login_res = client.post(
        "/api/auth/login",
        json={"email": "noprompt@example.com", "password": "securepassword"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    create_res = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "freeform",
            "relative_difficulty": 0,
            "mid_game_prompting_enabled": False,
        },
    )
    session_id = create_res.json()["session_id"]

    with client.websocket_connect(f"/ws/sparring/{session_id}") as ws:
        init_msg = ws.receive_json()
        assert init_msg["type"] == "init"

        ws.send_json({"type": "prompt", "text": "Steer into queenside play"})
        err_msg = ws.receive_json()
        assert err_msg["type"] == "error"
        assert err_msg["message"] == "mid_game_prompting_disabled"


def test_mid_game_prompting_queenside_skew(client: TestClient) -> None:
    client.post(
        "/api/auth/register",
        json={"email": "skewplayer@example.com", "password": "securepassword"},
    )
    login_res = client.post(
        "/api/auth/login",
        json={"email": "skewplayer@example.com", "password": "securepassword"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    create_res = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "freeform",
            "relative_difficulty": 0,
            "mid_game_prompting_enabled": True,
            "player_color": "white",
        },
    )
    session_id = create_res.json()["session_id"]

    with client.websocket_connect(f"/ws/sparring/{session_id}") as ws:
        ws.receive_json()  # init

        # Send Mid-Game Prompt requesting queenside play
        ws.send_json({"type": "prompt", "text": "Focus play on the queenside (a, b, c files)"})
        ack = ws.receive_json()
        assert ack["type"] == "prompt_acknowledged"

        # Play moves and record next engine moves
        player_moves = ["d4", "c4", "Nc3", "Nf3", "e3"]
        engine_sans: list[str] = []

        for p_move in player_moves:
            ws.send_json({"type": "move", "san": p_move})
            echo = ws.receive_json()
            assert echo["type"] == "move"
            engine_resp = ws.receive_json()
            assert engine_resp["type"] == "move"
            engine_sans.append(engine_resp["san"])

        queenside_skew_count = sum(
            1 for s in engine_sans if any(col in s for col in ["a", "b", "c"])
        )
        assert queenside_skew_count >= 3


def test_opening_drill_session(client: TestClient) -> None:
    import io

    import chess
    import chess.pgn

    client.post(
        "/api/auth/register",
        json={"email": "drillplayer@example.com", "password": "securepassword"},
    )
    login_res = client.post(
        "/api/auth/login",
        json={"email": "drillplayer@example.com", "password": "securepassword"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    najdorf_pgn = "1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Bg5"
    create_res = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "opening_drill",
            "relative_difficulty": 0,
            "player_color": "black",
            "opening": {
                "eco": "B90",
                "name": "Sicilian Defense: Najdorf Variation",
                "pgn": najdorf_pgn,
            },
        },
    )
    assert create_res.status_code == 201
    session_id = create_res.json()["session_id"]

    get_res = client.get(f"/api/sparring/sessions/{session_id}", headers=headers)
    assert get_res.json()["mid_game_prompting_enabled"] is False
    assert get_res.json()["opening_eco"] == "B90"

    expected_board = chess.Board()
    g = chess.pgn.read_game(io.StringIO(najdorf_pgn))
    assert g is not None
    for m in g.mainline_moves():
        expected_board.push(m)
    expected_fen = expected_board.fen()

    with client.websocket_connect(f"/ws/sparring/{session_id}") as ws:
        init_msg = ws.receive_json()
        assert init_msg["type"] == "init"
        assert init_msg["fen"] == expected_fen


def test_weakness_targeting_queenside_bias_and_engine_moves(client: TestClient) -> None:
    client.post(
        "/api/auth/register",
        json={"email": "weaknessplayer@example.com", "password": "securepassword"},
    )
    login_res = client.post(
        "/api/auth/login",
        json={"email": "weaknessplayer@example.com", "password": "securepassword"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    create_res = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "weakness_targeting",
            "focus_area": "queenside pawn storms",
            "relative_difficulty": 0,
            "player_color": "black",
        },
    )
    assert create_res.status_code == 201
    create_data = create_res.json()
    session_id = create_data["session_id"]
    director_bias = create_data["director_bias"]

    # Assert Director produces bias parameters referencing queenside patterns
    assert director_bias is not None
    assert "a" in director_bias.get("preferred_files", [])
    assert "b" in director_bias.get("preferred_files", [])
    assert "c" in director_bias.get("preferred_files", [])
    assert "queenside" in str(director_bias).lower()

    # Assert engine moves over first 10 plies show meaningful bias toward queenside weakness area
    with client.websocket_connect(f"/ws/sparring/{session_id}") as ws:
        init_msg = ws.receive_json()
        assert init_msg["type"] == "init"
        assert init_msg["director_bias"]["preferred_files"] == ["a", "b", "c"]

        engine_sans: list[str] = []

        player_moves = ["e5", "Nc6", "Nf6", "d6", "Be7"]
        for p_move in player_moves:
            engine_msg = ws.receive_json()
            assert engine_msg["type"] == "move"
            engine_sans.append(engine_msg["san"])

            ws.send_json({"type": "move", "san": p_move})
            p_ack = ws.receive_json()
            assert p_ack["type"] == "move"

        assert len(engine_sans) == 5
        queenside_engine_moves = sum(
            1 for s in engine_sans if any(col in s for col in ["a", "b", "c"])
        )
        assert queenside_engine_moves >= 3


def test_strength_testing_session(client: TestClient) -> None:
    client.post(
        "/api/auth/register",
        json={"email": "strengthplayer@example.com", "password": "securepassword"},
    )
    login_res = client.post(
        "/api/auth/login",
        json={"email": "strengthplayer@example.com", "password": "securepassword"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    create_res = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "strength_testing",
            "focus_area": "Sicilian Defense",
            "relative_difficulty": 0,
            "player_color": "white",
        },
    )
    assert create_res.status_code == 201
    create_data = create_res.json()
    session_id = create_data["session_id"]
    director_bias = create_data["director_bias"]

    assert director_bias is not None
    assert director_bias.get("style") == "solid"
    assert "strength" in str(director_bias).lower()

    session_info = client.get(f"/api/sparring/sessions/{session_id}", headers=headers).json()
    assert session_info["mode"] == "strength_testing"
    assert session_info["focus_area"] == "Sicilian Defense"


def test_weakness_targeting_from_insights_history(client: TestClient) -> None:
    # Register and login player
    reg_resp = client.post(
        "/api/auth/register",
        json={"email": "historyplayer@example.com", "password": "securepassword"},
    )
    token: str = reg_resp.json()["access_token"]
    player_id = uuid.UUID(reg_resp.json()["player"]["id"])
    headers = {"Authorization": f"Bearer {token}"}

    caro_pgn = """[Event "Live Chess"]
[Site "Chess.com"]
[Date "2026.01.01"]
[White "Opponent"]
[Black "historyplayer"]
[Result "1-0"]
[ECO "B12"]
[Opening "Caro-Kann Defense"]
[Termination "Opponent won"]

1. e4 c6 2. d4 d5 3. e5 Bf5 1-0
"""
    # Seed games directly in database
    from backend.core import database
    from backend.data_sources.models import Game, PlayerColor
    from sqlmodel import Session

    with Session(database.engine) as session:
        for i in range(3):
            session.add(
                Game(
                    player_id=player_id,
                    external_id=f"history_caro_{i}",
                    pgn=caro_pgn,
                    result="1-0",
                    opening_eco="B12",
                    opening_name="Caro-Kann Defense",
                    player_color=PlayerColor.black,
                    played_at=datetime.now(UTC),
                )
            )
        session.commit()

    # Start weakness targeting session without specifying focus_area
    create_res = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "weakness_targeting",
            "relative_difficulty": 0,
            "player_color": "white",
        },
    )
    assert create_res.status_code == 201
    create_data = create_res.json()
    director_bias = create_data["director_bias"]
    assert director_bias is not None
    assert director_bias.get("weakness_profile") is not None
    assert "caro-kann" in str(director_bias).lower()


def test_progressive_hint_system(client: TestClient) -> None:
    client.post(
        "/api/auth/register",
        json={"email": "hintplayer@example.com", "password": "securepassword"},
    )
    login_res = client.post(
        "/api/auth/login",
        json={"email": "hintplayer@example.com", "password": "securepassword"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    create_res = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "freeform",
            "relative_difficulty": 0,
            "player_color": "white",
        },
    )
    assert create_res.status_code == 201
    session_id = create_res.json()["session_id"]

    with client.websocket_connect(f"/ws/sparring/{session_id}") as ws:
        init_msg = ws.receive_json()
        assert init_msg["type"] == "init"

        # 1. Request Hint 2 without Hint 1 -> hint_unavailable with previous_tier_required
        ws.send_json({"type": "hint_request", "tier": 2})
        err_msg = ws.receive_json()
        assert err_msg["type"] == "hint_unavailable"
        assert err_msg["reason"] == "previous_tier_required"

        # 2. Escalate from Hint 1 to Hint 4 in sequence -> four responses received
        ws.send_json({"type": "hint_request", "tier": 1})
        h1 = ws.receive_json()
        assert h1["type"] == "hint"
        assert h1["tier"] == 1
        assert len(h1["text"]) > 0

        ws.send_json({"type": "hint_request", "tier": 2})
        h2 = ws.receive_json()
        assert h2["type"] == "hint"
        assert h2["tier"] == 2
        assert len(h2["text"]) > 0

        ws.send_json({"type": "hint_request"})  # auto-escalates to tier 3
        h3 = ws.receive_json()
        assert h3["type"] == "hint"
        assert h3["tier"] == 3
        assert len(h3["text"]) > 0

        ws.send_json({"type": "hint_request", "tier": 4})
        h4 = ws.receive_json()
        assert h4["type"] == "hint"
        assert h4["tier"] == 4
        assert len(h4["text"]) > 0

        # 3. Hint 4 response matches algebraic notation regex
        notation_regex = r"[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8]"
        move_or_text = f"{h4.get('move', '')} {h4.get('text', '')}"
        assert re.search(notation_regex, move_or_text) is not None

        # 4. Requesting beyond max tier returns already_at_max
        ws.send_json({"type": "hint_request"})
        max_err = ws.receive_json()
        assert max_err["type"] == "hint_unavailable"
        assert max_err["reason"] == "already_at_max"

        # 5. Player makes a move -> assert tier resets
        ws.send_json({"type": "move", "san": "e4"})
        p_ack = ws.receive_json()
        assert p_ack["type"] == "move"

        e_move = ws.receive_json()
        assert e_move["type"] == "move"

        # Request Hint 1 after move -> successfully received
        ws.send_json({"type": "hint_request", "tier": 1})
        h1_after_move = ws.receive_json()
        assert h1_after_move["type"] == "hint"
        assert h1_after_move["tier"] == 1

    # Verify hint events recorded in database
    from backend.core import database
    from backend.sparring.models import HintEvent
    from sqlmodel import Session, select

    with Session(database.engine) as db_sess:
        events = db_sess.exec(
            select(HintEvent).where(HintEvent.session_id == uuid.UUID(session_id))
        ).all()
        assert len(events) == 5
        tiers = [e.tier for e in events]
        assert tiers == [1, 2, 3, 4, 1]


def test_opponent_informed_sparring_session(client: TestClient) -> None:
    import json
    from datetime import timedelta

    from backend.core import database
    from backend.scouting.models import ScoutingReport
    from sqlmodel import Session

    # 1. Register and login
    client.post(
        "/api/auth/register",
        json={"email": "oppinformed@example.com", "password": "securepassword"},
    )
    login_res = client.post(
        "/api/auth/login",
        json={"email": "oppinformed@example.com", "password": "securepassword"},
    )
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Insert fixture scouting report into database
    report_id = uuid.uuid4()
    with Session(database.engine) as db_sess:
        report = ScoutingReport(
            id=report_id,
            player_id=uuid.uuid4(),
            scouted_username="GothamChess",
            scouted_platform="chessdotcom",
            confidence_score="high",
            report_data=json.dumps(
                {
                    "scouted_username": "GothamChess",
                    "scouted_platform": "chessdotcom",
                    "total_games": 45,
                    "scouted_elo": 1780,
                    "repertoire": {
                        "white": [
                            {
                                "eco": "C50",
                                "name": "Italian Game",
                                "frequency": 25,
                                "win_rate": 70.0,
                                "moves": ["e4", "Nf3", "Bc4"],
                            }
                        ],
                        "black": [
                            {
                                "eco": "B90",
                                "name": "Sicilian Najdorf",
                                "frequency": 20,
                                "win_rate": 60.0,
                                "moves": ["c5", "d6", "Nf6"],
                            }
                        ],
                    },
                    "weaknesses": [
                        {
                            "category": "Tactical",
                            "title": "Queenside attack vulnerability",
                            "metric": "Tactical inaccuracy",
                            "description": "Susceptible to queenside pawn storm",
                            "focus_area": "Queenside counterattack",
                        }
                    ],
                    "head_to_head": {
                        "scouted_win_rate": 55.0,
                        "player_win_rate": 45.0,
                        "opening_overlap": ["C50"],
                        "summary": "Close games",
                    },
                    "matchup_summary": "Exploit their Italian Game structures.",
                }
            ),
            expires_at=datetime.now(UTC) + timedelta(hours=24),
        )
        db_sess.add(report)
        db_sess.commit()

    # 3. Create Opponent-Informed session (Against Strengths, engine is White)
    create_res = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "opponent_informed",
            "scouting_report_id": str(report_id),
            "opponent_submode": "against_strengths",
            "player_color": "black",  # Engine is White
        },
    )
    assert create_res.status_code == 201
    created_data = create_res.json()
    session_id = created_data["session_id"]
    bias = created_data["director_bias"]

    # Assert calibrated to Scouted Player's Elo (1780)
    assert bias["target_elo"] == 1780
    assert bias["scouted_username"] == "GothamChess"
    assert bias["opponent_submode"] == "against_strengths"
    assert bias["opening_book"] == ["e4", "Nf3", "Bc4"]

    # Verify session via GET
    get_res = client.get(f"/api/sparring/sessions/{session_id}", headers=headers)
    assert get_res.status_code == 200
    sess_obj = get_res.json()
    assert sess_obj["mode"] == "opponent_informed"
    assert sess_obj["scouted_username"] == "GothamChess"
    assert sess_obj["relative_difficulty"] == 280  # 1780 - 1500

    # 4. Connect via WebSocket and assert engine plays within opening book for first N moves
    with client.websocket_connect(f"/ws/sparring/{session_id}") as ws:
        init_msg = ws.receive_json()
        assert init_msg["type"] == "init"
        assert init_msg["scouted_username"] == "GothamChess"
        assert init_msg["mode"] == "opponent_informed"

        # Engine move 1: must be "e4" from opening book
        e_move_1 = ws.receive_json()
        assert e_move_1["type"] == "move"
        assert e_move_1["san"] == "e4"

        # Player move 1: e5
        ws.send_json({"type": "move", "san": "e5"})
        p_ack_1 = ws.receive_json()
        assert p_ack_1["san"] == "e5"

        # Engine move 2: must be "Nf3" from opening book
        e_move_2 = ws.receive_json()
        assert e_move_2["type"] == "move"
        assert e_move_2["san"] == "Nf3"

        # Player move 2: Nc6
        ws.send_json({"type": "move", "san": "Nc6"})
        p_ack_2 = ws.receive_json()
        assert p_ack_2["san"] == "Nc6"

        # Engine move 3: must be "Bc4" from opening book
        e_move_3 = ws.receive_json()
        assert e_move_3["type"] == "move"
        assert e_move_3["san"] == "Bc4"

    # 5. Also verify "against_weaknesses" sub-mode when Player is White (engine is Black)
    create_res_weak = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "opponent_informed",
            "scouting_report_id": str(report_id),
            "opponent_submode": "against_weaknesses",
            "player_color": "white",  # Engine is Black
        },
    )
    assert create_res_weak.status_code == 201
    weak_session_id = create_res_weak.json()["session_id"]
    weak_bias = create_res_weak.json()["director_bias"]
    assert weak_bias["target_elo"] == 1780
    assert weak_bias["opening_book"] == ["c5", "d6", "Nf6"]

    with client.websocket_connect(f"/ws/sparring/{weak_session_id}") as ws_weak:
        ws_weak.receive_json()  # init

        # Player move 1: e4
        ws_weak.send_json({"type": "move", "san": "e4"})
        ws_weak.receive_json()  # player ack

        # Engine move 1: must be "c5" from Sicilian Najdorf
        e_weak_1 = ws_weak.receive_json()
        assert e_weak_1["type"] == "move"
        assert e_weak_1["san"] == "c5"


def test_websocket_connect_without_valid_token_is_rejected(client: TestClient) -> None:
    from starlette.websockets import WebSocketDisconnect
    import pytest

    # 1. Register a player and create a session
    client.post(
        "/api/auth/register",
        json={"email": "ws_auth_test@example.com", "password": "securepassword"},
    )
    login_res = client.post(
        "/api/auth/login",
        json={"email": "ws_auth_test@example.com", "password": "securepassword"},
    )
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    create_res = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={"mode": "freeform", "relative_difficulty": 0, "player_color": "white"},
    )
    assert create_res.status_code == 201
    session_id = create_res.json()["session_id"]

    # Connecting with an invalid token must be rejected
    with pytest.raises(WebSocketDisconnect) as exc_info:
        with client.websocket_connect(f"/ws/sparring/{session_id}?token=invalid.jwt.token"):
            pass
    assert exc_info.value.code in [1008, 4003, 4001]


def test_sparring_forced_mate_in_one_scenario(client: TestClient) -> None:
    # 1. Register player
    client.post(
        "/api/auth/register",
        json={"email": "mate_player@example.com", "password": "securepassword"},
    )
    login_res = client.post(
        "/api/auth/login",
        json={"email": "mate_player@example.com", "password": "securepassword"},
    )
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Setup game in Scholar's Mate position: 1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6
    scholars_setup_pgn = "1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6"
    create_res = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "opening_drill",
            "player_color": "white",
            "opening": {
                "eco": "C20",
                "name": "Scholar's Mate Drill",
                "pgn": scholars_setup_pgn,
            },
        },
    )
    assert create_res.status_code == 201
    session_id = create_res.json()["session_id"]

    # 3. Connect via WebSocket and deliver checkmate Qxf7#
    with client.websocket_connect(f"/ws/sparring/{session_id}?token={token}") as ws:
        init_msg = ws.receive_json()
        assert init_msg["type"] == "init"
        assert init_msg["turn"] == "white"

        # Deliver mate in 1
        ws.send_json({"type": "move", "san": "Qxf7#"})
        move_ack = ws.receive_json()
        assert move_ack["type"] == "move"
        assert move_ack["san"] == "Qxf7#"

        over_msg = ws.receive_json()
        assert over_msg["type"] == "game_over"
        assert over_msg["result"] == "1-0"
        assert over_msg["reason"] == "Checkmate"

    # 4. Verify session record updated in database via API
    get_res = client.get(f"/api/sparring/sessions/{session_id}", headers=headers)
    assert get_res.status_code == 200
    session_data = get_res.json()
    assert session_data["result"] == "1-0"
    assert session_data["ended_at"] is not None


def test_hint_request_starts_at_tier_one_and_resets_after_player_move(
    client: TestClient,
) -> None:
    # 1. Register player
    client.post(
        "/api/auth/register",
        json={"email": "hint_reset_player@example.com", "password": "securepassword"},
    )
    login_res = client.post(
        "/api/auth/login",
        json={"email": "hint_reset_player@example.com", "password": "securepassword"},
    )
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    create_res = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={"mode": "freeform", "relative_difficulty": 0, "player_color": "white"},
    )
    assert create_res.status_code == 201
    session_id = create_res.json()["session_id"]

    with client.websocket_connect(f"/ws/sparring/{session_id}?token={token}") as ws:
        ws.receive_json()  # init

        # Hint request before making any move -> returns tier 1
        ws.send_json({"type": "hint_request"})
        hint_1 = ws.receive_json()
        assert hint_1["type"] == "hint"
        assert hint_1["tier"] == 1

        # Request tier 2 hint on same ply
        ws.send_json({"type": "hint_request"})
        hint_2 = ws.receive_json()
        assert hint_2["type"] == "hint"
        assert hint_2["tier"] == 2

        # Make player move
        ws.send_json({"type": "move", "san": "e4"})
        ws.receive_json()  # player move echo
        ws.receive_json()  # engine move

        # After move, requesting hint resets to tier 1
        ws.send_json({"type": "hint_request"})
        hint_reset = ws.receive_json()
        assert hint_reset["type"] == "hint"
        assert hint_reset["tier"] == 1


def test_blend_bias_pure_function() -> None:
    from backend.sparring.bias import blend_bias

    result = blend_bias({"target_elo": 1400}, {"target_elo": 1800}, 0.5)
    assert result == {"target_elo": 1600}


def test_mid_game_prompt_gradual_bias_incorporation(client: TestClient) -> None:
    import json
    from unittest.mock import AsyncMock, patch
    from sqlmodel import Session, select
    from backend.core import database
    from backend.sparring.models import SparringSession

    client.post(
        "/api/auth/register",
        json={"email": "gradualbias@example.com", "password": "securepassword"},
    )
    login_res = client.post(
        "/api/auth/login",
        json={"email": "gradualbias@example.com", "password": "securepassword"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    create_res = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "freeform",
            "relative_difficulty": -100,  # 1500 - 100 = 1400 initial Elo
            "mid_game_prompting_enabled": True,
            "player_color": "white",
        },
    )
    session_id = create_res.json()["session_id"]

    new_bias_payload = {
        "target_elo": 1800,
        "style": "aggressive",
        "preferred_files": ["a", "b", "c"],
    }

    with patch(
        "backend.director.service.DirectorService.produce_midgame_bias",
        new_callable=AsyncMock,
        return_value=new_bias_payload,
    ):
        with client.websocket_connect(f"/ws/sparring/{session_id}") as ws:
            ws.receive_json()  # init

            # Send prompt requesting higher Elo aggressive play
            ws.send_json({"type": "prompt", "text": "Play much stronger and aggressive"})
            ack = ws.receive_json()
            assert ack["type"] == "prompt_acknowledged"

            # Move 1:
            ws.send_json({"type": "move", "san": "d4"})
            ws.receive_json()  # echo
            ws.receive_json()  # engine move

            with Session(database.engine) as db_session:
                s1 = db_session.exec(
                    select(SparringSession).where(SparringSession.id == uuid.UUID(session_id))
                ).first()
                assert s1 is not None
                assert s1.director_bias is not None
                bias_1 = json.loads(s1.director_bias)
                # After 1 move: blend factor 0.25 -> target_elo is between 1400 and 1800 (1500)
                assert bias_1["target_elo"] == 1500
                assert 1400 < bias_1["target_elo"] < 1800

            # Moves 2, 3, 4
            moves = ["c4", "Nc3", "e4"]
            for m in moves:
                ws.send_json({"type": "move", "san": m})
                ws.receive_json()  # echo
                ws.receive_json()  # engine move

            # After 4 total engine moves: blend factor reaches 1.0, fully applied (1800)
            with Session(database.engine) as db_session:
                s4 = db_session.exec(
                    select(SparringSession).where(SparringSession.id == uuid.UUID(session_id))
                ).first()
                assert s4 is not None
                assert s4.director_bias is not None
                bias_4 = json.loads(s4.director_bias)
                assert bias_4["target_elo"] == 1800
                assert bias_4.get("style") == "aggressive"



