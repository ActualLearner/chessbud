import contextlib
import os
import shutil
from typing import Any, cast

import chess
import chess.engine
from backend.core.config import settings


class EngineService:
    def __init__(self) -> None:
        self.stockfish_path = self._resolve_stockfish_path()
        self.maia_weights_path = settings.maia_weights_path
        self.lc0_path = shutil.which("lc0")

    def _resolve_stockfish_path(self) -> str | None:
        if settings.stockfish_path and os.path.exists(settings.stockfish_path):
            return settings.stockfish_path
        candidates = [
            "/home/actual/projects/chessbud/bin/stockfish",
            "/home/actual/projects/chessbud/bin/usr/games/stockfish",
            "/usr/games/stockfish",
            "/usr/local/bin/stockfish",
        ]
        for c in candidates:
            if os.path.exists(c):
                return c
        return shutil.which("stockfish")

    def _resolve_maia_model(self, target_elo: int) -> str | None:
        if not self.maia_weights_path or not os.path.isdir(self.maia_weights_path):
            return None
        tiers = [1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900]
        closest = min(tiers, key=lambda t: abs(t - target_elo))
        model_name = f"maia-{closest}.pb.gz"
        full_path = os.path.join(self.maia_weights_path, model_name)
        if os.path.exists(full_path):
            return full_path
        return None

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

        # Extract file preference from bias if any
        pref_files: list[str] = []
        if bias:
            raw_pref = bias.get("preferred_files")
            if isinstance(raw_pref, list):
                pref_items = cast(list[object], raw_pref)
                pref_files = [str(f) for f in pref_items]
            elif "queenside" in str(bias).lower():
                pref_files = ["a", "b", "c"]
            elif "kingside" in str(bias).lower():
                pref_files = ["f", "g", "h"]

            # Check opening book in bias
            raw_book = bias.get("opening_book")
            if isinstance(raw_book, list) and raw_book:
                book_moves = [str(m) for m in cast(list[object], raw_book)]
                engine_move_index = (
                    len(move_history) // 2
                    if move_history is not None
                    else (board.fullmove_number - 1)
                )
                if 0 <= engine_move_index < len(book_moves):
                    book_san = book_moves[engine_move_index]
                    try:
                        parsed_move = board.parse_san(book_san)
                        if parsed_move in board.legal_moves:
                            return board.san(parsed_move)
                    except Exception:
                        pass

        # 1. Try Maia (lc0 + weights) if available
        maia_model = self._resolve_maia_model(target_elo)
        if self.lc0_path and maia_model:
            try:
                _, engine = await chess.engine.popen_uci([self.lc0_path, f"--weights={maia_model}"])
                res = await engine.play(board, chess.engine.Limit(nodes=1))
                await engine.quit()
                if res.move is not None:
                    return board.san(res.move)
            except Exception:
                pass

        # 2. Fall back to Stockfish with calibrated Elo
        if self.stockfish_path:
            try:
                _, engine = await chess.engine.popen_uci(self.stockfish_path)
                stockfish_elo = max(1320, min(3190, target_elo))
                with contextlib.suppress(Exception):
                    await engine.configure(
                        {
                            "UCI_LimitStrength": True,
                            "UCI_Elo": stockfish_elo,
                        }
                    )
                if pref_files:
                    multipv_count = min(6, len(list(board.legal_moves)))
                    infos = await engine.analyse(
                        board, chess.engine.Limit(time=0.1, depth=8), multipv=multipv_count
                    )
                    await engine.quit()
                    if infos:
                        for item in infos:
                            pv = item.get("pv")
                            if pv:
                                cand = pv[0]
                                cand_file = chess.FILE_NAMES[chess.square_file(cand.to_square)]
                                if cand_file in pref_files:
                                    return board.san(cand)
                        for item in infos:
                            pv = item.get("pv")
                            if pv:
                                cand = pv[0]
                                from_file = chess.FILE_NAMES[chess.square_file(cand.from_square)]
                                if from_file in pref_files:
                                    return board.san(cand)
                        top_pv = infos[0].get("pv")
                        if top_pv:
                            return board.san(top_pv[0])
                else:
                    res = await engine.play(board, chess.engine.Limit(time=0.1, depth=8))
                    await engine.quit()
                    if res.move is not None:
                        return board.san(res.move)
            except Exception:
                pass

        # 3. Fallback: Python-chess heuristic / legal move picker
        return self._fallback_move(board, pref_files)

    def _fallback_move(self, board: chess.Board, pref_files: list[str] | None = None) -> str:
        legal_moves = list(board.legal_moves)
        if not legal_moves:
            raise ValueError("No legal moves available")

        if pref_files:
            file_moves = [
                m
                for m in legal_moves
                if chess.FILE_NAMES[chess.square_file(m.to_square)] in pref_files
                or chess.FILE_NAMES[chess.square_file(m.from_square)] in pref_files
            ]
            if file_moves:
                legal_moves = file_moves

        # Prefer captures and checks in fallback
        captures = [m for m in legal_moves if board.is_capture(m)]
        if captures:
            return board.san(captures[0])
        checks = [m for m in legal_moves if board.gives_check(m)]
        if checks:
            return board.san(checks[0])
        return board.san(legal_moves[0])

    async def evaluate_position(self, fen: str) -> dict[str, Any]:
        board = chess.Board(fen)
        if self.stockfish_path:
            try:
                _, engine = await chess.engine.popen_uci(self.stockfish_path)
                info = await engine.analyse(board, chess.engine.Limit(time=0.1, depth=10))
                await engine.quit()
                score = info.get("score")
                cp: int | None = None
                mate: int | None = None
                if score is not None:
                    pov = score.relative
                    if pov.is_mate():
                        mate = pov.mate()
                    else:
                        cp = pov.score()
                pv = info.get("pv")
                best_san = board.san(pv[0]) if pv else None
                return {
                    "centipawns": cp,
                    "mate": mate,
                    "best_move": best_san,
                }
            except Exception:
                pass

        # Fallback material balance
        piece_values = {
            chess.PAWN: 100,
            chess.KNIGHT: 300,
            chess.BISHOP: 320,
            chess.ROOK: 500,
            chess.QUEEN: 900,
        }
        white_mat = sum(
            len(board.pieces(pt, chess.WHITE)) * val for pt, val in piece_values.items()
        )
        black_mat = sum(
            len(board.pieces(pt, chess.BLACK)) * val for pt, val in piece_values.items()
        )
        diff = white_mat - black_mat if board.turn == chess.WHITE else black_mat - white_mat
        return {"centipawns": diff, "mate": None, "best_move": None}


engine_service = EngineService()
