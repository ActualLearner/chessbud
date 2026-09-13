FROM python:3.12-slim

# Install system dependencies
# stockfish: chess engine (required)
# libpq-dev: PostgreSQL client libs for psycopg
RUN apt-get update && apt-get install -y --no-install-recommends \
    stockfish \
    libpq-dev \
    gcc \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python deps directly (no venv needed inside Docker)
RUN pip install --no-cache-dir \
    "fastapi>=0.115" \
    "uvicorn[standard]>=0.30" \
    "sqlmodel>=0.0.21" \
    "psycopg[binary]>=3.1" \
    "python-jose[cryptography]>=3.3" \
    "passlib[bcrypt]>=1.7" \
    "authlib>=1.3" \
    "httpx>=0.27" \
    "google-genai>=0.8" \
    "python-chess>=1.999" \
    "python-multipart>=0.0.9" \
    "pydantic-settings>=2.5" \
    "starlette>=0.41" \
    "itsdangerous>=2.2" \
    "email-validator>=2.1"

# Copy source code
COPY backend/ backend/

# Create init_db entrypoint
COPY scripts/start.sh /app/start.sh
RUN chmod +x /app/start.sh

# Expose port — Azure Container Apps injects PORT env var (default 8080)
EXPOSE 8080

# Non-root user for security
RUN useradd -m -u 1000 appuser && chown -R appuser /app
USER appuser

CMD ["/app/start.sh"]
