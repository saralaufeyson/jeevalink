# JeevaLink — Agent instructions

## Goal
Build a small, runnable emergency blood donor coordination prototype. Optimize for simplicity, correctness, reproducibility and clear evidence of Codex-assisted engineering.

## Scope and constraints
- Solo hackathon project; prefer free services and reusable licensed libraries.
- Use synthetic donor profiles and simulated requests/notifications. Never contact real donors or collect real patient information in the demo.
- Use the approved fictional facility anchors for the MVP. OSM basemap tiles require attribution/policy compliance; do not imply facility participation or verified inventory.
- Follow the approved architecture in docs/design.md: React + TypeScript + Vite, Supabase Auth/Postgres/RPC/Cron and Leaflet; five-second read polling. Do not add Realtime, a custom API server or other architectural features.
- Keep matching deterministic. No LLM or custom ML is required in the product.
- Do not present preliminary donor screening or blood group matching as medical clearance. Staff confirm eligibility, compatibility and actual collection.
- Keep changes small, avoid unnecessary dependencies, do not commit credentials, and document third-party licenses.

## Working process
- Read docs/requirements.md, docs/design.md, docs/implementation-plan.md and docs/evidence/README.md before implementation. The revised design is the architectural baseline; the plan defines sequence and verification.
- Work on one requested stage at a time. Do not proceed to later stages unless requested.
- For each task, state assumptions, proposed changes, acceptance checks and unresolved risks.
- Run relevant checks after changes; report actual commands and results. Never invent tests, commits, model names or evidence.
- Suggest a meaningful commit message; do not push or deploy without explicit authorization.
- Record actual model and reasoning effort only when known; otherwise ask the operator to record them.

## Quality gates
Test radius boundaries, duplicate alerts, unavailable donors, response concurrency, exhausted search radius, cancellation and reopening after screening failure. Keep donor locations and contact details private. Use role-based access and database constraints where applicable. Document setup and demo limitations.

## Development conventions

- Stage 2 is approved and closed at the documentation level. Stage 3 authorizes planning/documentation only; begin implementation milestones only when requested. Approval status is recorded chronologically in docs/evidence/session-log.md.
- Use one root Vite app, strict TypeScript, npm and a committed lockfile. Plain React/CSS and a small typed Supabase API wrapper suffice; no generalized service/repository framework or duplicate frontend matching engine.
- Keep authoritative time, matching, lifecycle and writes in transactional database functions. Retain the approved shared transaction lock, constraints, RLS, explicit function ownership/role checks and private donor data; never bypass them for the demo.
- Add ordered versioned SQL migrations; replay on a disposable test database before shared targets. Never rewrite applied migrations or run destructive tests/resets against the shared demo. Generate public database types with API changes.
- Keep one deterministic seed source for initial load/reset and preserve the approved 500-donor A/B/C scenario and account mappings. Exact workflow/timing rules remain in design.md rather than this file.
- Keep browser configuration to the Supabase URL/publishable key. Ignore local credentials, secret keys, test tokens and browser auth state; prepare external configuration for human action without committing it.
- Follow each milestone's definition of done in docs/implementation-plan.md. Use targeted SQL/API/browser checks that exercise real behavior; commands in plans are proposals until run. Do not mark a milestone complete with unresolved correctness/security failures.
- Append session evidence with operator-confirmed model/effort/rationale, human decisions, actual outputs/checks and real Git status/hash when available. Retain earlier evidence and distinguish planned deliverables from generated files. Prepare small meaningful commits; do not push or publish without authorization.

## Usage Efficiency

- Read only documents relevant to the current milestone.
- Do not reread the entire historical session log unless necessary.
- Use targeted file searches instead of full repository scans.
- Preserve approved architectural decisions.
- Avoid redundant verification commands.
- Retain all essential correctness, security and medical safety checks.
- Append concise session evidence without rewriting previous entries.
- Keep final responses concise and reference generated artifacts.
- Do not introduce features outside the authorized milestone.
- Stop once the milestone's definition of done is satisfied.
## Evidence lifecycle names

Use the operator-confirmed lifecycle names for new evidence: Understand, Plan, Build, Test, Review, Document, Ship and Automate. Historical Design work belongs under Plan; preserve existing session records and approvals. Milestones M1–M6 remain within Build unless the operator explicitly starts another lifecycle stage.
