#!/bin/sh
set -e

# Find stockfish path automatically (varies by distro/install method)
STOCKFISH_PATH=$(which stockfish 2>/dev/null || echo "")

# Set STOCKFISH_PATH env var for the app if not already set
if [ -z "$STOCKFISH_PATH_OVERRIDE" ] && [ -n "$STOCKFISH_PATH" ]; then
    export STOCKFISH_PATH="$STOCKFISH_PATH"
fi

# Run database migrations (create tables)
python -c "from backend.core.database import init_db; init_db()"

# Start the application
exec python -m uvicorn backend.main:app --host 0.0.0.0 --port "${PORT:-8080}"
