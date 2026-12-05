# BloodRoute — Stage 1: Understand

Status: proposed baseline, not yet validated with users or external research.

## Problem
Emergency blood requests may require staff or families to contact multiple potential donors manually without knowing their availability. BloodRoute demonstrates a coordinated, location-aware dispatch workflow.

## Users
- Hospital/blood bank coordinator (simulated): creates requests, monitors responses, confirms screening and collection.
- Volunteer donor (synthetic): sets availability and accepts or declines alerts.

## MVP
1. Select a demo facility and create a request with blood group, units and urgency.
2. Find available, opted-in synthetic donors of the requested group, excluding known preliminary restrictions.
3. Rank by distance from the facility and send simulated alerts in waves (proposed 3, 5, 10 km; configurable demo interval).
4. Display donor responses and expansion on a map. Deduplicate alerts and stop expansion when the configured response target is met or the maximum radius is exhausted.
5. Keep acceptance separate from screening and confirmed collection. Resume matching if needed; only authorized staff can mark actual units collected.
6. Show an audit timeline and allow a repeatable demo reset.

## Non-goals
Real emergency dispatch, real donor data, live inventory, SMS/WhatsApp, medical eligibility decisions, patient records, nationwide deployment, native mobile apps, payments and ML training.

## Acceptance scenarios
- Nearby available matching donor receives one simulated alert; nonmatching or unavailable donor receives none.
- No response triggers radius expansion; previous donors are not alerted again for the same request.
- Sufficient responses pause expansion, but do not mark blood as collected.
- Failed screening can reopen matching; exhausted radius shows an explicit unmet status.
- Cancelled request sends no further alerts; concurrent responses do not corrupt request state.
- No real contact information, secrets or patient data in public repository or demo.

## Proposed demo
A simulated request for two units of O-negative red cells at a Bengaluru facility. No response in the first wave; expansion reaches more synthetic donors. Two volunteers accept; staff separately record screening and collection. This is a software simulation, not a medical service.

## Open decisions
Confirm official eight lifecycle stage labels and open-source reuse rules from workshop/organizer material. Verify public geographic data source terms. Validate the problem with public sources; do not claim measured clinical impact.
