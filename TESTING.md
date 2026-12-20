# Testing & Verification (`TESTING.md`)

## Automated Test Suites

Run all unit and live HTTP integration tests with:

```bash
npm test
```

Run with experimental coverage output:

```bash
npm run test:coverage
```

### Suite Breakdown

- `server/sqliteDb.test.ts` — SQLite initialization, 36 seeded messages, manual CRUD, sample clear/reload preserving manual records, atomic backup export/import, and validation guards.
- `server/phase2.test.ts` — End-to-end tests against live ephemeral Express servers with `:memory:` SQLite:
  - Schema v3 initialization preserving 36 seeded records.
  - **R1**: Selected group capture, unselected group ignored (`202`), unsupported package rejected (`400`), **10 duplicate forwarded messages collapsed to 1 record (`occurrenceCount === 10`)**.
  - **R1/R2**: User-confirmed category lock surviving both automated local reclassification and direct `saveMessage` overwrite attempts.
  - **R2**: Gemini structured output validator rejecting bad dates/times and preserving `null` when time is omitted; local classifier never invents time.
  - **R3**: Calendar confirmation preventing duplicate events (`duplicatePrevented: true`), scheduling 24h & 1h reminders, marking past/completed deadlines, cancelling reminders on deletion, and daily digest endpoint.
  - **R4**: `scrypt$` password hashing, no `passwordHash` leakage, first-run admin claim (second attempt `403`), `401` on missing/tampered tokens, `403` on student calling admin endpoints, non-sensitive `audit_logs` verification (no private message bodies or passwords), and `429` + `Retry-After` rate limiting.
  - **R5**: Presence of all Phase-2 translation sections across `en.json`, `te.json`, and `hi.json`.
- `src/utils/academicLogic.test.ts` — Date/calendar/priority helpers and academic calculations.
- `src/utils/r5.test.ts` — 100% key and `{{placeholder}}` parity across `en.json`/`te.json`/`hi.json`, multilingual language detection, speech chunking, and settings persistence.

## Classifier Evaluation & Latency Benchmark

```bash
npm run eval:classifier
npm run benchmark:classifier
```

Outputs are written to `data/eval/latest_report.json` (classification) and printed as JSON (latency benchmark).

## Manual Physical-Device Checklist (Not Executed in Container)

- Install Capacitor Android build on a real device with WhatsApp and WhatsApp Business.
- Grant Notification Access in Android Settings and verify live message capture from a selected group only.
- Confirm Android Calendar Provider event creation, WorkManager 24h/1h notifications, and 8:00 AM daily digest.
- Test Telugu (`te-IN`) and Hindi (`hi-IN`) TTS packs and run Android Accessibility Scanner.
