package com.campussync.app.notifications

import android.app.Notification
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.campussync.app.data.AppDatabase
import com.campussync.app.data.MessageRecord
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.security.MessageDigest
import java.text.Normalizer

/**
 * Real Android NotificationListenerService for Campus Sync.
 * Captures ONLY standard WhatsApp (com.whatsapp) and WhatsApp Business (com.whatsapp.w4b)
 * messages belonging to explicitly user-selected groups.
 *
 * Writes directly to local Room SQLite database so capture continues when the WebView is closed.
 * Requests zero external storage or broad media permissions.
 */
class CampusNotificationListenerService : NotificationListenerService() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    companion object {
        const val PKG_WHATSAPP = "com.whatsapp"
        const val PKG_WHATSAPP_BUSINESS = "com.whatsapp.w4b"
        const val DEDUPE_WINDOW_MS = 24L * 60L * 60L * 1000L
        private val SUPPORTED_PACKAGES = setOf(PKG_WHATSAPP, PKG_WHATSAPP_BUSINESS)
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        sbn ?: return
        val pkg = sbn.packageName ?: return
        if (pkg !in SUPPORTED_PACKAGES) return

        val notification = sbn.notification ?: return
        // Ignore ongoing summaries and silent background notifications
        if ((notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return

        val extras = notification.extras ?: return
        val isGroup = extras.getBoolean(Notification.EXTRA_IS_GROUP_CONVERSATION, false)
        val rawTitle = extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE)?.toString()
            ?: extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()
            ?: return

        val groupName = rawTitle.replace(Regex("\\s*\\(\\d+\\s+messages?\\)\\s*$", RegexOption.IGNORE_CASE), "").trim()
        if (groupName.isBlank()) return

        val messages = extractMessagePayloads(extras, isGroup, groupName)
        if (messages.isEmpty()) return

        val notificationKey = sbn.key ?: "${pkg}_${sbn.id}"
        val db = AppDatabase.getInstance(applicationContext)

        serviceScope.launch {
            // Upsert group metadata as unselected by default (privacy-first)
            val group = db.groupDao().findByNameAndPackage(groupName, pkg)
                ?: return@launch // Ignore unknown groups until student selects them in Settings
            if (!group.isSelected) return@launch

            for (payload in messages) {
                if (payload.text.isBlank()) continue
                // Skip hidden/redacted Android placeholder messages
                if (payload.text.equals("Checking for new messages", ignoreCase = true) ||
                    payload.text.matches(Regex("^\\d+\\s+new\\s+messages?$", RegexOption.IGNORE_CASE))
                ) continue

                val dedupeKey = computeDedupeKey(groupName, payload.text, payload.timestamp, pkg)
                val existing = db.messageDao().findByDedupeKey(dedupeKey)
                val now = System.currentTimeMillis()

                if (existing != null) {
                    db.messageDao().incrementOccurrence(existing.id, now)
                } else {
                    val record = MessageRecord(
                        id = "wa_${sha256Hex("${notificationKey}|${dedupeKey}").take(12)}",
                        title = payload.text.take(68),
                        originalMessage = payload.text,
                        groupName = groupName,
                        senderName = payload.senderName.ifBlank { "Group member" },
                        receivedTimestamp = payload.timestamp,
                        category = "ANNOUNCEMENT",
                        priority = "MEDIUM",
                        isRead = false,
                        isFavourite = false,
                        sourceType = "WHATSAPP_NOTIFICATION",
                        sourcePackage = pkg,
                        sourceGroupId = group.id,
                        notificationId = notificationKey,
                        dedupeKey = dedupeKey,
                        occurrenceCount = 1,
                        classificationSource = "LOCAL",
                        categoryConfirmedByUser = false,
                        processingStatus = "PENDING",
                        createdTimestamp = now,
                        updatedTimestamp = now
                    )
                    db.messageDao().upsert(record)
                    db.groupDao().incrementMessageCount(group.id, payload.timestamp)
                }
            }
        }
    }

    private data class ParsedPayload(val senderName: String, val text: String, val timestamp: Long)

    @Suppress("UNCHECKED_CAST")
    private fun extractMessagePayloads(
        extras: Bundle,
        isGroup: Boolean,
        fallbackGroupName: String
    ): List<ParsedPayload> {
        val result = mutableListOf<ParsedPayload>()
        val parcelables = extras.getParcelableArray(Notification.EXTRA_MESSAGES)
        if (!parcelables.isNullOrEmpty()) {
            for (item in parcelables) {
                val bundle = item as? Bundle ?: continue
                val text = bundle.getCharSequence("text")?.toString()?.trim().orEmpty()
                val sender = bundle.getCharSequence("sender")?.toString()?.trim().orEmpty()
                val ts = bundle.getLong("time", System.currentTimeMillis())
                if (text.isNotBlank()) {
                    result.add(ParsedPayload(sender, text, ts))
                }
            }
            if (result.isNotEmpty()) return result
        }

        // Single-message fallback
        val singleText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim()
            ?: extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim()
            ?: return emptyList()

        if (isGroup && singleText.contains(":")) {
            val split = singleText.split(":", limit = 2)
            return listOf(ParsedPayload(split[0].trim(), split[1].trim(), System.currentTimeMillis()))
        }
        return listOf(ParsedPayload(fallbackGroupName, singleText, System.currentTimeMillis()))
    }

    private fun computeDedupeKey(groupName: String, rawText: String, timestampMs: Long, pkg: String): String {
        val normalizedText = Normalizer.normalize(rawText, Normalizer.Form.NFKC)
            .lowercase()
            .replace(Regex("^\\s*(forwarded|forwarded many times)\\s*[:\\-]?\\s*"), "")
            .replace(Regex("[\\u200B-\\u200D\\uFEFF]"), "")
            .replace(Regex("[^\\p{L}\\p{N}\\s:./-]"), " ")
            .replace(Regex("\\s+"), " ")
            .trim()
        val normalizedGroup = "${pkg.lowercase()}::${groupName.lowercase().trim()}"
        val bucket = timestampMs / DEDUPE_WINDOW_MS
        return "dd_${sha256Hex("$normalizedGroup|$normalizedText|$bucket").take(16)}"
    }

    private fun sha256Hex(input: String): String {
        val bytes = MessageDigest.getInstance("SHA-256").digest(input.toByteArray(Charsets.UTF_8))
        return bytes.joinToString("") { "%02x".format(it) }
    }
}
