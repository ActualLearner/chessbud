# ChessBud

AI-powered chess improvement and sparring platform. Connect your Chess.com or Lichess account, discover your weaknesses, and spar against a human-like AI that knows your blind spots.

**Domain:** [chessbud.me](https://chessbud.me) · **Repo:** private · **Stack:** Vite + React + TypeScript / FastAPI + Python

## Setup

### Prerequisites

- Node.js 24+
- Python 3.12+
- PostgreSQL (or use Supabase)

### Backend

```bash
cd backend
pip install -e ".[dev]"
cp .env.example .env   # fill in your secrets
uvicorn backend.main:app --reload
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

### Generate API types

With the backend running:

```bash
cd frontend
npm run gen:types
```

### Tests

```bash
# Backend
cd backend && pytest

# Frontend
cd frontend && npm test
```

## Architecture

See [`docs/`](docs/) for the full PRD, architecture decision records (ADRs), and agent configuration.

Key decisions are in [`docs/adr/`](docs/adr/). Implementation tickets are on [GitHub Issues](https://github.com/ActualLearner/chessbud/issues).
