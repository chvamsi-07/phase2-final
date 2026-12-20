package com.campussync.app.reminders

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.CalendarContract
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.work.*
import java.util.Calendar
import java.util.TimeZone
import java.util.concurrent.TimeUnit

/**
 * Inserts confirmed deadlines into the Android Calendar Provider and prevents duplicates
 * by reusing/checking the stored calendarEventId.
 */
object CalendarProviderHelper {
    fun insertOrUpdateEvent(
        context: Context,
        calendarId: Long,
        existingEventId: Long?,
        title: String,
        description: String,
        startMillis: Long,
        durationMinutes: Int = 60
    ): Long? {
        val values = ContentValues().apply {
            put(CalendarContract.Events.TITLE, title)
            put(CalendarContract.Events.DESCRIPTION, description)
            put(CalendarContract.Events.DTSTART, startMillis)
            put(CalendarContract.Events.DTEND, startMillis + durationMinutes * 60_000L)
            put(CalendarContract.Events.EVENT_TIMEZONE, TimeZone.getTimeZone("Asia/Kolkata").id)
            put(CalendarContract.Events.CALENDAR_ID, calendarId)
        }
        val resolver = context.contentResolver
        return if (existingEventId != null && existingEventId > 0L) {
            val uri = Uri.withAppendedPath(CalendarContract.Events.CONTENT_URI, existingEventId.toString())
            resolver.update(uri, values, null, null)
            existingEventId
        } else {
            resolver.insert(CalendarContract.Events.CONTENT_URI, values)?.lastPathSegment?.toLongOrNull()
        }
    }
}

/**
 * Duplicate-safe WorkManager worker delivering 24-hour and 1-hour deadline reminders.
 */
class ReminderWorker(appContext: Context, params: WorkerParameters) : CoroutineWorker(appContext, params) {
    override suspend fun doWork(): Result {
        val title = inputData.getString("title") ?: return Result.failure()
        val label = inputData.getString("label") ?: "Upcoming deadline"
        val notificationId = inputData.getString("workKey")?.hashCode() ?: title.hashCode()

        val notification = NotificationCompat.Builder(applicationContext, CHANNEL_REMINDERS)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(title)
            .setContentText(label)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .build()

        NotificationManagerCompat.from(applicationContext).notify(notificationId, notification)
        return Result.success()
    }

    companion object {
        const val CHANNEL_REMINDERS = "campus_sync_reminders"

        fun scheduleDeadlineReminders(context: Context, deadlineId: String, title: String, dueAtMillis: Long) {
            val wm = WorkManager.getInstance(context)
            val now = System.currentTimeMillis()
            listOf("24H" to 24L * 3600_000L, "1H" to 3600_000L).forEach { (type, offsetMs) ->
                val workKey = "campus_sync_rem_${deadlineId}_$type"
                val delay = dueAtMillis - offsetMs - now
                if (delay <= 0L) {
                    wm.cancelUniqueWork(workKey)
                    return@forEach
                }
                val req = OneTimeWorkRequestBuilder<ReminderWorker>()
                    .setInitialDelay(delay, TimeUnit.MILLISECONDS)
                    .setInputData(
                        workDataOf(
                            "title" to title,
                            "label" to if (type == "24H") "Due in 24 hours" else "Due in 1 hour",
                            "workKey" to workKey
                        )
                    )
                    .build()
                wm.enqueueUniqueWork(workKey, ExistingWorkPolicy.REPLACE, req)
            }
        }

        fun cancelDeadlineReminders(context: Context, deadlineId: String) {
            val wm = WorkManager.getInstance(context)
            wm.cancelUniqueWork("campus_sync_rem_${deadlineId}_24H")
            wm.cancelUniqueWork("campus_sync_rem_${deadlineId}_1H")
        }
    }
}

/**
 * Daily 8:00 AM IST digest worker summarizing today's deadlines, exams, and events.
 */
class DailyDigestWorker(appContext: Context, params: WorkerParameters) : CoroutineWorker(appContext, params) {
    override suspend fun doWork(): Result {
        val summary = inputData.getString("summary") ?: "Open Campus Sync to review today's academic schedule."
        val notification = NotificationCompat.Builder(applicationContext, ReminderWorker.CHANNEL_REMINDERS)
            .setSmallIcon(android.R.drawable.ic_menu_today)
            .setContentTitle("Campus Sync · 8:00 AM Digest")
            .setContentText(summary)
            .setAutoCancel(true)
            .build()
        NotificationManagerCompat.from(applicationContext).notify(8008, notification)
        return Result.success()
    }

    companion object {
        const val UNIQUE_DAILY_DIGEST = "campus_sync_daily_digest_8am"

        fun scheduleDaily8AM(context: Context) {
            val now = Calendar.getInstance(TimeZone.getTimeZone("Asia/Kolkata"))
            val next = (now.clone() as Calendar).apply {
                set(Calendar.HOUR_OF_DAY, 8)
                set(Calendar.MINUTE, 0)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
                if (!after(now)) add(Calendar.DAY_OF_MONTH, 1)
            }
            val delayMs = (next.timeInMillis - now.timeInMillis).coerceAtLeast(1_000L)
            val req = PeriodicWorkRequestBuilder<DailyDigestWorker>(24, TimeUnit.HOURS)
                .setInitialDelay(delayMs, TimeUnit.MILLISECONDS)
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                UNIQUE_DAILY_DIGEST,
                ExistingPeriodicWorkPolicy.KEEP,
                req
            )
        }
    }
}

/**
 * Minimal home-screen AppWidgetProvider displaying the next upcoming exam countdown.
 */
class ExamCountdownWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, appWidgetIds: IntArray) {
        val prefs = context.getSharedPreferences("campus_sync_widget", Context.MODE_PRIVATE)
        val title = prefs.getString("next_exam_title", "No upcoming exams") ?: "No upcoming exams"
        val countdown = prefs.getString("next_exam_countdown", "Open app to sync") ?: "Open app to sync"

        for (id in appWidgetIds) {
            val views = RemoteViews(context.packageName, android.R.layout.simple_list_item_2)
            views.setTextViewText(android.R.id.text1, title)
            views.setTextViewText(android.R.id.text2, countdown)
            val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
            if (launch != null) {
                val pi = PendingIntent.getActivity(
                    context,
                    0,
                    launch,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                views.setOnClickPendingIntent(android.R.id.text1, pi)
            }
            manager.updateAppWidget(id, views)
        }
    }
}
