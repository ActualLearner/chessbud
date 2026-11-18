import chess
import pytest
from backend.data_sources.models import PlayerColor
from backend.sparring import controls
from backend.sparring.controls import evaluate_draw_offer, take_back_last_move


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

