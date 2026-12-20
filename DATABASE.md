# Database Schema & Migrations (`DATABASE.md`)

Campus Sync uses a local **SQLite** database via Node v22 `node:sqlite` (`data/campus-sync.db`). All queries use parameterized prepared statements.

## Current Schema Version: `3`

Schema upgrades run idempotently on server startup via `ensureColumn(...)` and `CREATE TABLE IF NOT EXISTS ...`. Upgrading from Schema v2 to v3 preserves all existing records (including the 36 seeded English/Telugu/Hindi academic sample messages, manual entries, deadlines, exams, events, user profile, and settings).

## Core Tables

| Table | Purpose |
| --- | --- |
| `messages` | Academic inbox items with Phase-2 fields: `sourcePackage`, `sourceGroupId`, `notificationId`, `dedupeKey`, `occurrenceCount`, `classificationSource`, `classificationConfidence`, `categoryConfirmedByUser`, `processingStatus`, `extractedDate`, `extractedTime`, `extractedTitle`, `extractedSubject`, `summary`, `language`, `ownerUserId`. |
| `deadlines` | Deadlines linked to messages and calendar events (`calendarEventId`, `confirmedByUser`, `reminder24hStatus`, `reminder1hStatus`, `ownerUserId`). |
| `exams` | Scheduled exams with subject, venue, timings, and completion status. |
| `events` | Calendar events synced from deadlines/exams/holidays. |
| `users` | Single-user student profile display settings. |
| `settings` | Global preferences (`preferredLanguage`, `preferredSpeechLanguage`, `darkModeEnabled`, `notificationsEnabled`, `onboardingCompleted`, `dailyDigestEnabled`, `voiceOutputEnabled`). |
| `whatsapp_groups` | Allowlisted WhatsApp (`com.whatsapp`) and WhatsApp Business (`com.whatsapp.w4b`) groups with `isSelected`, `isAmbiguous`, `messageCount`, and `lastSeenAt`. |
| `classification_results` | Historical local/Gemini classification runs per message. |
| `reminders` | Duplicate-safe 24h and 1h reminders keyed by unique key (`deadlineId + reminderType`), statuses: `SCHEDULED`, `SKIPPED_PAST`, `COMPLETED`, `CANCELLED`. |
| `auth_users` | RBAC accounts with `scrypt$<salt>$<hash>` password hashes and role (`student` or `admin`). Never exposes `passwordHash` over API. |
| `audit_logs` | Non-sensitive security & operational log (`userId`, `role`, `action`, `recordId`, `result`, `metadataJson`, `timestamp`). Sensitive keys (message bodies, passwords, tokens) are explicitly stripped before insertion. |

## Android Room Counterpart

See `android-reference/AppDatabase.kt` for the matching Room v3 schema, indexes, DAOs, and explicit non-destructive `MIGRATION_2_3`.

## Backup & Restore

- Export: `GET /api/backup`
- Import: `POST /api/backup` (validated by `validateBackup` and applied atomically inside a transaction)
