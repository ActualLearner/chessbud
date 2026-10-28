# pyright: reportPrivateImportUsage=false, reportUnknownMemberType=false
import json
from typing import Any, cast

from backend.core.config import settings
from google import genai

_GEMINI_MODEL = "gemini-2.5-flash"


class DirectorService:
    def __init__(self, api_key: str | None = None) -> None:
        self.api_key = api_key or settings.gemini_api_key
        self._client: genai.Client | None = (
            genai.Client(api_key=self.api_key) if self.api_key else None
        )

    @property
    def client(self) -> genai.Client | None:
        return self._client

    async def generate_practice_suggestions(
        self,
        strengths: list[str],
        weaknesses: list[str],
    ) -> list[str]:
        if not self._client:
            return self._fallback_suggestions(weaknesses)

        try:
            client = self._client
            assert client is not None
            prompt = (
                "You are the ChessBud Director. Analyze the following Player's "
                "strengths and weaknesses:\n"
                f"Strengths: {', '.join(strengths) if strengths else 'None detected'}\n"
                f"Weaknesses: {', '.join(weaknesses) if weaknesses else 'None detected'}\n\n"
                "Provide 2-3 concise, highly actionable chess practice suggestions for the Player. "
                'Format as a JSON array of strings: ["suggestion 1", "suggestion 2"].'
            )
            response = await client.aio.models.generate_content(
                model=_GEMINI_MODEL, contents=[prompt]
            )
            text = str(response.text).strip()
            if "[" in text and "]" in text:
                start = text.index("[")
                end = text.rindex("]") + 1
                parsed = json.loads(text[start:end])
                if isinstance(parsed, list):
                    return [str(item) for item in cast(list[object], parsed)]
            return self._fallback_suggestions(weaknesses)
        except Exception:
            return self._fallback_suggestions(weaknesses)

    def _fallback_suggestions(self, weaknesses: list[str]) -> list[str]:
        suggestions: list[str] = []
        for w in weaknesses:
            w_lower = w.lower()
            if "queenside" in w_lower:
                suggestions.append(
                    "Practice defending against queenside pawn storms and flank counterplay."
                )
            elif "endgame" in w_lower:
                suggestions.append("Review fundamental rook endgames and pawn promotion technique.")
            elif "opening" in w_lower:
                suggestions.append("Refine your main opening repertoire against critical lines.")
            else:
                suggestions.append(f"Focus on deliberate practice around: {w}")
        if not suggestions:
            suggestions = [
                "Practice high-pressure tactical puzzles to improve tactical awareness.",
                "Review recent sparring sessions to analyze recurring inaccuracies.",
            ]
        return suggestions[:3]

    async def produce_initial_bias(
        self,
        mode: str,
        pre_game_prompt: str | None,
        player_rating: int = 1500,
        weakness_profile: list[dict[str, object]] | dict[str, object] | None = None,
        strength_profile: list[dict[str, object]] | dict[str, object] | None = None,
        scouted_username: str | None = None,
        scouted_repertoire: dict[str, Any] | None = None,
        scouted_elo: int | None = None,
        opponent_submode: str | None = None,
        player_color: str = "white",
    ) -> dict[str, object]:
        if not self._client:
            return self._fallback_bias(
                mode,
                pre_game_prompt,
                player_rating,
                weakness_profile,
                strength_profile,
                scouted_username,
                scouted_repertoire,
                scouted_elo,
                opponent_submode,
                player_color,
            )

        try:
            client = self._client
            assert client is not None
            weakness_dump = json.dumps(weakness_profile) if weakness_profile else "None"
            strength_dump = json.dumps(strength_profile) if strength_profile else "None"
            prompt = (
                "You are the ChessBud Director. Configure initial chess engine bias parameters "
                "for a Sparring Session based on:\n"
                f"- Sparring Mode: {mode}\n"
                f"- Pre-Game Prompt: {pre_game_prompt or 'None'}\n"
                f"- Player Rating: {player_rating}\n"
                f"- Weakness Profile: {weakness_dump}\n"
                f"- Strength Profile: {strength_dump}\n"
                f"- Scouted Opponent: {scouted_username or 'None'}\n"
                f"- Opponent Sub-Mode: {opponent_submode or 'None'}\n\n"
                "Return a JSON object with: style (aggressive, solid, positional, tactical), "
                "focus (brief text), preferred_files (e.g. ['a', 'b', 'c'] for queenside, "
                "['f', 'g', 'h'] for kingside, or empty list), opening_restrictions (list of str), "
                "piece_square_bias (dict or empty)."
            )
            response = await client.aio.models.generate_content(
                model=_GEMINI_MODEL, contents=[prompt]
            )
            text = str(response.text).strip()
            if "{" in text and "}" in text:
                start = text.index("{")
                end = text.rindex("}") + 1
                parsed = json.loads(text[start:end])
                if isinstance(parsed, dict):
                    res = cast(dict[str, object], parsed)
                    fallback = self._fallback_bias(
                        mode,
                        pre_game_prompt,
                        player_rating,
                        weakness_profile,
                        strength_profile,
                        scouted_username,
                        scouted_repertoire,
                        scouted_elo,
                        opponent_submode,
                        player_color,
                    )
                    # Preserve critical deterministic fields from fallback
                    for k in (
                        "target_elo",
                        "opening_book",
                        "opening_variations",
                        "opening_name",
                        "opening_eco",
                        "scouted_username",
                        "opponent_submode",
                    ):
                        if k in fallback:
                            res[k] = fallback[k]
                    if weakness_profile:
                        res["weakness_profile"] = weakness_profile
                    if strength_profile:
                        res["strength_profile"] = strength_profile
                    return res
            return self._fallback_bias(
                mode,
                pre_game_prompt,
                player_rating,
                weakness_profile,
                strength_profile,
                scouted_username,
                scouted_repertoire,
                scouted_elo,
                opponent_submode,
                player_color,
            )
        except Exception:
            return self._fallback_bias(
                mode,
                pre_game_prompt,
                player_rating,
                weakness_profile,
                strength_profile,
                scouted_username,
                scouted_repertoire,
                scouted_elo,
                opponent_submode,
                player_color,
            )

    def _fallback_bias(
        self,
        mode: str,
        pre_game_prompt: str | None,
        player_rating: int,
        weakness_profile: list[dict[str, object]] | dict[str, object] | None = None,
        strength_profile: list[dict[str, object]] | dict[str, object] | None = None,
        scouted_username: str | None = None,
        scouted_repertoire: dict[str, Any] | None = None,
        scouted_elo: int | None = None,
        opponent_submode: str | None = None,
        player_color: str = "white",
    ) -> dict[str, object]:
        if mode == "opponent_informed":
            target_elo = scouted_elo or player_rating
            submode = opponent_submode or "against_weaknesses"
            is_player_white = str(player_color).lower() in ("white", "playercolor.white")
            engine_color = "black" if is_player_white else "white"

            color_repertoire: list[dict[str, Any]] = []
            if scouted_repertoire is not None:
                raw_rep: object = scouted_repertoire.get(engine_color, [])
                if isinstance(raw_rep, list):
                    raw_list = cast(list[object], raw_rep)
                    color_repertoire = [
                        cast(dict[str, Any], r) for r in raw_list if isinstance(r, dict)
                    ]

            selected_entry: dict[str, Any] | None = None
            if color_repertoire:
                if submode == "against_strengths":
                    sorted_rep = sorted(
                        color_repertoire,
                        key=lambda x: (
                            float(cast(float, x.get("win_rate", 0.0))),
                            int(cast(int, x.get("frequency", x.get("count", 0)))),
                        ),
                        reverse=True,
                    )
                    selected_entry = sorted_rep[0]
                else:
                    sorted_rep = sorted(
                        color_repertoire,
                        key=lambda x: (
                            float(cast(float, x.get("win_rate", 0.0))),
                            -int(cast(int, x.get("frequency", x.get("count", 0)))),
                        ),
                    )
                    selected_entry = sorted_rep[0]

            book_moves: list[str] = []
            opening_name = "Opponent Repertoire"
            opening_eco: str | None = None
            if selected_entry:
                opening_name = str(selected_entry.get("name", "Opponent Repertoire"))
                eco_val = selected_entry.get("eco")
                opening_eco = str(eco_val) if eco_val else None
                raw_moves = selected_entry.get("moves")
                if isinstance(raw_moves, list):
                    book_moves = [str(m) for m in cast(list[object], raw_moves)]

            bias: dict[str, object] = {
                "mode": mode,
                "target_elo": target_elo,
                "scouted_username": scouted_username,
                "opponent_submode": submode,
                "opening_name": opening_name,
                "opening_eco": opening_eco,
                "opening_book": book_moves,
                "preferred_files": [],
                "opening_restrictions": [],
                "piece_square_bias": {},
            }

            if submode == "against_strengths":
                bias["style"] = "solid"
                bias["focus"] = (
                    f"Practice against {scouted_username}'s primary weapon: {opening_name} "
                    f"at Elo {target_elo}"
                )
            else:
                bias["style"] = "aggressive"
                bias["focus"] = (
                    f"Sparring against {scouted_username}'s vulnerable lines in {opening_name} "
                    f"at Elo {target_elo}"
                )

            if weakness_profile:
                w_text = json.dumps(weakness_profile).lower()
                if "queenside" in w_text:
                    bias["preferred_files"] = ["a", "b", "c"]
                elif "kingside" in w_text:
                    bias["preferred_files"] = ["f", "g", "h"]
                elif "center" in w_text or "central" in w_text:
                    bias["preferred_files"] = ["d", "e"]

            return bias

        bias = {
            "mode": mode,
            "style": "solid" if "solid" in (pre_game_prompt or "").lower() else "balanced",
            "focus": pre_game_prompt or "Standard sparring session",
            "target_elo": player_rating,
            "preferred_files": [],
            "opening_restrictions": [],
            "piece_square_bias": {},
        }

        combined_text = (
            f"{pre_game_prompt or ''} "
            f"{json.dumps(weakness_profile) if weakness_profile else ''} "
            f"{json.dumps(strength_profile) if strength_profile else ''}"
        ).lower()

        if weakness_profile:
            bias["weakness_profile"] = weakness_profile
            bias["style"] = "aggressive"
            bias["focus"] = "Targeting player weakness patterns"

        if strength_profile:
            bias["strength_profile"] = strength_profile
            bias["style"] = "solid"
            bias["focus"] = "Testing player strengths under solid resistance"

        if "queenside" in combined_text:
            bias["preferred_files"] = ["a", "b", "c"]
            bias["focus"] = "Targeting queenside structures and patterns"
        elif "kingside" in combined_text:
            bias["preferred_files"] = ["f", "g", "h"]
            bias["focus"] = "Targeting kingside structures and patterns"
        elif "center" in combined_text or "central" in combined_text:
            bias["preferred_files"] = ["d", "e"]

        return bias

    async def produce_midgame_bias(
        self,
        fen: str,
        move_history: list[str],
        prompt: str,
        current_bias: dict[str, object],
    ) -> dict[str, object]:
        if not self._client:
            return self._fallback_midgame_bias(prompt, current_bias)

        try:
            client = self._client
            assert client is not None
            prompt_text = (
                "You are the ChessBud Director. The Player sent a Mid-Game Prompt to redirect the "
                "engine's move evaluation bias during an ongoing sparring session:\n"
                f"- Current FEN: {fen}\n"
                f"- Moves played: {' '.join(move_history[-10:]) if move_history else 'None'}\n"
                f"- Mid-Game Prompt: {prompt}\n"
                f"- Existing bias: {json.dumps(current_bias)}\n\n"
                "Produce updated engine bias parameters incorporating the new instruction "
                "gradually as natural positional opportunities arise. Return JSON: style, focus, "
                "preferred_files (e.g. ['a', 'b', 'c'] if queenside, ['f', 'g', 'h'] if kingside, "
                "or empty), tactical_focus (boolean)."
            )
            response = await client.aio.models.generate_content(
                model=_GEMINI_MODEL, contents=[prompt_text]
            )
            text = str(response.text).strip()
            if "{" in text and "}" in text:
                start = text.index("{")
                end = text.rindex("}") + 1
                parsed = json.loads(text[start:end])
                if isinstance(parsed, dict):
                    merged = dict(current_bias)
                    merged.update(cast(dict[str, object], parsed))
                    merged["mid_game_prompt"] = prompt
                    return merged
            return self._fallback_midgame_bias(prompt, current_bias)
        except Exception:
            return self._fallback_midgame_bias(prompt, current_bias)

    def _fallback_midgame_bias(
        self,
        prompt: str,
        current_bias: dict[str, object],
    ) -> dict[str, object]:
        merged = dict(current_bias)
        merged["mid_game_prompt"] = prompt
        lower = prompt.lower()
        if "queenside" in lower:
            merged["preferred_files"] = ["a", "b", "c"]
        elif "kingside" in lower:
            merged["preferred_files"] = ["f", "g", "h"]
        elif "center" in lower or "central" in lower:
            merged["preferred_files"] = ["d", "e"]
        if "attack" in lower or "tactical" in lower:
            merged["style"] = "aggressive"
        elif "solid" in lower or "defend" in lower:
            merged["style"] = "solid"
        return merged

    async def generate_hint_tier_1(
        self,
        fen: str,
        player_rating: int = 1500,
    ) -> dict[str, str]:
        if not self._client:
            return self._fallback_hint_tier_1(player_rating)

        try:
            client = self._client
            assert client is not None
            calib = (
                "foundational reminder"
                if player_rating < 1000
                else (
                    "principle-level question" if player_rating > 1400 else "positional principle"
                )
            )
            prompt = (
                "You are the ChessBud Director. Provide Hint Tier 1 for the Player.\n"
                f"- FEN: {fen}\n"
                f"- Player Rating: {player_rating}\n\n"
                f"Provide a chess principle relevant to this position, calibrated as a {calib}. "
                "Do not name specific moves or pieces. Keep it concise (1-2 sentences)."
            )
            response = await client.aio.models.generate_content(
                model=_GEMINI_MODEL, contents=[prompt]
            )
            text = str(response.text).strip()
            return {"text": text if text else self._fallback_hint_tier_1(player_rating)["text"]}
        except Exception:
            return self._fallback_hint_tier_1(player_rating)

    def _fallback_hint_tier_1(self, player_rating: int) -> dict[str, str]:
        if player_rating < 1000:
            text = (
                "Foundational principle: Ensure every piece is defended, control central squares, "
                "and safeguard your king before attacking."
            )
        elif player_rating > 1400:
            text = (
                "Strategic principle: Which of your minor pieces has the least activity, "
                "and can you challenge your opponent's key central outpost?"
            )
        else:
            text = (
                "Positional principle: Strive for piece coordination, contest open files, "
                "and search for active outposts."
            )
        return {"text": text}

    async def generate_hint_tier_2(
        self,
        fen: str,
        player_rating: int = 1500,
        candidate_moves: list[str] | None = None,
    ) -> dict[str, str]:
        if not self._client:
            return self._fallback_hint_tier_2()

        try:
            client = self._client
            assert client is not None
            cand_str = ", ".join(candidate_moves[:8]) if candidate_moves else "Standard moves"
            prompt = (
                "You are the ChessBud Director. Provide Hint Tier 2 for the Player.\n"
                f"- FEN: {fen}\n"
                f"- Player Rating: {player_rating}\n"
                f"- Move candidates: {cand_str}\n\n"
                "Direct attention toward the right type of thinking without naming pieces. "
                "Point toward board regions or concepts. Keep it concise (1-2 sentences)."
            )
            response = await client.aio.models.generate_content(
                model=_GEMINI_MODEL, contents=[prompt]
            )
            text = str(response.text).strip()
            return {"text": text if text else self._fallback_hint_tier_2()["text"]}
        except Exception:
            return self._fallback_hint_tier_2()

    def _fallback_hint_tier_2(self) -> dict[str, str]:
        return {
            "text": (
                "Direct your attention toward the sector where pieces converge. "
                "Consider which pawn levers open lines and where weaknesses lie "
                "without overcommitting."
            )
        }

    async def generate_hint_tier_3(
        self,
        fen: str,
        player_rating: int = 1500,
        evaluation: dict[str, object] | None = None,
    ) -> dict[str, str]:
        if not self._client:
            return self._fallback_hint_tier_3(evaluation)

        try:
            client = self._client
            assert client is not None
            eval_str = json.dumps(evaluation) if evaluation else "Balanced"
            prompt = (
                "You are the ChessBud Director. Provide Hint Tier 3 for the Player.\n"
                f"- FEN: {fen}\n"
                f"- Player Rating: {player_rating}\n"
                f"- Engine Evaluation: {eval_str}\n\n"
                "Describe the specific board situation (which piece is in danger, concrete threat) "
                "without naming the exact move. Keep it concise (1-2 sentences)."
            )
            response = await client.aio.models.generate_content(
                model=_GEMINI_MODEL, contents=[prompt]
            )
            text = str(response.text).strip()
            return {"text": text if text else self._fallback_hint_tier_3(evaluation)["text"]}
        except Exception:
            return self._fallback_hint_tier_3(evaluation)

    def _fallback_hint_tier_3(self, evaluation: dict[str, object] | None) -> dict[str, str]:
        cp = evaluation.get("centipawns") if evaluation else None
        eval_note = f" (evaluation {cp} cp)" if cp is not None else ""
        return {
            "text": (
                f"Board situation analysis{eval_note}: There is acute tactical tension. "
                "Examine vulnerable pieces in the center and kingside—an opponent threat must be "
                "addressed or an infiltration square seized."
            )
        }

    async def generate_hint_tier_4(
        self,
        fen: str,
        player_rating: int = 1500,
        evaluation: dict[str, object] | None = None,
        best_move: str = "e4",
    ) -> dict[str, str]:
        if not self._client:
            return self._fallback_hint_tier_4(best_move)

        try:
            client = self._client
            assert client is not None
            eval_str = json.dumps(evaluation) if evaluation else "Balanced"
            prompt = (
                "You are the ChessBud Director. Provide Hint Tier 4 for the Player.\n"
                f"- FEN: {fen}\n"
                f"- Player Rating: {player_rating}\n"
                f"- Best Move: {best_move}\n"
                f"- Engine Evaluation: {eval_str}\n\n"
                "Return JSON with: 'move' (exact algebraic move e.g. Nf3), "
                "'justification' (strategic/tactical reasoning), and 'text' "
                "(formatted as 'Best move: <move>. <justification>')."
            )
            response = await client.aio.models.generate_content(
                model=_GEMINI_MODEL, contents=[prompt]
            )
            text = str(response.text).strip()
            if "{" in text and "}" in text:
                start = text.index("{")
                end = text.rindex("}") + 1
                parsed = json.loads(text[start:end])
                if isinstance(parsed, dict):
                    res_map = cast(dict[str, object], parsed)
                    mv = str(res_map.get("move", best_move))
                    just = str(res_map.get("justification", "Strongest tactical continuation."))
                    combined = str(res_map.get("text", f"Best move: {mv}. {just}"))
                    return {"move": mv, "justification": just, "text": combined}
            return self._fallback_hint_tier_4(best_move)
        except Exception:
            return self._fallback_hint_tier_4(best_move)

    def _fallback_hint_tier_4(self, best_move: str) -> dict[str, str]:
        just = (
            f"Playing {best_move} is the strongest move. It optimizes piece coordination, "
            "neutralizes opponent counterplay, and seizes control of vital central squares."
        )
        return {
            "move": best_move,
            "justification": just,
            "text": f"Best move: {best_move}. {just}",
        }


director_service = DirectorService()
