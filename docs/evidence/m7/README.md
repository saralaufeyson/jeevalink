# M7 acceptance evidence

Actual output from `npm run test:acceptance -- --confirm-disposable` in the clean source snapshot, 2026-12-13; exit 0. See [test report](../../test-report.md) for environment, traceability and limitations.

- `results.txt`: selected actual assertion output (full log remains ignored locally).
- `acceptance-metrics.json`: ten full reset outcomes and all 20 wave measurements.
- `browser-metrics.json`: real-session automated walkthrough/reset measurements.
- `cron.json`: successful unattended job records and wave timestamps.
- `tested-files.sha256`: hashes from the source snapshot that was executed.
- `fulfilled-request.png`, `donor-inbox.png`: actual local authenticated browser screenshots, synthetic donors only. No credentials or private donor locations are shown.

The separate presentation fixture suite passed but is not represented as a real backend execution. Its captures remain in ignored test output. No hosted release or clinical verification is implied.
