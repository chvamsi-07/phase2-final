package com.campussync.app.data

import android.content.Context
import androidx.room.*
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase

/**
 * Room SQLite schema v3 matching Campus Sync server/sqliteDb.ts exactly.
 * Uses explicit non-destructive migrations — never fallbackToDestructiveMigration().
 */
@Entity(
    tableName = "messages",
    indices = [
        Index(value = ["category"]),
        Index(value = ["source_type"]),
        Index(value = ["received_timestamp"]),
        Index(value = ["dedupe_key"])
    ]
)
data class MessageRecord(
    @PrimaryKey val id: String,
    val title: String,
    @ColumnInfo(name = "original_message") val originalMessage: String,
    @ColumnInfo(name = "group_name") val groupName: String,
    @ColumnInfo(name = "sender_name") val senderName: String,
    @ColumnInfo(name = "received_timestamp") val receivedTimestamp: Long,
    val category: String,
    val priority: String,
    @ColumnInfo(name = "is_read") val isRead: Boolean,
    @ColumnInfo(name = "is_favourite") val isFavourite: Boolean,
    @ColumnInfo(name = "source_type") val sourceType: String,
    val notes: String = "",
    @ColumnInfo(name = "associated_deadline_id") val associatedDeadlineId: String? = null,
    @ColumnInfo(name = "source_package") val sourcePackage: String = "",
    @ColumnInfo(name = "source_group_id") val sourceGroupId: String? = null,
    @ColumnInfo(name = "notification_id") val notificationId: String? = null,
    @ColumnInfo(name = "dedupe_key") val dedupeKey: String? = null,
    @ColumnInfo(name = "occurrence_count") val occurrenceCount: Int = 1,
    @ColumnInfo(name = "classification_source") val classificationSource: String = "LOCAL",
    @ColumnInfo(name = "classification_confidence") val classificationConfidence: Double? = null,
    @ColumnInfo(name = "category_confirmed_by_user") val categoryConfirmedByUser: Boolean = false,
    @ColumnInfo(name = "processing_status") val processingStatus: String = "PROCESSED",
    @ColumnInfo(name = "extracted_date") val extractedDate: String? = null,
    @ColumnInfo(name = "extracted_time") val extractedTime: String? = null,
    @ColumnInfo(name = "created_timestamp") val createdTimestamp: Long,
    @ColumnInfo(name = "updated_timestamp") val updatedTimestamp: Long
)

@Entity(tableName = "whatsapp_groups", indices = [Index(value = ["is_selected"])])
data class WhatsAppGroupRecord(
    @PrimaryKey val id: String,
    @ColumnInfo(name = "group_name") val groupName: String,
    @ColumnInfo(name = "package_name") val packageName: String = "com.whatsapp",
    @ColumnInfo(name = "is_selected") val isSelected: Boolean = false,
    @ColumnInfo(name = "is_ambiguous") val isAmbiguous: Boolean = false,
    @ColumnInfo(name = "message_count") val messageCount: Int = 0,
    @ColumnInfo(name = "last_seen_at") val lastSeenAt: Long,
    @ColumnInfo(name = "created_at") val createdAt: Long
)

@Entity(tableName = "reminders", indices = [Index(value = ["unique_work_key"], unique = true)])
data class ReminderRecord(
    @PrimaryKey val id: String,
    @ColumnInfo(name = "deadline_id") val deadlineId: String,
    @ColumnInfo(name = "reminder_type") val reminderType: String,
    @ColumnInfo(name = "scheduled_for") val scheduledFor: Long,
    @ColumnInfo(name = "unique_work_key") val uniqueWorkKey: String,
    val status: String,
    @ColumnInfo(name = "updated_at") val updatedAt: Long
)

@Dao
interface MessageDao {
    @Query("SELECT * FROM messages ORDER BY received_timestamp DESC")
    suspend fun getAll(): List<MessageRecord>

    @Query("SELECT * FROM messages WHERE dedupe_key = :dedupeKey LIMIT 1")
    suspend fun findByDedupeKey(dedupeKey: String): MessageRecord?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(record: MessageRecord)

    @Query("UPDATE messages SET occurrence_count = occurrence_count + 1, updated_timestamp = :now WHERE id = :id")
    suspend fun incrementOccurrence(id: String, now: Long)

    @Query("UPDATE messages SET category = :category, category_confirmed_by_user = 1, classification_source = 'USER_CONFIRMED', updated_timestamp = :now WHERE id = :id")
    suspend fun confirmCategory(id: String, category: String, now: Long)
}

@Dao
interface GroupDao {
    @Query("SELECT * FROM whatsapp_groups ORDER BY is_selected DESC, last_seen_at DESC")
    suspend fun getAll(): List<WhatsAppGroupRecord>

    @Query("SELECT * FROM whatsapp_groups WHERE group_name = :name AND package_name = :pkg LIMIT 1")
    suspend fun findByNameAndPackage(name: String, pkg: String): WhatsAppGroupRecord?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(record: WhatsAppGroupRecord)

    @Query("UPDATE whatsapp_groups SET message_count = message_count + 1, last_seen_at = :seenAt WHERE id = :id")
    suspend fun incrementMessageCount(id: String, seenAt: Long)
}

@Dao
interface ReminderDao {
    @Query("SELECT * FROM reminders ORDER BY scheduled_for ASC")
    suspend fun getAll(): List<ReminderRecord>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(items: List<ReminderRecord>)

    @Query("UPDATE reminders SET status = 'CANCELLED', updated_at = :now WHERE deadline_id = :deadlineId")
    suspend fun cancelForDeadline(deadlineId: String, now: Long)
}

@Database(
    entities = [MessageRecord::class, WhatsAppGroupRecord::class, ReminderRecord::class],
    version = 3,
    exportSchema = true
)
abstract class AppDatabase : RoomDatabase() {
    abstract fun messageDao(): MessageDao
    abstract fun groupDao(): GroupDao
    abstract fun reminderDao(): ReminderDao

    companion object {
        @Volatile private var INSTANCE: AppDatabase? = null

        val MIGRATION_2_3 = object : Migration(2, 3) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE messages ADD COLUMN source_package TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE messages ADD COLUMN source_group_id TEXT")
                db.execSQL("ALTER TABLE messages ADD COLUMN notification_id TEXT")
                db.execSQL("ALTER TABLE messages ADD COLUMN dedupe_key TEXT")
                db.execSQL("ALTER TABLE messages ADD COLUMN occurrence_count INTEGER NOT NULL DEFAULT 1")
                db.execSQL("ALTER TABLE messages ADD COLUMN classification_source TEXT NOT NULL DEFAULT 'LOCAL'")
                db.execSQL("ALTER TABLE messages ADD COLUMN classification_confidence REAL")
                db.execSQL("ALTER TABLE messages ADD COLUMN category_confirmed_by_user INTEGER NOT NULL DEFAULT 0")
                db.execSQL("ALTER TABLE messages ADD COLUMN processing_status TEXT NOT NULL DEFAULT 'PROCESSED'")
                db.execSQL("ALTER TABLE messages ADD COLUMN extracted_date TEXT")
                db.execSQL("ALTER TABLE messages ADD COLUMN extracted_time TEXT")
                db.execSQL("CREATE INDEX IF NOT EXISTS index_messages_dedupe_key ON messages(dedupe_key)")
                db.execSQL(
                    """CREATE TABLE IF NOT EXISTS whatsapp_groups (
                        id TEXT PRIMARY KEY NOT NULL,
                        group_name TEXT NOT NULL,
                        package_name TEXT NOT NULL DEFAULT 'com.whatsapp',
                        is_selected INTEGER NOT NULL DEFAULT 0,
                        is_ambiguous INTEGER NOT NULL DEFAULT 0,
                        message_count INTEGER NOT NULL DEFAULT 0,
                        last_seen_at INTEGER NOT NULL,
                        created_at INTEGER NOT NULL
                    )"""
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS index_whatsapp_groups_is_selected ON whatsapp_groups(is_selected)")
                db.execSQL(
                    """CREATE TABLE IF NOT EXISTS reminders (
                        id TEXT PRIMARY KEY NOT NULL,
                        deadline_id TEXT NOT NULL,
                        reminder_type TEXT NOT NULL,
                        scheduled_for INTEGER NOT NULL,
                        unique_work_key TEXT NOT NULL,
                        status TEXT NOT NULL,
                        updated_at INTEGER NOT NULL
                    )"""
                )
                db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS index_reminders_unique_work_key ON reminders(unique_work_key)")
            }
        }

        fun getInstance(context: Context): AppDatabase =
            INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    AppDatabase::class.java,
                    "campus_sync.db"
                )
                    .addMigrations(MIGRATION_2_3)
                    .build()
                    .also { INSTANCE = it }
            }
    }
}
