# LLM provider: Google Gemini via google-generativeai

We chose Google Gemini as the LLM powering the Director layer (prompt translation, hint generation, insight summaries, matchup analysis). The primary reason is cost — Gemini offers the most generous free tier. We use the `google-generativeai` Python SDK directly rather than a provider-agnostic wrapper (e.g. LiteLLM) to keep the dependency surface small. If we need to swap providers later, the Director layer is isolated enough to make this a contained change.
