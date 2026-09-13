#!/bin/sh

# Find stockfish path automatically
STOCKFISH_PATH=$(which stockfish 2>/dev/null || echo "")
if [ -n "$STOCKFISH_PATH" ]; then
    export STOCKFISH_PATH="$STOCKFISH_PATH"
fi

# Run database migrations — non-fatal: app will handle DB errors at runtime
echo "Attempting DB init..."
python -c "from backend.core.database import init_db; init_db()" 2>&1 || \
    echo "WARNING: DB init failed (may be a connectivity issue). Proceeding anyway."

# Start the application
echo "Starting uvicorn on port ${PORT:-8080}..."
exec python -m uvicorn backend.main:app --host 0.0.0.0 --port "${PORT:-8080}"
