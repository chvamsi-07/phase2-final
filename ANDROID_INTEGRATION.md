# Android Native Integration (`ANDROID_INTEGRATION.md`)

> **Environment Note**: This workspace contains the Node/React/SQLite web application and complete Kotlin reference implementations under `android-reference/`. An Android Gradle project and physical device are **not** present in this container, so native Gradle builds and live WhatsApp OS capture cannot be executed here.

## Files in `android-reference/`

| File | Responsibility |
| --- | --- |
| `CampusNotificationListenerService.kt` | Listens to `com.whatsapp` and `com.whatsapp.w4b` only, extracts `NotificationCompat.EXTRA_MESSAGES`, skips hidden/summary notifications, enforces user-selected group allowlist, computes SHA-256 deduplication key, writes directly to Room DB. |
| `AppDatabase.kt` | Room v3 entities, indexes, DAOs, and explicit non-destructive `MIGRATION_2_3`. |
| `CampusSyncDbPlugin.kt` | Capacitor bridge exposing `getNotificationAccessStatus()` and `openNotificationListenerSettings()`. |
| `CampusSyncTTSPlugin.kt` | Native Android `TextToSpeech` plugin checking `en-IN`, `te-IN`, and `hi-IN` voice availability with no silent English fallback. |
| `CalendarAndReminders.kt` | `CalendarProviderHelper` (dedupe-safe event inserts), `ReminderWorker` (24h & 1h WorkManager unique work keys), `DailyDigestWorker` (8:00 AM IST), and `ExamCountdownWidgetProvider`. |
| `AndroidManifest.snippet.xml` | Least-privilege manifest entries (`BIND_NOTIFICATION_LISTENER_SERVICE`, calendar read/write, post notifications; **zero** external storage permissions). |

## Web Preview Behavior

`src/utils/nativeBridge.ts` honestly detects the runtime environment. In browser previews it reports `platform: 'web'`, `available: false`, and does not fake granted notification listener permissions or simulated OS notifications.

## Integrating into a Capacitor Android Project

1. Copy the Kotlin files from `android-reference/` into `android/app/src/main/java/<your-package>/`.
2. Merge `AndroidManifest.snippet.xml` into `android/app/src/main/AndroidManifest.xml`.
3. Register `CampusSyncDbPlugin` and `CampusSyncTTSPlugin` in `MainActivity`.
4. Build and install on a physical Android device to test real WhatsApp / WhatsApp Business group capture, native Telugu/Hindi TTS packs, Calendar Provider writes, WorkManager reminders, and TalkBack / Accessibility Scanner audits.
