# Campus Sync — Phase-2 Student Academic Dashboard

Campus Sync centralizes college announcements, assignments, deadlines, exams, circulars, and holidays in English (`en`), Telugu (`te`), and Hindi (`hi`) with local SQLite persistence, hybrid classification, calendar confirmation, reminder scheduling, and role-based access control.

## Quick Start

```bash
npm run setup
npm run dev
```

For production builds:

```bash
npm run build
npm start
```

## Implemented Requirements

- **R1 — Notification Capture & Organized Inbox**: Selected WhatsApp / WhatsApp Business group filtering, ambiguous group warnings, SHA-256 / normalized deduplication (`×N` occurrence count), source badges, one-tap user-confirmed category lock (never overwritten by automated reclassification), and Android Kotlin `NotificationListenerService` reference in `android-reference/`.
- **R2 — Hybrid Classification & Deadline Extraction**: Deterministic multilingual local classifier (`< 1 ms` avg) plus stateless server-side Gemini enrichment (`@google/genai` `ai.interactions.create`, `gemini-helium`, `store: false`, structured JSON schema). Never invents missing times.
- **R3 — Calendar Confirmation & Reminders**: Confirmation modal before inserting calendar events, duplicate prevention via `calendarEventId`, `reminders` table scheduling 24h & 1h alerts (skips past/completed, cancels on disable/delete), daily digest endpoint (`/api/digest/today`), and Android Calendar Provider / WorkManager / Widget Kotlin reference.
- **R4 — Auth, RBAC & Privacy Protection**: `scrypt` password hashing, HMAC-SHA256 bearer tokens held strictly in JS memory, first-run admin claim / optional `ADMIN_PASSCODE`, Student vs. Admin RBAC (`401`/`403`), sliding-window rate limiting (`429` + `Retry-After`), parameterized SQLite queries, and non-sensitive `audit_logs` (never stores message bodies or passwords).
- **R5 — Multilingual & Accessibility**: Full English, Telugu (`తెలుగు`), and Hindi (`हिन्दी`) UI with 100% key and placeholder parity, language-aware Text-to-Speech (`SpeakerButton`), onboarding flow, and mobile-ready responsive layout (`360px+`).
- **NFR — Tests, Benchmarks & Docs**: Automated `node:test` unit + HTTP integration suite, classifier evaluation (200 msgs) & deadline extraction benchmark (50 msgs), one-command `npm run setup`, and complete technical documentation.

## Documentation Index

- [Setup Guide](SETUP.md)
- [Database Schema & Migrations](DATABASE.md)
- [Android Native Integration](ANDROID_INTEGRATION.md)
- [Gemini API Integration](GEMINI_INTEGRATION.md)
- [Security & Privacy Architecture](SECURITY.md)
- [Testing & Verification](TESTING.md)
- [Performance & Classifier Evaluation](PERFORMANCE.md)
