# Python type checker: Pyright strict

We use Pyright in strict mode (via `basedpyright` for maximum strictness) rather than mypy. Pyright has better type inference, faster analysis, and is editor-agnostic — it works via LSP in any editor including Neovim. mypy was rejected because Pyright catches more errors with less configuration in practice. Pyright strict mode is enforced in CI to prevent type regressions.
