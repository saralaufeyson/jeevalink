# BloodRoute — Agent instructions

## Goal
Build a small, runnable emergency blood donor coordination prototype. Optimize for simplicity, correctness, reproducibility and clear evidence of Codex-assisted engineering.

## Scope and constraints
- Solo hackathon project; prefer free services and reusable licensed libraries.
- Use synthetic donor profiles and simulated requests/notifications. Never contact real donors or collect real patient information in the demo.
- Real facility locations may be imported from OpenStreetMap with attribution; do not imply facility participation or verified blood inventory.
- Use React + TypeScript + Vite, Supabase (Postgres, optional Realtime) and Leaflet as proposed defaults; justify changes before implementing.
- Keep matching deterministic. No LLM or custom ML is required in the product.
- Do not present preliminary donor screening or blood group matching as medical clearance. Staff confirm eligibility, compatibility and actual collection.
- Keep changes small, avoid unnecessary dependencies, do not commit credentials, and document third-party licenses.

## Working process
- Read docs/requirements.md and docs/evidence/README.md before editing.
- Work on one requested stage at a time. Do not proceed to later stages unless requested.
- For each task, state assumptions, proposed changes, acceptance checks and unresolved risks.
- Run relevant checks after changes; report actual commands and results. Never invent tests, commits, model names or evidence.
- Suggest a meaningful commit message; do not push or deploy without explicit authorization.
- Record actual model and reasoning effort only when known; otherwise ask the operator to record them.

## Quality gates
Test radius boundaries, duplicate alerts, unavailable donors, response concurrency, exhausted search radius, cancellation and reopening after screening failure. Keep donor locations and contact details private. Use role-based access and database constraints where applicable. Document setup and demo limitations.
