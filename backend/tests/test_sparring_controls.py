import chess
import pytest
from backend.data_sources.models import PlayerColor
from backend.sparring import controls
from backend.sparring.controls import evaluate_draw_offer, take_back_last_move
from fastapi.testclient import TestClient


def _board(*sans: str, fen: str | None = None) -> chess.Board:
    board = chess.Board(fen) if fen else chess.Board()
    for san in sans:
        board.push_san(san)
    return board


class TestTakeBack:
    def test_undoes_player_move_and_engine_reply(self) -> None:
        board = _board("e4", "e5", "Nf3", "Nc6")
        outcome = take_back_last_move(board, PlayerColor.white)
        assert outcome.ok
        assert outcome.undone == ["Nf3", "Nc6"]
        assert board.turn == chess.WHITE
        assert len(board.move_stack) == 2

    def test_undoes_only_player_move_when_engine_has_not_replied(self) -> None:
        board = _board("e4", "e5", "Nf3")
        outcome = take_back_last_move(board, PlayerColor.white)
        assert outcome.ok
        assert outcome.undone == ["Nf3"]
        assert board.fen() == _board("e4", "e5").fen()

    def test_black_player_cannot_take_back_engine_first_move(self) -> None:
        board = _board("e4")
        outcome = take_back_last_move(board, PlayerColor.black)
        assert not outcome.ok
        assert outcome.reason == "nothing_to_take_back"
        assert len(board.move_stack) == 1

    def test_black_player_takes_back_to_after_engine_first_move(self) -> None:
        board = _board("e4", "c5", "Nf3")
        outcome = take_back_last_move(board, PlayerColor.black)
        assert outcome.ok
        assert outcome.undone == ["c5", "Nf3"]
        assert board.fen() == _board("e4").fen()

    def test_refuses_on_empty_board_history(self) -> None:
        assert not take_back_last_move(chess.Board(), PlayerColor.white).ok

    def test_refuses_after_checkmate(self) -> None:
        board = _board("f3", "e5", "g4", "Qh4#")
        outcome = take_back_last_move(board, PlayerColor.white)
        assert not outcome.ok
        assert outcome.reason == "game_over"


class TestDrawOffer:
    def test_too_early_in_balanced_position(self) -> None:
        decision = evaluate_draw_offer(_board("e4", "e5"), PlayerColor.white)
        assert not decision.accepted
        assert decision.reason == "too_early"

    def test_accepts_insufficient_material(self) -> None:
        board = chess.Board("8/8/4k3/8/8/3K4/8/8 w - - 0 60")
        decision = evaluate_draw_offer(board, PlayerColor.white)
        assert decision.accepted
        assert decision.reason == "claimable_draw"

    def test_engine_accepts_when_clearly_worse(self) -> None:
        # Player (white) is a queen up.
        board = chess.Board("4k3/8/8/8/8/8/3Q4/4K3 b - - 0 10")
        decision = evaluate_draw_offer(board, PlayerColor.white)
        assert decision.accepted
        assert decision.reason == "engine_worse"

    def test_engine_declines_when_clearly_better(self) -> None:
        # Engine (black) is a queen up deep into the game.
        board = chess.Board("4k3/3q4/8/8/8/8/8/4K3 w - - 0 40")
        decision = evaluate_draw_offer(board, PlayerColor.white)
        assert not decision.accepted
        assert decision.reason == "engine_better"

    def test_balanced_late_position_is_accepted(self, monkeypatch: pytest.MonkeyPatch) -> None:
        board = chess.Board("4k3/pppp4/8/8/8/8/PPPP4/4K3 w - - 0 40")
        monkeypatch.setattr(
            controls,
            "search_best_move_and_eval",
            lambda *args, **kwargs: (next(iter(board.legal_moves)), 10),
        )
        decision = evaluate_draw_offer(board, PlayerColor.white)
        assert decision.accepted
        assert decision.reason == "balanced"


def _auth_headers(client: TestClient, email: str) -> dict[str, str]:
    client.post("/api/auth/register", json={"email": email, "password": "securepassword"})
    token = client.post(
        "/api/auth/login", json={"email": email, "password": "securepassword"}
    ).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _create_session(client: TestClient, headers: dict[str, str]) -> str:
    res = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "freeform",
            "relative_difficulty": 0,
            "mid_game_prompting_enabled": False,
            "player_color": "white",
        },
    )
    assert res.status_code == 201
    return str(res.json()["session_id"])


def test_takeback_over_websocket(client: TestClient) -> None:
    headers = _auth_headers(client, "takeback-ws@example.com")
    session_id = _create_session(client, headers)

    with client.websocket_connect(f"/ws/sparring/{session_id}") as ws:
        assert ws.receive_json()["type"] == "init"
        ws.send_json({"type": "move", "san": "e4"})
        assert ws.receive_json()["san"] == "e4"
        engine_move = ws.receive_json()
        assert engine_move["type"] == "move"

        ws.send_json({"type": "takeback"})
        event = ws.receive_json()
        assert event["type"] == "takeback"
        assert event["moves"] == []
        assert event["undone"] == ["e4", engine_move["san"]]
        assert event["turn"] == "white"
        assert event["fen"] == chess.STARTING_FEN

        ws.send_json({"type": "takeback"})
        assert ws.receive_json() == {"type": "takeback_refused", "reason": "nothing_to_take_back"}

    detail = client.get(f"/api/sparring/sessions/{session_id}", headers=headers).json()
    assert detail["pgn"] is None


def test_takeback_and_draw_offer_over_http(client: TestClient) -> None:
    headers = _auth_headers(client, "takeback-http@example.com")
    session_id = _create_session(client, headers)
    action = f"/api/sparring/sessions/{session_id}/action"

    client.post(action, headers=headers, json={"type": "init"})
    moved = client.post(action, headers=headers, json={"type": "move", "san": "d4"}).json()
    assert [e["type"] for e in moved["events"]] == ["move", "move"]

    events = client.post(action, headers=headers, json={"type": "takeback"}).json()["events"]
    assert events[0]["type"] == "takeback"
    assert events[0]["moves"] == []

    events = client.post(action, headers=headers, json={"type": "draw_offer"}).json()["events"]
    assert events == [{"type": "draw_declined", "reason": "too_early"}]
