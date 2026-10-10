import contextlib
import io
import os
import shutil
from dataclasses import dataclass
from typing import Any, cast

import chess
import chess.engine
import chess.pgn
from backend.core.config import settings
from backend.engine.search import (
    evaluate_board_white_pov,
    score_candidate_bias,
    search_best_move_and_eval,
    select_opening_book_move,
)


@dataclass
class EvaluatedMove:
    ply: int
    san: str
    fen_before: str
    fen_after: str
    centipawns: int | None
    mate: int | None
    best_move: str | None
    cp_loss: int
    classification: str


def parse_score_cp(
    score: chess.engine.PovScore | None, pov_color: chess.Color
) -> tuple[int | None, int | None]:
    if score is None:
        return None, None
    pov = score.pov(pov_color)
    if pov.is_mate():
        return None, pov.mate()
    return pov.score(), None


def _score_to_numeric(cp: int | None, mate: int | None) -> int:
    if mate is not None:
        return (10000 - abs(mate) * 10) if mate > 0 else (-10000 + abs(mate) * 10)
    return cp if cp is not None else 0


class EngineService:
    def __init__(self) -> None:
        self.stockfish_path: str | None = self._resolve_stockfish_path()
        self.maia_weights_path: str = settings.maia_weights_path
        self.lc0_path: str | None = shutil.which("lc0")

    def _resolve_stockfish_path(self) -> str | None:
        if settings.stockfish_path and os.path.exists(settings.stockfish_path):
            return settings.stockfish_path
        candidates = [
            "/home/actual/projects/chessbud/bin/stockfish",
            "/home/actual/projects/chessbud/bin/usr/games/stockfish",
            "/usr/games/stockfish",
            "/usr/local/bin/stockfish",
        ]
        for candidate in candidates:
            if os.path.exists(candidate):
                return candidate
        return shutil.which("stockfish")

    def _resolve_maia_model(self, target_elo: int) -> str | None:
        if not self.maia_weights_path or not os.path.isdir(self.maia_weights_path):
            return None
        tiers = [1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900]
        closest = min(tiers, key=lambda t: abs(t - target_elo))
        full_path = os.path.join(self.maia_weights_path, f"maia-{closest}.pb.gz")
        return full_path if os.path.exists(full_path) else None

    def _extract_preferred_files(self, bias: dict[str, Any] | None) -> list[str]:
        if not bias:
            return []
        raw_pref = bias.get("preferred_files")
        if isinstance(raw_pref, list):
            pref_items = cast(list[object], raw_pref)
            return [str(f).lower() for f in pref_items if str(f).lower() in "abcdefgh"]
        bias_text = str(bias).lower()
        if "queenside" in bias_text:
            return ["a", "b", "c"]
        if "kingside" in bias_text:
            return ["f", "g", "h"]
        if "center" in bias_text or "central" in bias_text:
            return ["d", "e"]
        return []

    def _select_book_move(
        self,
        board: chess.Board,
        move_history: list[str] | None,
        bias: dict[str, Any] | None,
    ) -> str | None:
        return select_opening_book_move(board, move_history, bias)

    def _score_candidate_bias(
        self,
        board: chess.Board,
        move: chess.Move,
        pref_files: list[str],
        bias: dict[str, Any] | None,
    ) -> int:
        return score_candidate_bias(board, move, pref_files, bias)

    async def get_move(
        self,
        fen: str,
        move_history: list[str] | None = None,
        target_elo: int = 1500,
        bias: dict[str, Any] | None = None,
    ) -> str:
        board = chess.Board(fen)
        if board.is_game_over():
            raise ValueError("Game is already over")

        pref_files = self._extract_preferred_files(bias)
        book_san = self._select_book_move(board, move_history, bias)
        if book_san:
            return book_san

        # 1. Try Maia (lc0 + weights) if installed
        maia_model = self._resolve_maia_model(target_elo)
        if self.lc0_path and maia_model:
            engine: chess.engine.UciProtocol | None = None
            try:
                _, engine = await chess.engine.popen_uci(
                    [self.lc0_path, f"--weights={maia_model}"]
                )
                res = await engine.play(board, chess.engine.Limit(nodes=1))
                if res.move is not None:
                    return board.san(res.move)
            except Exception:
                pass
            finally:
                if engine is not None:
                    with contextlib.suppress(Exception):
                        await engine.quit()

        # 2. Stockfish with calibrated Elo & Director MultiPV steering
        if self.stockfish_path:
            sf_engine: chess.engine.UciProtocol | None = None
            try:
                _, sf_engine = await chess.engine.popen_uci(self.stockfish_path)
                stockfish_elo = max(1320, min(3190, target_elo))
                with contextlib.suppress(Exception):
                    await sf_engine.configure(
                        {"UCI_LimitStrength": True, "UCI_Elo": stockfish_elo}
                    )

                has_bias = bool(
                    pref_files or (bias and (bias.get("style") or bias.get("tactical_focus")))
                )
                if has_bias:
                    legal_count = len(list(board.legal_moves))
                    multipv_count = min(6, max(1, legal_count))
                    infos = await sf_engine.analyse(
                        board, chess.engine.Limit(time=0.1, depth=8), multipv=multipv_count
                    )
                    if infos:
                        best_cp, best_mate = parse_score_cp(infos[0].get("score"), board.turn)
                        best_numeric = _score_to_numeric(best_cp, best_mate)
                        # Higher Elo players tolerate less eval drop for stylistic preference
                        max_cp_drop = max(45, min(140, 220 - (stockfish_elo - 1300) // 10))

                        # Preserve deterministic file steering first when requested
                        if pref_files:
                            for item in infos:
                                pv = item.get("pv")
                                if pv:
                                    cand = pv[0]
                                    to_f = chess.FILE_NAMES[chess.square_file(cand.to_square)]
                                    if to_f in pref_files:
                                        return board.san(cand)
                            for item in infos:
                                pv = item.get("pv")
                                if pv:
                                    from_f = chess.FILE_NAMES[chess.square_file(pv[0].from_square)]
                                    if from_f in pref_files:
                                        return board.san(pv[0])

                        best_choice: chess.Move | None = None
                        best_composite = -10**9
                        for item in infos:
                            pv = item.get("pv")
                            if not pv:
                                continue
                            cand = pv[0]
                            cp, mate = parse_score_cp(item.get("score"), board.turn)
                            num = _score_to_numeric(cp, mate)
                            if best_numeric - num > max_cp_drop and best_choice is not None:
                                continue
                            bonus = self._score_candidate_bias(board, cand, pref_files, bias)
                            composite = num + bonus
                            if composite > best_composite:
                                best_composite = composite
                                best_choice = cand

                        if best_choice is not None:
                            return board.san(best_choice)
                        top_pv = infos[0].get("pv")
                        if top_pv:
                            return board.san(top_pv[0])
                else:
                    res = await sf_engine.play(board, chess.engine.Limit(time=0.1, depth=8))
                    if res.move is not None:
                        return board.san(res.move)
            except Exception:
                pass
            finally:
                if sf_engine is not None:
                    with contextlib.suppress(Exception):
                        await sf_engine.quit()

        # 3. Deterministic heuristic alpha-beta fallback
        return self._fallback_move(board, pref_files, bias, target_elo=target_elo)

    def _fallback_move(
        self,
        board: chess.Board,
        pref_files: list[str] | None = None,
        bias: dict[str, Any] | None = None,
        target_elo: int = 1500,
    ) -> str:
        move, _ = search_best_move_and_eval(
            board, target_elo=target_elo, pref_files=pref_files, bias=bias
        )
        return board.san(move)

    async def evaluate_position(self, fen: str) -> dict[str, Any]:
        board = chess.Board(fen)
        if self.stockfish_path:
            sf_engine: chess.engine.UciProtocol | None = None
            try:
                _, sf_engine = await chess.engine.popen_uci(self.stockfish_path)
                info = await sf_engine.analyse(board, chess.engine.Limit(time=0.1, depth=10))
                cp, mate = parse_score_cp(info.get("score"), board.turn)
                pv = info.get("pv")
                best_san = board.san(pv[0]) if pv else None
                return {"centipawns": cp, "mate": mate, "best_move": best_san}
            except Exception:
                pass
            finally:
                if sf_engine is not None:
                    with contextlib.suppress(Exception):
                        await sf_engine.quit()

        best_san: str | None = None
        diff = (
            evaluate_board_white_pov(board)
            if board.turn == chess.WHITE
            else -evaluate_board_white_pov(board)
        )
        if not board.is_game_over():
            best_mv, score_cp = search_best_move_and_eval(board, target_elo=1850, max_nodes=800)
            best_san = board.san(best_mv)
            diff = score_cp
        return {"centipawns": diff, "mate": None, "best_move": best_san}

    async def analyze_game_moves(
        self, pgn_text: str, max_plies: int = 80
    ) -> list[EvaluatedMove]:
        """Evaluate moves in a PGN game for post-game review & blunder classification."""
        game = chess.pgn.read_game(io.StringIO(pgn_text))
        if not game:
            return []

        board = game.board()
        moves = list(game.mainline_moves())[:max_plies]
        results: list[EvaluatedMove] = []

        sf_engine: chess.engine.UciProtocol | None = None
        if self.stockfish_path:
            with contextlib.suppress(Exception):
                _, sf_engine = await chess.engine.popen_uci(self.stockfish_path)

        try:
            for idx, move in enumerate(moves, start=1):
                mover_color = board.turn
                fen_before = board.fen()
                san = board.san(move)

                best_san: str | None = None
                cp_before: int | None = None
                mate_before: int | None = None

                if sf_engine is not None:
                    try:
                        info_before = await sf_engine.analyse(
                            board, chess.engine.Limit(time=0.03, depth=8)
                        )
                        cp_before, mate_before = parse_score_cp(
                            info_before.get("score"), mover_color
                        )
                        pv = info_before.get("pv")
                        if pv:
                            best_san = board.san(pv[0])
                    except Exception:
                        cp_before = None

                if cp_before is None and mate_before is None:
                    best_mv, sc = search_best_move_and_eval(board, target_elo=1850, max_nodes=450)
                    best_san = board.san(best_mv)
                    cp_before = sc

                board.push(move)
                fen_after = board.fen()

                cp_after: int | None = None
                mate_after: int | None = None
                if sf_engine is not None:
                    try:
                        info_after = await sf_engine.analyse(
                            board, chess.engine.Limit(time=0.03, depth=8)
                        )
                        cp_after, mate_after = parse_score_cp(
                            info_after.get("score"), mover_color
                        )
                    except Exception:
                        cp_after = None

                if cp_after is None and mate_after is None:
                    eval_w = evaluate_board_white_pov(board)
                    cp_after = eval_w if mover_color == chess.WHITE else -eval_w

                before_num = _score_to_numeric(cp_before, mate_before)
                after_num = _score_to_numeric(cp_after, mate_after)
                cp_loss = max(0, before_num - after_num)

                if best_san == san or cp_loss <= 20:
                    classification = "best"
                elif cp_loss <= 60:
                    classification = "good"
                elif cp_loss <= 130:
                    classification = "inaccuracy"
                elif cp_loss <= 260:
                    classification = "mistake"
                else:
                    classification = "blunder"

                # Normalize reported centipawns to White POV for consistent eval bar plotting
                white_cp = (
                    cp_after
                    if (cp_after is not None and mover_color == chess.WHITE)
                    else (-cp_after if cp_after is not None else None)
                )
                white_mate = (
                    mate_after
                    if (mate_after is not None and mover_color == chess.WHITE)
                    else (-mate_after if mate_after is not None else None)
                )

                results.append(
                    EvaluatedMove(
                        ply=idx,
                        san=san,
                        fen_before=fen_before,
                        fen_after=fen_after,
                        centipawns=white_cp,
                        mate=white_mate,
                        best_move=best_san,
                        cp_loss=cp_loss,
                        classification=classification,
                    )
                )
        finally:
            if sf_engine is not None:
                with contextlib.suppress(Exception):
                    await sf_engine.quit()

        return results


engine_service = EngineService()
