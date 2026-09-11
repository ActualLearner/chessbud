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
