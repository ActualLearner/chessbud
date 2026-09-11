# Backend stack: FastAPI modular monolith on Azure

We chose FastAPI (Python) as a single modular monolith deployed on Azure Student credits. Microservices were considered but rejected for V1 — the operational overhead of multiple deployments slows iteration without meaningful benefit at this scale. The chess engine (Stockfish + Maia) runs as managed subprocesses inside the monolith. If the engine becomes a bottleneck, it can be extracted into a separate service in V2 without changing the rest of the architecture.
