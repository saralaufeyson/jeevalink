# Stage 1 — Understand

Research date: 5 December 2026. Scope: a solo hackathon simulation in Bengaluru; no application implementation in this stage. Baseline: [requirements](requirements.md).

**Evidence labels:** Verified = supported by linked primary sources; Assumption = unvalidated project hypothesis; Proposed = prototype requirement or engineering judgment. Desk research only: no interviews, system login, API integration or clinical validation was performed. Published feature descriptions do not prove operational performance.

## Problem and existing solutions

**Verified:** WHO recommends organized voluntary unpaid donation, donor management, infection screening and compatibility testing. Recruiting a willing donor alone cannot establish safe, usable blood. See [WHO blood safety and availability](https://www.who.int/news-room/fact-sheets/detail/blood-safety-and-availability/).

| Existing approach | Verified capability / limitation | Implication for BloodRoute (inference) |
| --- | --- | --- |
| eRaktKosh | Its [official overview](https://eraktkosh.mohfw.gov.in/BLDAHIMS/bloodbank/about.cnt) describes donor management, inventory, screening workflows and alerts. Its [FAQ](https://eraktkosh.mohfw.gov.in/BLDAHIMS/bloodbank/eraktkoshfaq.cnt) tells users to check stock update dates or LIVE status. | Do not claim donor alerts or location search are novel. Inventory freshness must be considered; this research did not measure stale records or establish missing dispatch features. |
| Friends2Support donor directory | Its [disclaimer](https://www.friends2support.org/inner/news/disclaimer.aspx) describes users contacting listed donors and disclaims responsibility for donor willingness. | A listing does not guarantee current willingness. Explicit availability and tracked responses are useful prototype features. Do not scrape or reuse its donor records. |
| Manual calls / forwarded appeals | **Assumption:** coordinators may repeat calls, encounter unavailable volunteers and lose track of responses across channels. No local workflow interviews were conducted. | Demonstrate one request timeline and deduplicated waves; validate this hypothesis with coordinators before claiming reduced workload. |

**Limitations to address, not measured competitor defects:** a donor listing is not a commitment; an acceptance is not screening or collection; location proximity is not travel time; inventory lookup and donor recruitment solve different tasks. Duplicate outreach, stale availability, cancellations and competing responses are engineering risks requiring explicit handling. Public descriptions reviewed do not establish whether existing systems already handle all these cases.

**Assumption:** staff would find a visible 3 → 5 → 10 km escalation workflow useful. No evidence here establishes that these radii, response intervals or response targets are clinically appropriate, or that this prototype improves outcomes.

## MVP feasibility and boundaries

**Proposed:** retain React + TypeScript + Vite, Supabase/Postgres and Leaflet. A small seeded dataset, deterministic distance calculation and simulated notifications are feasible for a solo prototype. No LLM, ML, routing engine, external messaging or live inventory integration is needed. Realtime is optional; database state must remain authoritative.

Use a configurable demo clock/manual advance for repeatability; do not depend on a browser timer continuing after the tab closes. In a later design stage, choose one authorized database operation per wave/response, with transactions and uniqueness constraints to protect retries and concurrency. These are design directions, not implemented guarantees. Hosted service availability and quotas remain setup risks; no free-tier capacity or uptime claim is made.

Restrict the demo to red-cell requests and exact ABO/Rh group equality as an intentionally narrow recruitment filter. Do not implement a transfusion compatibility matrix or label a match medically compatible. Keep requested units, accepted volunteers and staff-recorded collected units as separate quantities; never assume one acceptance supplies one unit. Proposed response target: independently configured, default two volunteers for the sample two-unit scenario, purely for demonstration.

Non-goals remain real emergencies, real contacts or patient records, clinical eligibility decisions, verified stock, national deployment and external messaging. Existing facility data never implies participation.

## Reuse and public data

These are candidates, not installed or imported assets. License observations concern upstream files reviewed today; verify the exact selected versions and transitive notices before reuse.

| Component / dataset | Proposed use and license evidence |
| --- | --- |
| React; Vite | UI and build tooling; [React MIT](https://github.com/react/react/blob/main/LICENSE), [Vite MIT](https://github.com/vitejs/vite/blob/main/LICENSE). Retain copyright/license notices. |
| TypeScript | Typed workflow models; [Apache-2.0](https://github.com/microsoft/TypeScript/blob/main/LICENSE.txt). Preserve applicable license and notices. |
| Leaflet | Facility map and radius display; upstream currently lists [BSD-2-Clause](https://github.com/Leaflet/Leaflet/blob/main/LICENSE). Retain notices; check the chosen release. |
| Supabase JS / Postgres | Auth, database access and transactional state; [JS client MIT](https://github.com/supabase/supabase-js/blob/master/LICENSE). Hosted service terms are separate from SDK licensing. |
| OpenStreetMap / Overpass | Optional small Bengaluru facility snapshot. [Overpass](https://wiki.openstreetmap.org/wiki/Overpass_API) queries OSM data; [OSM ODbL terms](https://www.openstreetmap.org/copyright) require attribution and applicable database share-alike obligations. Store source IDs, query, retrieval date and attribution alongside any future import; check locations manually. Coverage, tags and operational status are unverified. |
| UCI Blood Transfusion Service Center | [748 historical donor records, CC BY 4.0](https://archive.ics.uci.edu/dataset/176/blood+transfusion+service+center). Recency/frequency/volume/history and a historical donation label do not supply location, blood group or current availability. **Reject for demo donor seeding:** these are real historical records and unsuitable for this workflow; no ML is needed. |
| Project-authored synthetic fixtures | Preferred donor dataset: stable fake IDs, invented coordinates, blood groups, opt-in/availability and generic restriction flags. No real names, phone numbers, medical histories or scraped records. Include deliberately empty waves and boundary cases; do not claim population representativeness. |

If standard OSM tiles are selected later, follow the separate [tile usage policy](https://operations.osmfoundation.org/policies/tiles/): visible attribution, required request identification, caching and no bulk/offline prefetch. Tiles are best-effort, with no SLA; keep a usable list view when the map fails. An OSM data license is not unlimited tile hosting permission. Maintain third-party notices when actual versions/assets are selected.

## Functional requirements (proposed)

| ID | Required behavior |
| --- | --- |
| F1 | Authorized coordinator selects a seeded facility, exact blood group, positive integer units, urgency and response target. Validate inputs; no patient fields or free-text medical details. Urgency is a display label, not medical triage. |
| F2 | Match only opted-in, available, unrestricted synthetic donors of the requested group. Use facility-to-donor straight-line distance, inclusive radius boundary, then stable donor ID for ties. Missing/invalid coordinates are excluded with an explicit reason. |
| F3 | Dispatch simulated alerts at configurable increasing radii (defaults 3, 5, 10 km). Recheck availability at dispatch; one alert per request/donor even after retries or reopening. Advance only while searching; show maximum-radius exhaustion explicitly. |
| F4 | Donors see only their own alerts and may accept/decline active alerts. Handle repeated submissions and simultaneous responses atomically. Late responses after pause/cancellation cannot restart expansion or imply collection. |
| F5 | Pause expansion at the response target; keep accepted, screening passed/failed and collected counts separate. Staff alone record screening outcomes and actual collected units. Failed screening or lost availability can reopen the remaining search without re-alerting prior recipients. |
| F6 | Allow cancellation, with no further alerts or collection updates; distinguish searching, paused, exhausted/unmet, cancelled and fulfilled. Fulfillment requires the requested staff-recorded collection total. Reopening an exhausted search with no new candidates remains unmet. |
| F7 | Show authorized map/list views, counts, wave radius, unmet reason and an audit timeline of actor, action and time. A restricted demo reset restores the same seed and clock state. |

## Non-functional requirements and safeguards (proposed)

- **Correctness:** server/database enforcement of roles, legal transitions, positive counts and unique request/donor alerts. Serialize dispatch, cancellation and responses per request so retries and races cannot bypass state checks. Audit changes atomically; reject unauthorized writes through the API, not just UI controls.
- **Privacy/security:** deny anonymous access to donor rows; donors cannot read other donors' contacts, exact coordinates or alerts. Coordinators receive only necessary synthetic data; public views show aggregate counts/facilities. Never put private coordinates in public map payloads. Use Supabase Auth, least-privilege grants and RLS; [Supabase warns that secret/service-role keys bypass RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), so keep them server-side. No credentials in repository, logs or screenshots; no real GPS permission prompt or contact collection. Restrict reset and validate all inputs.
- **Medical safety:** persistent “simulation — not an emergency service” notice. Generic restriction flags only; no automated clinical clearance or stored deferral diagnosis. Staff confirm eligibility, compatibility and collection; accepted volunteers are never displayed as available blood units. Do not recommend delaying established emergency care to recruit donors. WHO's screening and compatibility requirements above explain this boundary.
- **Usability/reproducibility:** keyboard-operable forms, text status alongside map/color, explicit loading/failure states, fixed seed and documented reset/setup. List and workflow remain usable if tiles fail. No optimistic success message after a failed database write.
- **Legal/operational boundary:** synthetic-only scope minimizes exposure but proves no regulatory compliance. Real deployment would require clinical governance, consent/retention and applicable privacy-law review, abuse controls and operational validation; none is established by this stage.

## Measurable prototype success criteria

All targets below are **proposed acceptance checks, not results**.

| Check | Pass criterion |
| --- | --- |
| Matching / boundaries | Fixtures just inside, exactly at and just outside each radius give expected inclusion; unavailable, opted-out, restricted, wrong-group and invalid-location donors receive zero alerts. Stable ordering across 10 identical resets. |
| Retry / expansion | Repeated wave execution and overlapping waves produce exactly one alert per request/donor. Empty first wave expands through 3/5/10 km; no candidates yields explicit unmet status. |
| Responses / concurrency | With target two, submit 10 simultaneous distinct acceptances plus duplicate submissions: at most one response per donor, accurate accepted count, paused expansion, zero automatic collection. Extra acceptances are visible and do not become units. |
| Cancellation / recovery | Race cancellation with dispatch: no alert commits after cancellation. Reject late actions. Screening failure reopens eligible remaining search without duplicate alerts; exhausted search stays unmet. |
| Collection / authorization | Requested two units cannot be fulfilled by acceptance alone; only coordinator collection records fulfill it. Donor/anonymous direct API attempts to change collection or read another donor's private data all fail. |
| Demo / performance | Complete the documented two-unit walkthrough and reset in under five minutes. For 500 synthetic donors, 95% of 20 wave operations complete within two seconds on the documented test setup; report observed timings and network conditions. |
| Safety / reproducibility | Zero real donor/patient/contact records or committed secrets; simulation and OSM attribution visible where applicable. Fresh setup follows documented steps successfully; tile failure preserves the list workflow. |

## Unresolved risks and next validation

Before later implementation, settle response-withdrawal/expiry behavior and who triggers wave progression. Validate the workflow and terminology with a coordinator; the problem statement, radius choices and benefit claims remain assumptions. Organizer lifecycle labels and reuse rules are still unconfirmed. Verify facility provenance and selected dependency licenses at import/install time. Clinical effectiveness, travel time, city-wide coverage and real notification delivery cannot be assessed by this simulation.

Stage 1 acceptance: linked evidence, explicit assumptions, feasible bounded MVP, requirements, reuse terms, risks and measurable future checks documented. No later stage is authorized by this document.
