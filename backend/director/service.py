# pyright: reportPrivateImportUsage=false, reportUnknownMemberType=false
import json
from typing import cast

import google.generativeai as genai
from backend.core.config import settings


class DirectorService:
    def __init__(self, api_key: str | None = None) -> None:
        self.api_key = api_key or settings.gemini_api_key
        if self.api_key:
            genai.configure(api_key=self.api_key)

    async def generate_practice_suggestions(
        self,
        strengths: list[str],
        weaknesses: list[str],
    ) -> list[str]:
        if not self.api_key:
            return self._fallback_suggestions(weaknesses)

        try:
            model = genai.GenerativeModel("gemini-1.5-flash")
            prompt = (
                "You are the ChessBud Director. Analyze the following Player's "
                "strengths and weaknesses:\n"
                f"Strengths: {', '.join(strengths) if strengths else 'None detected'}\n"
                f"Weaknesses: {', '.join(weaknesses) if weaknesses else 'None detected'}\n\n"
                "Provide 2-3 concise, highly actionable chess practice suggestions for the Player. "
                'Format as a JSON array of strings: ["suggestion 1", "suggestion 2"].'
            )
            response = await model.generate_content_async(prompt)
            text = str(response.text).strip()
            if "[" in text and "]" in text:
                start = text.index("[")
                end = text.rindex("]") + 1
                parsed = json.loads(text[start:end])
                if isinstance(parsed, list):
                    items = cast(list[object], parsed)
                    return [str(s) for s in items][:3]
            lines = [
                line.lstrip("- *0123456789.").strip() for line in text.split("\n") if line.strip()
            ]
            return lines[:3] if lines else self._fallback_suggestions(weaknesses)
        except Exception:
            return self._fallback_suggestions(weaknesses)

    def _fallback_suggestions(self, weaknesses: list[str]) -> list[str]:
        suggestions: list[str] = []
        for w in weaknesses[:2]:
            suggestions.append(f"Focus tactical drills and opening preparation on {w}.")
        if not suggestions:
            suggestions.append("Continue playing sparring sessions to build confidence.")
            suggestions.append("Focus on piece coordination and king safety in the middlegame.")
        elif len(suggestions) == 1:
            suggestions.append("Practice conversion of tactical advantages in quiet positions.")
        return suggestions

    async def produce_initial_bias(
        self,
        mode: str,
        pre_game_prompt: str | None,
        player_rating: int = 1500,
    ) -> dict[str, object]:
        if not self.api_key:
            return self._fallback_bias(mode, pre_game_prompt, player_rating)

        try:
            model = genai.GenerativeModel("gemini-1.5-flash")
            prompt = (
                "You are the ChessBud Director. Configure initial chess engine bias parameters "
                "for a Sparring Session based on:\n"
                f"- Sparring Mode: {mode}\n"
                f"- Pre-Game Prompt: {pre_game_prompt or 'None'}\n"
                f"- Player Rating: {player_rating}\n\n"
                "Return a JSON object with: style (aggressive, solid, positional, tactical), "
                "focus (brief text), opening_restrictions (list of strings or empty), "
                "piece_square_bias (dict or empty)."
            )
            response = await model.generate_content_async(prompt)
            text = str(response.text).strip()
            if "{" in text and "}" in text:
                start = text.index("{")
                end = text.rindex("}") + 1
                parsed = json.loads(text[start:end])
                if isinstance(parsed, dict):
                    return cast(dict[str, object], parsed)
            return self._fallback_bias(mode, pre_game_prompt, player_rating)
        except Exception:
            return self._fallback_bias(mode, pre_game_prompt, player_rating)

    def _fallback_bias(
        self,
        mode: str,
        pre_game_prompt: str | None,
        player_rating: int,
    ) -> dict[str, object]:
        return {
            "mode": mode,
            "style": "solid" if "solid" in (pre_game_prompt or "").lower() else "balanced",
            "focus": pre_game_prompt or "Standard sparring session",
            "target_elo": player_rating,
            "opening_restrictions": [],
            "piece_square_bias": {},
        }

    async def produce_midgame_bias(
        self,
        fen: str,
        move_history: list[str],
        prompt: str,
        current_bias: dict[str, object],
    ) -> dict[str, object]:
        if not self.api_key:
            return self._fallback_midgame_bias(prompt, current_bias)

        try:
            model = genai.GenerativeModel("gemini-1.5-flash")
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
            response = await model.generate_content_async(prompt_text)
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


director_service = DirectorService()
