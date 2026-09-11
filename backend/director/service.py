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
