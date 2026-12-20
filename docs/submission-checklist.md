# Final hackathon submission checklist

JeevaLink is a **supervised synthetic demonstration**, not an emergency or clinical service.

- [x] Public [source repository](https://github.com/saralaufeyson/jeevalink) has milestone commits, [AGENTS.md](../AGENTS.md), a reproducible [local test report](test-report.md) and [Codex lifecycle evidence](evidence/codex-summary.md).
- [x] [Live demo](https://jeevalink-eight.vercel.app) and [third-party notices](https://jeevalink-eight.vercel.app/THIRD_PARTY_NOTICES.md) were verified during Ship; [hosted screenshots](evidence/ship/README.md) show real synthetic sessions.
- [x] The [README](../README.md) explains the problem, solution, architecture, workflow, privacy limits, local setup and tests; the [2–3 minute walkthrough](demo-script.md) is ready.
- [x] Dedicated Supabase Free and Vercel Hobby resources use 500 fictional donors and fictional facilities. Signup is configured off. The persistent simulation notice and separation of acceptance, screening and collection remain visible.
- [x] Lightweight [CI workflow](../.github/workflows/ci.yml) checks install, strict typecheck/build, deterministic fixtures and local documentation links without hosted credentials or database writes.
- [x] [GitHub Actions CI run #1](https://github.com/saralaufeyson/jeevalink/actions/runs/50597606804) passed on commit `3c712d2`: locked install, typecheck/build, fixture tests and link validation. Local checks are recorded separately in the session log.
- [ ] Privately give judges the coordinator and donor A/B/C demo credentials and explain that coordinator reset changes the shared synthetic state. Never put credentials in the submission form, public repo or screenshots.
- [ ] Submit the live URL, repository URL, short demo walkthrough and evidence links in the organizer's required format. The operator makes this final submission decision.

The full disposable local acceptance suite remains a manual command: `npm run test:browser:install` then `npm run test:acceptance -- --confirm-disposable`, with Docker Desktop and no hosted target. Known limits and hosted verification scope are in the [deployment checklist](deployment-checklist.md) and [review report](review-report.md). No real donor contact, medical eligibility decision or clinical validation is implied.
