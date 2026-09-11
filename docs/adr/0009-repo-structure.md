# Repo structure: monorepo (frontend/ + backend/)

Frontend and backend live in the same repository under `frontend/` and `backend/` directories. This was chosen primarily because the `openapi-typescript` type generation step (ADR-0008) is trivial to run when both are co-located. It also enables atomic commits across the full stack and a single PR for full-stack changes, which suits a small team. Separate repos were considered but rejected as unnecessary operational overhead at V1 scale.
