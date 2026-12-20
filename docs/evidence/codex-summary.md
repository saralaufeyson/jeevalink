# Codex usage evidence — JeevaLink

This is a compact index of the [chronological session log](session-log.md), [test evidence](../test-report.md), [review findings](../review-report.md) and actual Git history. Model labels, reasoning efforts and rationales below were supplied by the operator; they are not independent runtime telemetry. The log retains original prompts/outputs, corrections, commands, files and limitations. Historical “Design” work belongs to the official **Plan** lifecycle. Document was approved and closed. Ship was approved for a supervised synthetic demo; Automate adds a lightweight credential-free CI workflow.

| Lifecycle / work | Operator-confirmed model and effort | Actual capabilities and output | Human decision |
| --- | --- | --- | --- |
| Understand / Stage 1 | GPT-6.1 Sol, Medium | Requirements research, source/assumption separation, docs/understand.md and initial evidence | Conditionally approved; requested a project rename before further work |
| Plan / Stage 2 Design and revisions | GPT-6.1 Sol, Medium; revision High | Architecture, schema, state diagrams, deterministic fixture and safety design in docs/design.md | Conditional review, then approved revised baseline |
| Plan / Stage 3 | GPT-6.1 Sol, Medium | Milestone sequencing, dependencies and conventions in docs/implementation-plan.md and AGENTS.md | Approved and closed |
| Build / M1 | GPT-6.1 (subvariant unspecified), Low | npm/Vite/React scaffold, visual shell, license inventory, typecheck/build | Approved; deferred four M6 UI suggestions |
| Build / M2 | GPT-6 Astra, High | Versioned SQL, generated 500-profile seed, disposable local DB checks | Approved from recorded results |
| Build / M3 | GPT-6 Astra, High | Auth/RLS/sanitized reads, independent local tokens, security tests | Approved |
| Build / M4 | GPT-6 Astra, High | Transactional matching/lifecycle/manual clock, real-session regression | Approved |
| Build / M5 | GPT-6 Astra, High | Private Cron tick, actual scheduled waves and concurrent race checks | Approved |
| Build / M6 and presentation corrections | GPT-6 Astra, Medium; corrections Low | React/Leaflet UI, real-session browser checks/screenshots, targeted presentation fixes | Functionality conditional, corrections accepted; Build closed |
| Test / M7 | GPT-6 Astra, High | Repository-owned Playwright, disposable Supabase, ten resets, Cron/concurrency and real-session acceptance report | Approved; Test closed |
| Review / assessment and R1–R4 fixes | GPT-6 Astra, High | Source review with independent agents, targeted browser reproduction, SQL/UI corrections, focused local Auth/browser regression | Findings approved, then corrections approved; Review closed |
| Document / submission preparation | GPT-6 Sol, Medium | README/evidence consolidation, notice packaging, link/build checks | Approved and closed |
| Ship / hosted synthetic demo | GPT-6 Sol, Light | Dedicated Supabase Free backend, Vercel Hobby deployment, real hosted sessions, manual/Cron workflow, notice and reset checks | Ship authorized; operator confirmed Free plan; submission decision remains human |
| Automate | Pending operator confirmation | Credential-free CI and submission checklist; [first hosted run passed](https://github.com/saralaufeyson/jeevalink/actions/runs/50597606804) | Ship approved; Automate authorized |

Selection rationales are recorded with their individual prompts in the [session log](session-log.md), including the operator's Review rationale. Stage 1 and Stage 2 records retain any original pending wording as history; later operator confirmations and approvals supersede it. For Document, the operator confirmed GPT-6 Sol with Medium reasoning and explained: “We don't need high reasoning for documentation.” For Ship, the operator confirmed GPT-6 Sol with Light reasoning because this was a shipping and correction session.

The repository records these observed milestone commits (short hashes shown; inspect Git for full hashes and dates):

| Commit | Subject |
| --- | --- |
| 4b61163 | stage1 |
| 2a93cb0 | stage-2 design |
| 8197e4b | stage 3 - plan |
| 8920bed | stage 4 - skeleton and ui |
| e0eeb54 | feat: add constrained database schema and deterministic fixtures |
| dd934e0 | feat: enforce demo authentication and authorized data access |
| ab2eab2 | feat: implement deterministic dispatch and request lifecycle |
| 68cb662 | feat: add database-driven wave scheduling and concurrency checks |
| 53a1c9e | feat: complete map-first coordination and mobile donor workflows |
| 0eb8f3f | test: verify JeevaLink workflows and reproducible demonstration |
| faa209b | docs: record JeevaLink release-readiness review |
| e03a4a4 | fix: protect audit details and preserve reliable UI interactions |
| 36382d4 | docs: prepare JeevaLink submission and package notices |
| 972c091 | docs: record verified JeevaLink deployment and hosted evidence |
| 84de0cf | docs: record Ship publication verification |
| 3c712d2 | ci: verify build fixtures and documentation links |

Document commit: `36382d4` (`docs: prepare JeevaLink submission and package notices`). The [M7 recorded output](m7/results.txt) includes actual local acceptance. [Real-session M7 screenshots](m7/README.md) and [earlier M6 screenshots](screenshots/m6/README.md) have distinct provenance. [Hosted Ship screenshots](ship/README.md) and the [deployment checklist](../deployment-checklist.md) record the separate live-domain checks. Neither local nor hosted checks establish clinical or formal accessibility readiness.

