import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { buildSampleDataset } from '../src/data/sampleDataset';
import {
  AcademicEventEntity,
  AppLanguage,
  AppSettingsEntity,
  AuditLogEntity,
  AuthRole,
  AuthStatusResponse,
  AuthUserPublic,
  CampusSyncBackup,
  ClassificationResultEntity,
  ClassificationSource,
  DeadlineEntity,
  EventType,
  ExamEntity,
  ExamType,
  MessageCategory,
  MessageEntity,
  PriorityLevel,
  ProcessingStatus,
  ReminderEntity,
  ReminderStatus,
  ReminderType,
  SourceType,
  StructuredClassificationOutput,
  UserEntity,
  WhatsAppGroupEntity,
} from '../src/types/entities';
import {
  computeDedupeKey,
  isAmbiguousGroupName,
  isSupportedWhatsAppPackage,
  normalizeGroupIdentity,
  stableHashHex,
} from '../src/utils/dedupe';
import { classifyMessageLocal } from '../src/utils/localClassifier';
import { buildCalendarEventIdForDeadline, buildDeadlineReminders } from '../src/utils/reminderLogic';

export const SCHEMA_VERSION = 3;

export const DEFAULT_USER: UserEntity = {
  id: 'default_student',
  studentName: 'Vamsi Krishna',
  role: 'B.Tech CSE · 3rd Year',
  preferredLanguage: AppLanguage.EN,
  createdTimestamp: Date.now(),
};

export const DEFAULT_SETTINGS: AppSettingsEntity = {
  id: 'default_settings',
  preferredLanguage: AppLanguage.EN,
  preferredSpeechLanguage: 'AUTO',
  darkModeEnabled: false,
  notificationsEnabled: true,
  onboardingCompleted: true,
  dailyDigestEnabled: false,
  voiceOutputEnabled: true,
};

export interface CampusSyncBootstrap {
  messages: MessageEntity[];
  deadlines: DeadlineEntity[];
  exams: ExamEntity[];
  events: AcademicEventEntity[];
  groups: WhatsAppGroupEntity[];
  reminders: ReminderEntity[];
  user: UserEntity;
  settings: AppSettingsEntity;
  storage: {
    engine: 'sqlite';
    schemaVersion: number;
    dbFile: string;
  };
}

export interface IngestNotificationResult {
  ignored: boolean;
  reason?: 'UNSUPPORTED_PACKAGE' | 'GROUP_NOT_SELECTED';
  duplicate: boolean;
  message: MessageEntity | null;
  group: WhatsAppGroupEntity;
  classification?: StructuredClassificationOutput;
  latencyMs?: number;
}

function resolveSafeDbPath(customPath?: string): { absolutePath: string; displayPath: string } {
  if (customPath === ':memory:') {
    return { absolutePath: ':memory:', displayPath: ':memory:' };
  }
  const baseDir = path.resolve(process.cwd(), 'data');
  const fileName = customPath ? path.basename(customPath) : 'campus-sync.db';
  try {
    fs.mkdirSync(baseDir, { recursive: true });
    const target = path.resolve(baseDir, fileName);
    if (!target.startsWith(baseDir + path.sep)) {
      throw new Error('SQLite database path must remain inside the data directory.');
    }
    fs.accessSync(baseDir, fs.constants.W_OK);
    return { absolutePath: target, displayPath: `data/${fileName}` };
  } catch {
    try {
      const tmpDir = path.resolve(os.tmpdir(), 'campus-sync-data');
      fs.mkdirSync(tmpDir, { recursive: true });
      const target = path.resolve(tmpDir, fileName);
      if (!target.startsWith(tmpDir + path.sep)) {
        throw new Error('Invalid fallback path.');
      }
      return { absolutePath: target, displayPath: `tmp/${fileName}` };
    } catch {
      return { absolutePath: ':memory:', displayPath: ':memory:' };
    }
  }
}

export class CampusSyncSqliteDb {
  private readonly db: DatabaseSync;
  public readonly dbPath: string;
  public readonly displayPath: string;

  constructor(customPath?: string) {
    const resolved = resolveSafeDbPath(customPath);
    this.dbPath = resolved.absolutePath;
    this.displayPath = resolved.displayPath;
    this.db = new DatabaseSync(this.dbPath);
    if (this.dbPath !== ':memory:') {
      try {
        this.db.exec('PRAGMA journal_mode = WAL;');
      } catch {
        // Fallback to default journal mode if WAL is unavailable on filesystem
      }
    }
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initializeSchema();
    this.seedIfEmpty();
  }

  private runInTransaction(fn: () => void): void {
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      fn();
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  private initializeSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_meta (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        version INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        original_message TEXT NOT NULL,
        group_name TEXT NOT NULL,
        sender_name TEXT NOT NULL,
        received_timestamp INTEGER NOT NULL,
        category TEXT NOT NULL,
        priority TEXT NOT NULL,
        is_read INTEGER NOT NULL DEFAULT 0,
        is_favourite INTEGER NOT NULL DEFAULT 0,
        source_type TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        associated_deadline_id TEXT,
        created_timestamp INTEGER NOT NULL,
        updated_timestamp INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_messages_category ON messages(category);
      CREATE INDEX IF NOT EXISTS idx_messages_source ON messages(source_type);
      CREATE INDEX IF NOT EXISTS idx_messages_received ON messages(received_timestamp DESC);

      CREATE TABLE IF NOT EXISTS deadlines (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        subject TEXT NOT NULL,
        group_name TEXT NOT NULL,
        due_date TEXT NOT NULL,
        due_time TEXT NOT NULL,
        priority TEXT NOT NULL,
        is_completed INTEGER NOT NULL DEFAULT 0,
        associated_message_id TEXT,
        source_type TEXT NOT NULL,
        created_timestamp INTEGER NOT NULL,
        updated_timestamp INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_deadlines_due ON deadlines(due_date);
      CREATE INDEX IF NOT EXISTS idx_deadlines_source ON deadlines(source_type);

      CREATE TABLE IF NOT EXISTS exams (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        subject TEXT NOT NULL,
        exam_date TEXT NOT NULL,
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        exam_type TEXT NOT NULL,
        venue TEXT NOT NULL,
        instructions TEXT NOT NULL,
        group_name TEXT NOT NULL,
        is_completed INTEGER NOT NULL DEFAULT 0,
        source_type TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_exams_date ON exams(exam_date);

      CREATE TABLE IF NOT EXISTS events (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        event_type TEXT NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        source_message_id TEXT,
        is_completed INTEGER NOT NULL DEFAULT 0,
        source_type TEXT NOT NULL,
        created_timestamp INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_events_start ON events(start_date);

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        student_name TEXT NOT NULL,
        role TEXT NOT NULL,
        preferred_language TEXT NOT NULL,
        created_timestamp INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS settings (
        id TEXT PRIMARY KEY,
        preferred_language TEXT NOT NULL,
        preferred_speech_language TEXT NOT NULL DEFAULT 'AUTO',
        dark_mode_enabled INTEGER NOT NULL DEFAULT 0,
        notifications_enabled INTEGER NOT NULL DEFAULT 1,
        onboarding_completed INTEGER NOT NULL DEFAULT 1,
        daily_digest_enabled INTEGER NOT NULL DEFAULT 0,
        voice_output_enabled INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS whatsapp_groups (
        id TEXT PRIMARY KEY,
        group_name TEXT NOT NULL,
        package_name TEXT NOT NULL DEFAULT 'com.whatsapp',
        is_selected INTEGER NOT NULL DEFAULT 0,
        is_ambiguous INTEGER NOT NULL DEFAULT 0,
        message_count INTEGER NOT NULL DEFAULT 0,
        last_seen_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_groups_selected ON whatsapp_groups(is_selected);

      CREATE TABLE IF NOT EXISTS classification_results (
        id TEXT PRIMARY KEY,
        message_id TEXT NOT NULL,
        engine TEXT NOT NULL,
        category TEXT NOT NULL,
        confidence REAL NOT NULL,
        requires_confirmation INTEGER NOT NULL DEFAULT 1,
        title TEXT NOT NULL,
        summary TEXT NOT NULL,
        deadline_date TEXT,
        deadline_time TEXT,
        timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
        language TEXT NOT NULL DEFAULT 'en',
        latency_ms INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_class_res_msg ON classification_results(message_id);

      CREATE TABLE IF NOT EXISTS reminders (
        id TEXT PRIMARY KEY,
        deadline_id TEXT NOT NULL,
        reminder_type TEXT NOT NULL,
        scheduled_for INTEGER NOT NULL,
        unique_work_key TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_reminders_deadline ON reminders(deadline_id);

      CREATE TABLE IF NOT EXISTS auth_users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        role TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        preferred_language TEXT NOT NULL DEFAULT 'en',
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        role TEXT NOT NULL,
        action TEXT NOT NULL,
        record_id TEXT,
        result TEXT NOT NULL,
        metadata_json TEXT NOT NULL DEFAULT '{}',
        timestamp INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_audit_time ON audit_logs(timestamp DESC);
    `);

    // Idempotent column migrations for existing v1/v2 SQLite files
    this.ensureColumn('settings', 'preferred_speech_language', "TEXT NOT NULL DEFAULT 'AUTO'");

    this.ensureColumn('messages', 'source_package', "TEXT DEFAULT ''");
    this.ensureColumn('messages', 'source_group_id', 'TEXT');
    this.ensureColumn('messages', 'notification_id', 'TEXT');
    this.ensureColumn('messages', 'dedupe_key', 'TEXT');
    this.ensureColumn('messages', 'occurrence_count', 'INTEGER NOT NULL DEFAULT 1');
    this.ensureColumn('messages', 'classification_source', "TEXT NOT NULL DEFAULT 'LOCAL'");
    this.ensureColumn('messages', 'classification_confidence', 'REAL');
    this.ensureColumn('messages', 'category_confirmed_by_user', 'INTEGER NOT NULL DEFAULT 0');
    this.ensureColumn('messages', 'processing_status', "TEXT NOT NULL DEFAULT 'PROCESSED'");
    this.ensureColumn('messages', 'extracted_date', 'TEXT');
    this.ensureColumn('messages', 'extracted_time', 'TEXT');
    this.ensureColumn('messages', 'extracted_title', 'TEXT');
    this.ensureColumn('messages', 'extracted_subject', 'TEXT');
    this.ensureColumn('messages', 'summary', "TEXT DEFAULT ''");
    this.ensureColumn('messages', 'language', "TEXT DEFAULT 'en'");
    this.ensureColumn('messages', 'owner_user_id', 'TEXT');

    this.db.exec('CREATE INDEX IF NOT EXISTS idx_messages_dedupe ON messages(dedupe_key);');

    this.ensureColumn('deadlines', 'calendar_event_id', 'TEXT');
    this.ensureColumn('deadlines', 'confirmed_by_user', 'INTEGER NOT NULL DEFAULT 0');
    this.ensureColumn('deadlines', 'reminder_24h_status', 'TEXT');
    this.ensureColumn('deadlines', 'reminder_1h_status', 'TEXT');
    this.ensureColumn('deadlines', 'owner_user_id', 'TEXT');

    const upsertMeta = this.db.prepare(`
      INSERT INTO schema_meta (id, version, updated_at)
      VALUES (1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET version = excluded.version, updated_at = excluded.updated_at
    `);
    upsertMeta.run(SCHEMA_VERSION, Date.now());
  }

  private ensureColumn(table: string, column: string, definition: string): void {
    const allowedTables = new Set(['settings', 'messages', 'deadlines']);
    if (!allowedTables.has(table)) return;
    const cols = this.db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === column)) {
      this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
    }
  }

  private seedIfEmpty(): void {
    const userCount = this.db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number };
    const settingsCount = this.db.prepare('SELECT COUNT(*) AS count FROM settings').get() as { count: number };

    if (userCount.count === 0 && settingsCount.count === 0) {
      const sample = buildSampleDataset();
      this.runInTransaction(() => {
        for (const m of sample.messages) this.upsertMessageStmt(m);
        for (const d of sample.deadlines) this.upsertDeadlineStmt(d);
        for (const e of sample.exams) this.upsertExamStmt(e);
        for (const ev of sample.events) this.upsertEventStmt(ev);
        this.upsertUserStmt({ ...DEFAULT_USER, createdTimestamp: Date.now() });
        this.upsertSettingsStmt(DEFAULT_SETTINGS);
      });
    }
  }

  private upsertMessageStmt(m: MessageEntity): void {
    this.db
      .prepare(`
        INSERT INTO messages (
          id, title, original_message, group_name, sender_name, received_timestamp,
          category, priority, is_read, is_favourite, source_type, notes,
          associated_deadline_id, created_timestamp, updated_timestamp,
          source_package, source_group_id, notification_id, dedupe_key, occurrence_count,
          classification_source, classification_confidence, category_confirmed_by_user,
          processing_status, extracted_date, extracted_time, extracted_title,
          extracted_subject, summary, language, owner_user_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          original_message = excluded.original_message,
          group_name = excluded.group_name,
          sender_name = excluded.sender_name,
          received_timestamp = excluded.received_timestamp,
          category = excluded.category,
          priority = excluded.priority,
          is_read = excluded.is_read,
          is_favourite = excluded.is_favourite,
          source_type = excluded.source_type,
          notes = excluded.notes,
          associated_deadline_id = excluded.associated_deadline_id,
          updated_timestamp = excluded.updated_timestamp,
          source_package = excluded.source_package,
          source_group_id = excluded.source_group_id,
          notification_id = excluded.notification_id,
          dedupe_key = excluded.dedupe_key,
          occurrence_count = excluded.occurrence_count,
          classification_source = excluded.classification_source,
          classification_confidence = excluded.classification_confidence,
          category_confirmed_by_user = excluded.category_confirmed_by_user,
          processing_status = excluded.processing_status,
          extracted_date = excluded.extracted_date,
          extracted_time = excluded.extracted_time,
          extracted_title = excluded.extracted_title,
          extracted_subject = excluded.extracted_subject,
          summary = excluded.summary,
          language = excluded.language,
          owner_user_id = excluded.owner_user_id
      `)
      .run(
        m.id,
        m.title,
        m.originalMessage,
        m.groupName,
        m.senderName,
        m.receivedTimestamp,
        m.category,
        m.priority,
        m.isRead ? 1 : 0,
        m.isFavourite ? 1 : 0,
        m.sourceType,
        m.notes,
        m.associatedDeadlineId,
        m.createdTimestamp,
        m.updatedTimestamp,
        m.sourcePackage ?? '',
        m.sourceGroupId ?? null,
        m.notificationId ?? null,
        m.dedupeKey ?? null,
        m.occurrenceCount ?? 1,
        m.classificationSource ?? ClassificationSource.LOCAL,
        m.classificationConfidence ?? null,
        m.categoryConfirmedByUser ? 1 : 0,
        m.processingStatus ?? ProcessingStatus.PROCESSED,
        m.extractedDate ?? null,
        m.extractedTime ?? null,
        m.extractedTitle ?? null,
        m.extractedSubject ?? null,
        m.summary ?? '',
        m.language ?? AppLanguage.EN,
        m.ownerUserId ?? null
      );
  }

  private upsertDeadlineStmt(d: DeadlineEntity): void {
    this.db
      .prepare(`
        INSERT INTO deadlines (
          id, title, description, subject, group_name, due_date, due_time,
          priority, is_completed, associated_message_id, source_type,
          created_timestamp, updated_timestamp,
          calendar_event_id, confirmed_by_user, reminder_24h_status, reminder_1h_status, owner_user_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          description = excluded.description,
          subject = excluded.subject,
          group_name = excluded.group_name,
          due_date = excluded.due_date,
          due_time = excluded.due_time,
          priority = excluded.priority,
          is_completed = excluded.is_completed,
          associated_message_id = excluded.associated_message_id,
          source_type = excluded.source_type,
          updated_timestamp = excluded.updated_timestamp,
          calendar_event_id = excluded.calendar_event_id,
          confirmed_by_user = excluded.confirmed_by_user,
          reminder_24h_status = excluded.reminder_24h_status,
          reminder_1h_status = excluded.reminder_1h_status,
          owner_user_id = excluded.owner_user_id
      `)
      .run(
        d.id,
        d.title,
        d.description,
        d.subject,
        d.groupName,
        d.dueDate,
        d.dueTime,
        d.priority,
        d.isCompleted ? 1 : 0,
        d.associatedMessageId,
        d.sourceType,
        d.createdTimestamp,
        d.updatedTimestamp,
        d.calendarEventId ?? null,
        d.confirmedByUser ? 1 : 0,
        d.reminder24hStatus ?? null,
        d.reminder1hStatus ?? null,
        d.ownerUserId ?? null
      );
  }

  private upsertExamStmt(e: ExamEntity): void {
    this.db
      .prepare(`
        INSERT INTO exams (
          id, title, subject, exam_date, start_time, end_time,
          exam_type, venue, instructions, group_name, is_completed, source_type
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          subject = excluded.subject,
          exam_date = excluded.exam_date,
          start_time = excluded.start_time,
          end_time = excluded.end_time,
          exam_type = excluded.exam_type,
          venue = excluded.venue,
          instructions = excluded.instructions,
          group_name = excluded.group_name,
          is_completed = excluded.is_completed,
          source_type = excluded.source_type
      `)
      .run(
        e.id,
        e.title,
        e.subject,
        e.examDate,
        e.startTime,
        e.endTime,
        e.examType,
        e.venue,
        e.instructions,
        e.groupName,
        e.isCompleted ? 1 : 0,
        e.sourceType
      );
  }

  private upsertEventStmt(ev: AcademicEventEntity): void {
    this.db
      .prepare(`
        INSERT INTO events (
          id, title, description, event_type, start_date, end_date,
          source_message_id, is_completed, source_type, created_timestamp
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          description = excluded.description,
          event_type = excluded.event_type,
          start_date = excluded.start_date,
          end_date = excluded.end_date,
          source_message_id = excluded.source_message_id,
          is_completed = excluded.is_completed,
          source_type = excluded.source_type
      `)
      .run(
        ev.id,
        ev.title,
        ev.description,
        ev.eventType,
        ev.startDate,
        ev.endDate,
        ev.sourceMessageId,
        ev.isCompleted ? 1 : 0,
        ev.sourceType,
        ev.createdTimestamp
      );
  }

  private upsertUserStmt(u: UserEntity): void {
    this.db
      .prepare(`
        INSERT INTO users (id, student_name, role, preferred_language, created_timestamp)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          student_name = excluded.student_name,
          role = excluded.role,
          preferred_language = excluded.preferred_language
      `)
      .run(u.id, u.studentName, u.role, u.preferredLanguage, u.createdTimestamp);
  }

  private upsertSettingsStmt(s: AppSettingsEntity): void {
    this.db
      .prepare(`
        INSERT INTO settings (
          id, preferred_language, preferred_speech_language, dark_mode_enabled,
          notifications_enabled, onboarding_completed, daily_digest_enabled, voice_output_enabled
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          preferred_language = excluded.preferred_language,
          preferred_speech_language = excluded.preferred_speech_language,
          dark_mode_enabled = excluded.dark_mode_enabled,
          notifications_enabled = excluded.notifications_enabled,
          onboarding_completed = excluded.onboarding_completed,
          daily_digest_enabled = excluded.daily_digest_enabled,
          voice_output_enabled = excluded.voice_output_enabled
      `)
      .run(
        s.id,
        s.preferredLanguage,
        s.preferredSpeechLanguage || 'AUTO',
        s.darkModeEnabled ? 1 : 0,
        s.notificationsEnabled ? 1 : 0,
        s.onboardingCompleted ? 1 : 0,
        s.dailyDigestEnabled ? 1 : 0,
        s.voiceOutputEnabled ? 1 : 0
      );
  }

  private mapMessage(row: Record<string, unknown>): MessageEntity {
    const rawLang = String(row.language || 'en');
    const language =
      rawLang === AppLanguage.TE || rawLang === AppLanguage.HI ? (rawLang as AppLanguage) : AppLanguage.EN;
    const rawClassSource = String(row.classification_source || ClassificationSource.LOCAL);
    const classificationSource =
      rawClassSource === ClassificationSource.GEMINI || rawClassSource === ClassificationSource.USER_CONFIRMED
        ? (rawClassSource as ClassificationSource)
        : ClassificationSource.LOCAL;
    const rawProc = String(row.processing_status || ProcessingStatus.PROCESSED);
    const processingStatus =
      rawProc === ProcessingStatus.PENDING ||
      rawProc === ProcessingStatus.NEEDS_REVIEW ||
      rawProc === ProcessingStatus.ERROR
        ? (rawProc as ProcessingStatus)
        : ProcessingStatus.PROCESSED;

    return {
      id: String(row.id),
      title: String(row.title),
      originalMessage: String(row.original_message),
      groupName: String(row.group_name),
      senderName: String(row.sender_name),
      receivedTimestamp: Number(row.received_timestamp),
      category: String(row.category) as MessageCategory,
      priority: String(row.priority) as PriorityLevel,
      isRead: Number(row.is_read) === 1,
      isFavourite: Number(row.is_favourite) === 1,
      sourceType: String(row.source_type) as SourceType,
      notes: String(row.notes),
      associatedDeadlineId: row.associated_deadline_id ? String(row.associated_deadline_id) : null,
      createdTimestamp: Number(row.created_timestamp),
      updatedTimestamp: Number(row.updated_timestamp),
      sourcePackage: row.source_package ? String(row.source_package) : '',
      sourceGroupId: row.source_group_id ? String(row.source_group_id) : null,
      notificationId: row.notification_id ? String(row.notification_id) : null,
      dedupeKey: row.dedupe_key ? String(row.dedupe_key) : null,
      occurrenceCount: Number(row.occurrence_count) >= 1 ? Number(row.occurrence_count) : 1,
      classificationSource,
      classificationConfidence:
        row.classification_confidence === null || row.classification_confidence === undefined
          ? null
          : Number(row.classification_confidence),
      categoryConfirmedByUser: Number(row.category_confirmed_by_user) === 1,
      processingStatus,
      extractedDate: row.extracted_date ? String(row.extracted_date) : null,
      extractedTime: row.extracted_time ? String(row.extracted_time) : null,
      extractedTitle: row.extracted_title ? String(row.extracted_title) : null,
      extractedSubject: row.extracted_subject ? String(row.extracted_subject) : null,
      summary: row.summary ? String(row.summary) : '',
      language,
      ownerUserId: row.owner_user_id ? String(row.owner_user_id) : null,
    };
  }

  private mapDeadline(row: Record<string, unknown>): DeadlineEntity {
    return {
      id: String(row.id),
      title: String(row.title),
      description: String(row.description),
      subject: String(row.subject),
      groupName: String(row.group_name),
      dueDate: String(row.due_date),
      dueTime: String(row.due_time),
      priority: String(row.priority) as PriorityLevel,
      isCompleted: Number(row.is_completed) === 1,
      associatedMessageId: row.associated_message_id ? String(row.associated_message_id) : null,
      sourceType: String(row.source_type) as SourceType,
      createdTimestamp: Number(row.created_timestamp),
      updatedTimestamp: Number(row.updated_timestamp),
      calendarEventId: row.calendar_event_id ? String(row.calendar_event_id) : null,
      confirmedByUser: Number(row.confirmed_by_user) === 1,
      reminder24hStatus: row.reminder_24h_status ? (String(row.reminder_24h_status) as ReminderStatus) : undefined,
      reminder1hStatus: row.reminder_1h_status ? (String(row.reminder_1h_status) as ReminderStatus) : undefined,
      ownerUserId: row.owner_user_id ? String(row.owner_user_id) : null,
    };
  }

  private mapExam(row: Record<string, unknown>): ExamEntity {
    return {
      id: String(row.id),
      title: String(row.title),
      subject: String(row.subject),
      examDate: String(row.exam_date),
      startTime: String(row.start_time),
      endTime: String(row.end_time),
      examType: String(row.exam_type) as ExamType,
      venue: String(row.venue),
      instructions: String(row.instructions),
      groupName: String(row.group_name),
      isCompleted: Number(row.is_completed) === 1,
      sourceType: String(row.source_type) as SourceType,
    };
  }

  private mapEvent(row: Record<string, unknown>): AcademicEventEntity {
    return {
      id: String(row.id),
      title: String(row.title),
      description: String(row.description),
      eventType: String(row.event_type) as EventType,
      startDate: String(row.start_date),
      endDate: String(row.end_date),
      sourceMessageId: row.source_message_id ? String(row.source_message_id) : null,
      isCompleted: Number(row.is_completed) === 1,
      sourceType: String(row.source_type) as SourceType,
      createdTimestamp: Number(row.created_timestamp),
    };
  }

  private mapUser(row: Record<string, unknown>): UserEntity {
    return {
      id: String(row.id),
      studentName: String(row.student_name),
      role: String(row.role),
      preferredLanguage: String(row.preferred_language) as AppLanguage,
      createdTimestamp: Number(row.created_timestamp),
    };
  }

  private mapSettings(row: Record<string, unknown>): AppSettingsEntity {
    const rawSpeech = String(row.preferred_speech_language || 'AUTO');
    const preferredSpeechLanguage =
      rawSpeech === AppLanguage.EN || rawSpeech === AppLanguage.TE || rawSpeech === AppLanguage.HI
        ? (rawSpeech as AppLanguage)
        : 'AUTO';
    return {
      id: String(row.id),
      preferredLanguage: String(row.preferred_language) as AppLanguage,
      preferredSpeechLanguage,
      darkModeEnabled: Number(row.dark_mode_enabled) === 1,
      notificationsEnabled: Number(row.notifications_enabled) === 1,
      onboardingCompleted: Number(row.onboarding_completed) === 1,
      dailyDigestEnabled: Number(row.daily_digest_enabled) === 1,
      voiceOutputEnabled: Number(row.voice_output_enabled) === 1,
    };
  }

  private mapGroup(row: Record<string, unknown>): WhatsAppGroupEntity {
    return {
      id: String(row.id),
      groupName: String(row.group_name),
      packageName: String(row.package_name || 'com.whatsapp'),
      isSelected: Number(row.is_selected) === 1,
      isAmbiguous: Number(row.is_ambiguous) === 1,
      messageCount: Number(row.message_count || 0),
      lastSeenAt: Number(row.last_seen_at),
      createdAt: Number(row.created_at),
    };
  }

  private mapReminder(row: Record<string, unknown>): ReminderEntity {
    return {
      id: String(row.id),
      deadlineId: String(row.deadline_id),
      reminderType: String(row.reminder_type) as ReminderType,
      scheduledFor: Number(row.scheduled_for),
      uniqueWorkKey: String(row.unique_work_key),
      status: String(row.status) as ReminderStatus,
      updatedAt: Number(row.updated_at),
    };
  }

  private mapAuthUserPublic(row: Record<string, unknown>): AuthUserPublic {
    const rawRole = String(row.role);
    const role = rawRole === AuthRole.ADMIN ? AuthRole.ADMIN : AuthRole.STUDENT;
    const rawLang = String(row.preferred_language || AppLanguage.EN);
    const preferredLanguage =
      rawLang === AppLanguage.TE || rawLang === AppLanguage.HI ? (rawLang as AppLanguage) : AppLanguage.EN;
    return {
      id: String(row.id),
      email: String(row.email),
      displayName: String(row.display_name),
      role,
      preferredLanguage,
      createdAt: Number(row.created_at),
    };
  }

  getBootstrap(): CampusSyncBootstrap {
    const messages = (this.db.prepare('SELECT * FROM messages ORDER BY received_timestamp DESC').all() as Array<Record<string, unknown>>).map((r) => this.mapMessage(r));
    const deadlines = (this.db.prepare('SELECT * FROM deadlines ORDER BY due_date ASC, due_time ASC').all() as Array<Record<string, unknown>>).map((r) => this.mapDeadline(r));
    const exams = (this.db.prepare('SELECT * FROM exams ORDER BY exam_date ASC, start_time ASC').all() as Array<Record<string, unknown>>).map((r) => this.mapExam(r));
    const events = (this.db.prepare('SELECT * FROM events ORDER BY start_date ASC').all() as Array<Record<string, unknown>>).map((r) => this.mapEvent(r));
    const groups = this.listGroups();
    const reminders = this.listReminders();
    const userRow = this.db.prepare('SELECT * FROM users LIMIT 1').get() as Record<string, unknown> | undefined;
    const settingsRow = this.db.prepare('SELECT * FROM settings LIMIT 1').get() as Record<string, unknown> | undefined;

    return {
      messages,
      deadlines,
      exams,
      events,
      groups,
      reminders,
      user: userRow ? this.mapUser(userRow) : DEFAULT_USER,
      settings: settingsRow ? this.mapSettings(settingsRow) : DEFAULT_SETTINGS,
      storage: {
        engine: 'sqlite',
        schemaVersion: SCHEMA_VERSION,
        dbFile: this.displayPath,
      },
    };
  }

  saveMessage(m: MessageEntity): MessageEntity {
    const existingRow = this.db.prepare('SELECT category, category_confirmed_by_user FROM messages WHERE id = ?').get(m.id) as
      | { category: string; category_confirmed_by_user: number }
      | undefined;

    let toSave = m;
    // Enforce user-confirmed category lock if an automated source attempts to overwrite
    if (
      existingRow &&
      Number(existingRow.category_confirmed_by_user) === 1 &&
      m.classificationSource !== ClassificationSource.USER_CONFIRMED &&
      m.categoryConfirmedByUser !== true &&
      m.category !== existingRow.category
    ) {
      toSave = {
        ...m,
        category: existingRow.category as MessageCategory,
        categoryConfirmedByUser: true,
        classificationSource: ClassificationSource.USER_CONFIRMED,
      };
    }

    this.upsertMessageStmt(toSave);
    return toSave;
  }

  confirmMessageCategory(id: string, category: MessageCategory): MessageEntity | null {
    const row = this.db.prepare('SELECT * FROM messages WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!row) return null;
    const current = this.mapMessage(row);
    const updated: MessageEntity = {
      ...current,
      category,
      categoryConfirmedByUser: true,
      classificationSource: ClassificationSource.USER_CONFIRMED,
      processingStatus: ProcessingStatus.PROCESSED,
      updatedTimestamp: Date.now(),
    };
    this.upsertMessageStmt(updated);
    this.saveClassificationResult({
      id: `cls_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
      messageId: id,
      engine: 'USER_CONFIRMED',
      category,
      confidence: 1,
      requiresConfirmation: false,
      title: updated.title,
      summary: updated.summary ?? '',
      deadlineDate: updated.extractedDate ?? null,
      deadlineTime: updated.extractedTime ?? null,
      timezone: 'Asia/Kolkata',
      language: updated.language ?? AppLanguage.EN,
      latencyMs: 0,
      createdAt: Date.now(),
    });
    return updated;
  }

  applyAiClassificationToMessage(
    messageId: string,
    result: StructuredClassificationOutput,
    engine: 'LOCAL' | 'GEMINI',
    latencyMs: number
  ): MessageEntity | null {
    const row = this.db.prepare('SELECT * FROM messages WHERE id = ?').get(messageId) as Record<string, unknown> | undefined;
    if (!row) return null;
    const current = this.mapMessage(row);
    const locked = Boolean(current.categoryConfirmedByUser);

    const updated: MessageEntity = {
      ...current,
      category: locked ? current.category : result.category,
      classificationSource: locked ? ClassificationSource.USER_CONFIRMED : (engine as ClassificationSource),
      classificationConfidence: locked ? current.classificationConfidence : result.confidence,
      categoryConfirmedByUser: locked,
      processingStatus:
        locked || !result.requiresConfirmation ? ProcessingStatus.PROCESSED : ProcessingStatus.NEEDS_REVIEW,
      extractedDate: result.deadline.date,
      extractedTime: result.deadline.time,
      extractedTitle: result.title,
      extractedSubject: result.subject,
      summary: result.summary,
      language: result.language,
      updatedTimestamp: Date.now(),
    };
    this.upsertMessageStmt(updated);
    this.saveClassificationResult({
      id: `cls_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
      messageId,
      engine,
      category: result.category,
      confidence: result.confidence,
      requiresConfirmation: result.requiresConfirmation,
      title: result.title,
      summary: result.summary,
      deadlineDate: result.deadline.date,
      deadlineTime: result.deadline.time,
      timezone: result.deadline.timezone,
      language: result.language,
      latencyMs,
      createdAt: Date.now(),
    });
    return updated;
  }

  saveClassificationResult(entry: ClassificationResultEntity): ClassificationResultEntity {
    this.db
      .prepare(`
        INSERT INTO classification_results (
          id, message_id, engine, category, confidence, requires_confirmation,
          title, summary, deadline_date, deadline_time, timezone, language, latency_ms, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        entry.id,
        entry.messageId,
        entry.engine,
        entry.category,
        entry.confidence,
        entry.requiresConfirmation ? 1 : 0,
        entry.title,
        entry.summary,
        entry.deadlineDate,
        entry.deadlineTime,
        entry.timezone,
        entry.language,
        entry.latencyMs,
        entry.createdAt
      );
    return entry;
  }

  listClassificationResults(messageId?: string): ClassificationResultEntity[] {
    const rows = (messageId
      ? this.db.prepare('SELECT * FROM classification_results WHERE message_id = ? ORDER BY created_at DESC LIMIT 50').all(messageId)
      : this.db.prepare('SELECT * FROM classification_results ORDER BY created_at DESC LIMIT 100').all()) as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      id: String(row.id),
      messageId: String(row.message_id),
      engine: String(row.engine) as 'LOCAL' | 'GEMINI' | 'USER_CONFIRMED',
      category: String(row.category) as MessageCategory,
      confidence: Number(row.confidence),
      requiresConfirmation: Number(row.requires_confirmation) === 1,
      title: String(row.title),
      summary: String(row.summary),
      deadlineDate: row.deadline_date ? String(row.deadline_date) : null,
      deadlineTime: row.deadline_time ? String(row.deadline_time) : null,
      timezone: String(row.timezone),
      language: String(row.language) as AppLanguage,
      latencyMs: Number(row.latency_ms),
      createdAt: Number(row.created_at),
    }));
  }

  // WhatsApp Groups
  listGroups(): WhatsAppGroupEntity[] {
    const rows = this.db
      .prepare('SELECT * FROM whatsapp_groups ORDER BY is_selected DESC, last_seen_at DESC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapGroup(r));
  }

  saveGroup(g: WhatsAppGroupEntity): WhatsAppGroupEntity {
    const group: WhatsAppGroupEntity = {
      ...g,
      isAmbiguous: g.isAmbiguous || isAmbiguousGroupName(g.groupName),
    };
    this.db
      .prepare(`
        INSERT INTO whatsapp_groups (
          id, group_name, package_name, is_selected, is_ambiguous, message_count, last_seen_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          group_name = excluded.group_name,
          package_name = excluded.package_name,
          is_selected = excluded.is_selected,
          is_ambiguous = excluded.is_ambiguous,
          message_count = excluded.message_count,
          last_seen_at = excluded.last_seen_at
      `)
      .run(
        group.id,
        group.groupName,
        group.packageName,
        group.isSelected ? 1 : 0,
        group.isAmbiguous ? 1 : 0,
        group.messageCount,
        group.lastSeenAt,
        group.createdAt
      );
    return group;
  }

  deleteGroup(id: string): boolean {
    const res = this.db.prepare('DELETE FROM whatsapp_groups WHERE id = ?').run(id);
    return res.changes > 0;
  }

  private findOrCreateGroup(groupName: string, packageName: string, nowMs: number): WhatsAppGroupEntity {
    const targetIdentity = normalizeGroupIdentity(groupName, packageName);
    const normId = `grp_${stableHashHex(targetIdentity)}`;
    const existing = this.db.prepare('SELECT * FROM whatsapp_groups WHERE id = ?').get(normId) as
      | Record<string, unknown>
      | undefined;
    if (existing) {
      const grp = this.mapGroup(existing);
      const updated = { ...grp, lastSeenAt: nowMs };
      this.saveGroup(updated);
      return updated;
    }
    // Also match groups created via UI/API with custom IDs using normalized (package, groupName)
    const samePkgRows = this.db
      .prepare('SELECT * FROM whatsapp_groups WHERE package_name = ?')
      .all(packageName) as Array<Record<string, unknown>>;
    const matchedRow = samePkgRows.find(
      (row) => normalizeGroupIdentity(String(row.group_name ?? ''), String(row.package_name ?? packageName)) === targetIdentity
    );
    if (matchedRow) {
      const grp = this.mapGroup(matchedRow);
      const updated = { ...grp, lastSeenAt: nowMs };
      this.saveGroup(updated);
      return updated;
    }
    const created: WhatsAppGroupEntity = {
      id: normId,
      groupName: groupName.trim(),
      packageName,
      isSelected: false, // Privacy-first: unknown groups default unselected until explicitly approved
      isAmbiguous: isAmbiguousGroupName(groupName),
      messageCount: 0,
      lastSeenAt: nowMs,
      createdAt: nowMs,
    };
    return this.saveGroup(created);
  }

  ingestNotificationMessage(input: {
    packageName: string;
    groupName: string;
    senderName: string;
    messageText: string;
    notificationId?: string;
    receivedTimestamp: number;
    ownerUserId?: string | null;
  }): IngestNotificationResult {
    const now = Date.now();
    const pkg = input.packageName.trim();
    const group = this.findOrCreateGroup(input.groupName, pkg, input.receivedTimestamp || now);

    if (!isSupportedWhatsAppPackage(pkg)) {
      return { ignored: true, reason: 'UNSUPPORTED_PACKAGE', duplicate: false, message: null, group };
    }

    if (!group.isSelected) {
      return { ignored: true, reason: 'GROUP_NOT_SELECTED', duplicate: false, message: null, group };
    }

    const dedupeKey = computeDedupeKey(
      group.groupName,
      input.messageText,
      input.receivedTimestamp || now,
      pkg
    );

    const existingRow = this.db
      .prepare('SELECT * FROM messages WHERE dedupe_key = ? LIMIT 1')
      .get(dedupeKey) as Record<string, unknown> | undefined;

    if (existingRow) {
      const existing = this.mapMessage(existingRow);
      const incremented: MessageEntity = {
        ...existing,
        occurrenceCount: (existing.occurrenceCount ?? 1) + 1,
        updatedTimestamp: now,
      };
      this.upsertMessageStmt(incremented);
      return {
        ignored: false,
        duplicate: true,
        message: incremented,
        group,
      };
    }

    const start = performance.now();
    const cls = classifyMessageLocal(input.messageText, input.receivedTimestamp || now);
    const latencyMs = Math.max(0, Math.round((performance.now() - start) * 100) / 100);

    const priority =
      cls.category === MessageCategory.DEADLINE || cls.category === MessageCategory.EXAM
        ? PriorityLevel.HIGH
        : cls.category === MessageCategory.ASSIGNMENT || cls.category === MessageCategory.CIRCULAR
        ? PriorityLevel.MEDIUM
        : PriorityLevel.LOW;

    const msg: MessageEntity = {
      id: `wa_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
      title: cls.title,
      originalMessage: input.messageText,
      groupName: group.groupName,
      senderName: input.senderName || 'Group member',
      receivedTimestamp: input.receivedTimestamp || now,
      category: cls.category,
      priority,
      isRead: false,
      isFavourite: false,
      sourceType: SourceType.WHATSAPP_NOTIFICATION,
      notes: '',
      associatedDeadlineId: null,
      createdTimestamp: now,
      updatedTimestamp: now,
      sourcePackage: pkg,
      sourceGroupId: group.id,
      notificationId: input.notificationId ?? null,
      dedupeKey,
      occurrenceCount: 1,
      classificationSource: ClassificationSource.LOCAL,
      classificationConfidence: cls.confidence,
      categoryConfirmedByUser: false,
      processingStatus: cls.requiresConfirmation ? ProcessingStatus.NEEDS_REVIEW : ProcessingStatus.PROCESSED,
      extractedDate: cls.deadline.date,
      extractedTime: cls.deadline.time,
      extractedTitle: cls.title,
      extractedSubject: cls.subject,
      summary: cls.summary,
      language: cls.language,
      ownerUserId: input.ownerUserId ?? null,
    };

    this.runInTransaction(() => {
      this.upsertMessageStmt(msg);
      this.saveClassificationResult({
        id: `cls_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
        messageId: msg.id,
        engine: 'LOCAL',
        category: cls.category,
        confidence: cls.confidence,
        requiresConfirmation: cls.requiresConfirmation,
        title: cls.title,
        summary: cls.summary,
        deadlineDate: cls.deadline.date,
        deadlineTime: cls.deadline.time,
        timezone: cls.deadline.timezone,
        language: cls.language,
        latencyMs: Math.round(latencyMs),
        createdAt: now,
      });
      this.saveGroup({
        ...group,
        messageCount: group.messageCount + 1,
        lastSeenAt: msg.receivedTimestamp,
      });
    });

    return {
      ignored: false,
      duplicate: false,
      message: msg,
      group: { ...group, messageCount: group.messageCount + 1 },
      classification: cls,
      latencyMs,
    };
  }

  deleteMessage(id: string): boolean {
    const res = this.db.prepare('DELETE FROM messages WHERE id = ?').run(id);
    if (res.changes > 0) {
      this.db.prepare('DELETE FROM classification_results WHERE message_id = ?').run(id);
      return true;
    }
    return false;
  }

  saveDeadline(d: DeadlineEntity): DeadlineEntity {
    const settingsRow = this.db.prepare('SELECT notifications_enabled FROM settings LIMIT 1').get() as
      | { notifications_enabled: number }
      | undefined;
    const notificationsEnabled = settingsRow ? Number(settingsRow.notifications_enabled) === 1 : true;
    const reminders = buildDeadlineReminders(d, Date.now(), notificationsEnabled);
    const rem24 = reminders.find((r) => r.reminderType === ReminderType.BEFORE_24H);
    const rem1 = reminders.find((r) => r.reminderType === ReminderType.BEFORE_1H);

    const enriched: DeadlineEntity = {
      ...d,
      reminder24hStatus: rem24?.status,
      reminder1hStatus: rem1?.status,
    };

    this.runInTransaction(() => {
      this.upsertDeadlineStmt(enriched);
      this.upsertRemindersStmt(reminders);
    });
    return enriched;
  }

  private upsertRemindersStmt(reminders: ReminderEntity[]): void {
    const stmt = this.db.prepare(`
      INSERT INTO reminders (
        id, deadline_id, reminder_type, scheduled_for, unique_work_key, status, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(unique_work_key) DO UPDATE SET
        scheduled_for = excluded.scheduled_for,
        status = excluded.status,
        updated_at = excluded.updated_at
    `);
    for (const r of reminders) {
      stmt.run(r.id, r.deadlineId, r.reminderType, r.scheduledFor, r.uniqueWorkKey, r.status, r.updatedAt);
    }
  }

  listReminders(): ReminderEntity[] {
    const rows = this.db
      .prepare('SELECT * FROM reminders ORDER BY scheduled_for ASC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapReminder(r));
  }

  confirmDeadlineCalendarEvent(
    deadlineId: string,
    payload: {
      title: string;
      dueDate: string;
      dueTime: string;
      subject: string;
      description: string;
      messageId: string | null;
      ownerUserId?: string | null;
    }
  ): { deadline: DeadlineEntity; event: AcademicEventEntity; duplicatePrevented: boolean; reminders: ReminderEntity[] } {
    const now = Date.now();
    const calendarEventId = buildCalendarEventIdForDeadline(deadlineId);
    const existingDeadlineRow = this.db
      .prepare('SELECT * FROM deadlines WHERE id = ?')
      .get(deadlineId) as Record<string, unknown> | undefined;
    const existingEventRow = this.db
      .prepare('SELECT * FROM events WHERE id = ?')
      .get(calendarEventId) as Record<string, unknown> | undefined;

    const duplicatePrevented = Boolean(existingEventRow);

    const deadline: DeadlineEntity = {
      id: deadlineId,
      title: payload.title,
      description: payload.description,
      subject: payload.subject,
      groupName: existingDeadlineRow ? String(existingDeadlineRow.group_name) : '',
      dueDate: payload.dueDate,
      dueTime: payload.dueTime,
      priority: existingDeadlineRow ? (String(existingDeadlineRow.priority) as PriorityLevel) : PriorityLevel.HIGH,
      isCompleted: existingDeadlineRow ? Number(existingDeadlineRow.is_completed) === 1 : false,
      associatedMessageId: payload.messageId ?? (existingDeadlineRow?.associated_message_id ? String(existingDeadlineRow.associated_message_id) : null),
      sourceType: existingDeadlineRow ? (String(existingDeadlineRow.source_type) as SourceType) : SourceType.WHATSAPP_NOTIFICATION,
      createdTimestamp: existingDeadlineRow ? Number(existingDeadlineRow.created_timestamp) : now,
      updatedTimestamp: now,
      calendarEventId,
      confirmedByUser: true,
      ownerUserId: payload.ownerUserId ?? (existingDeadlineRow?.owner_user_id ? String(existingDeadlineRow.owner_user_id) : null),
    };

    const event: AcademicEventEntity = {
      id: calendarEventId,
      title: payload.title,
      description: `${payload.subject}${payload.dueTime ? ` · ${payload.dueTime}` : ''}${payload.description ? `\n${payload.description}` : ''}`.trim(),
      eventType: EventType.DEADLINE,
      startDate: payload.dueDate,
      endDate: payload.dueDate,
      sourceMessageId: deadline.associatedMessageId,
      isCompleted: deadline.isCompleted,
      sourceType: deadline.sourceType,
      createdTimestamp: existingEventRow ? Number(existingEventRow.created_timestamp) : now,
    };

    const settingsRow = this.db.prepare('SELECT notifications_enabled FROM settings LIMIT 1').get() as
      | { notifications_enabled: number }
      | undefined;
    const notificationsEnabled = settingsRow ? Number(settingsRow.notifications_enabled) === 1 : true;
    const reminders = buildDeadlineReminders(deadline, now, notificationsEnabled);
    deadline.reminder24hStatus = reminders.find((r) => r.reminderType === ReminderType.BEFORE_24H)?.status;
    deadline.reminder1hStatus = reminders.find((r) => r.reminderType === ReminderType.BEFORE_1H)?.status;

    this.runInTransaction(() => {
      this.upsertDeadlineStmt(deadline);
      this.upsertEventStmt(event);
      this.upsertRemindersStmt(reminders);
      if (deadline.associatedMessageId) {
        this.db
          .prepare('UPDATE messages SET associated_deadline_id = ?, processing_status = ?, updated_timestamp = ? WHERE id = ?')
          .run(deadline.id, ProcessingStatus.PROCESSED, now, deadline.associatedMessageId);
      }
    });

    return { deadline, event, duplicatePrevented, reminders };
  }

  deleteDeadline(id: string): boolean {
    const res = this.db.prepare('DELETE FROM deadlines WHERE id = ?').run(id);
    if (res.changes > 0) {
      this.db.prepare('UPDATE reminders SET status = ?, updated_at = ? WHERE deadline_id = ?').run(
        ReminderStatus.CANCELLED,
        Date.now(),
        id
      );
      return true;
    }
    return false;
  }

  saveExam(e: ExamEntity): ExamEntity {
    this.upsertExamStmt(e);
    return e;
  }

  deleteExam(id: string): boolean {
    const res = this.db.prepare('DELETE FROM exams WHERE id = ?').run(id);
    return res.changes > 0;
  }

  saveEvent(ev: AcademicEventEntity): AcademicEventEntity {
    this.upsertEventStmt(ev);
    return ev;
  }

  deleteEvent(id: string): boolean {
    const res = this.db.prepare('DELETE FROM events WHERE id = ?').run(id);
    return res.changes > 0;
  }

  saveUser(u: UserEntity): UserEntity {
    this.upsertUserStmt(u);
    return u;
  }

  saveSettings(s: AppSettingsEntity): AppSettingsEntity {
    this.upsertSettingsStmt(s);
    // Sync reminder statuses if notificationsEnabled changed
    if (!s.notificationsEnabled) {
      this.db
        .prepare('UPDATE reminders SET status = ?, updated_at = ? WHERE status = ?')
        .run(ReminderStatus.CANCELLED, Date.now(), ReminderStatus.SCHEDULED);
    }
    return s;
  }

  // Auth Users (RBAC)
  getAuthStatus(adminPasscodeRequired: boolean): AuthStatusResponse {
    const adminRow = this.db.prepare('SELECT COUNT(*) AS count FROM auth_users WHERE role = ?').get(AuthRole.ADMIN) as {
      count: number;
    };
    const totalRow = this.db.prepare('SELECT COUNT(*) AS count FROM auth_users').get() as { count: number };
    return {
      hasAdmin: adminRow.count > 0,
      userCount: totalRow.count,
      adminPasscodeRequired,
    };
  }

  createAuthUser(input: {
    email: string;
    displayName: string;
    role: AuthRole;
    passwordHash: string;
    preferredLanguage?: AppLanguage;
  }): AuthUserPublic {
    const now = Date.now();
    const id = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    this.db
      .prepare(`
        INSERT INTO auth_users (id, email, display_name, role, password_hash, preferred_language, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        input.email.trim().toLowerCase(),
        input.displayName.trim(),
        input.role,
        input.passwordHash,
        input.preferredLanguage ?? AppLanguage.EN,
        now
      );
    return {
      id,
      email: input.email.trim().toLowerCase(),
      displayName: input.displayName.trim(),
      role: input.role,
      preferredLanguage: input.preferredLanguage ?? AppLanguage.EN,
      createdAt: now,
    };
  }

  getAuthUserWithHashByEmail(email: string): { user: AuthUserPublic; passwordHash: string } | null {
    const row = this.db
      .prepare('SELECT * FROM auth_users WHERE email = ? LIMIT 1')
      .get(email.trim().toLowerCase()) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      user: this.mapAuthUserPublic(row),
      passwordHash: String(row.password_hash),
    };
  }

  getAuthUserById(id: string): AuthUserPublic | null {
    const row = this.db.prepare('SELECT * FROM auth_users WHERE id = ? LIMIT 1').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? this.mapAuthUserPublic(row) : null;
  }

  listAuthUsersPublic(): AuthUserPublic[] {
    const rows = this.db
      .prepare('SELECT id, email, display_name, role, preferred_language, created_at FROM auth_users ORDER BY created_at DESC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapAuthUserPublic(r));
  }

  updateAuthUserRole(id: string, role: AuthRole): AuthUserPublic | null {
    const res = this.db.prepare('UPDATE auth_users SET role = ? WHERE id = ?').run(role, id);
    if (res.changes === 0) return null;
    return this.getAuthUserById(id);
  }

  // Audit Logs (NEVER store private message bodies or passwords)
  recordAuditLog(entry: {
    userId: string;
    role: string;
    action: string;
    recordId?: string | null;
    result: 'SUCCESS' | 'DENIED' | 'ERROR';
    metadata?: Record<string, string | number | boolean | null>;
  }): AuditLogEntity {
    const blockedKeys = new Set(['password', 'passwordhash', 'token', 'originalmessage', 'messagetext', 'body', 'content', 'secret', 'apikey']);
    const safeMeta: Record<string, string | number | boolean | null> = {};
    if (entry.metadata) {
      for (const [k, v] of Object.entries(entry.metadata)) {
        if (!blockedKeys.has(k.toLowerCase())) {
          safeMeta[k] = typeof v === 'string' ? v.slice(0, 120) : v;
        }
      }
    }
    const log: AuditLogEntity = {
      id: `aud_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
      userId: entry.userId,
      role: entry.role,
      action: entry.action,
      recordId: entry.recordId ?? null,
      result: entry.result,
      metadata: safeMeta,
      timestamp: Date.now(),
    };
    this.db
      .prepare(`
        INSERT INTO audit_logs (id, user_id, role, action, record_id, result, metadata_json, timestamp)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        log.id,
        log.userId,
        log.role,
        log.action,
        log.recordId,
        log.result,
        JSON.stringify(log.metadata),
        log.timestamp
      );
    return log;
  }

  listAuditLogs(limit = 100): AuditLogEntity[] {
    const safeLimit = Math.min(Math.max(1, limit), 500);
    const rows = this.db
      .prepare('SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT ?')
      .all(safeLimit) as Array<Record<string, unknown>>;
    return rows.map((row) => {
      let metadata: Record<string, string | number | boolean | null> = {};
      try {
        metadata = JSON.parse(String(row.metadata_json || '{}'));
      } catch {
        metadata = {};
      }
      return {
        id: String(row.id),
        userId: String(row.user_id),
        role: String(row.role),
        action: String(row.action),
        recordId: row.record_id ? String(row.record_id) : null,
        result: String(row.result) as 'SUCCESS' | 'DENIED' | 'ERROR',
        metadata,
        timestamp: Number(row.timestamp),
      };
    });
  }

  loadSampleData(): void {
    const sample = buildSampleDataset();
    this.runInTransaction(() => {
      for (const m of sample.messages) this.upsertMessageStmt(m);
      for (const d of sample.deadlines) this.upsertDeadlineStmt(d);
      for (const e of sample.exams) this.upsertExamStmt(e);
      for (const ev of sample.events) this.upsertEventStmt(ev);
    });
  }

  clearSampleData(): void {
    this.runInTransaction(() => {
      this.db.prepare('DELETE FROM messages WHERE source_type = ?').run(SourceType.SAMPLE);
      this.db.prepare('DELETE FROM deadlines WHERE source_type = ?').run(SourceType.SAMPLE);
      this.db.prepare('DELETE FROM exams WHERE source_type = ?').run(SourceType.SAMPLE);
      this.db.prepare('DELETE FROM events WHERE source_type = ?').run(SourceType.SAMPLE);
    });
  }

  exportBackup(): CampusSyncBackup {
    const snap = this.getBootstrap();
    return {
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      messages: snap.messages,
      deadlines: snap.deadlines,
      exams: snap.exams,
      events: snap.events,
      users: [snap.user],
      settings: [snap.settings],
      groups: snap.groups,
      reminders: snap.reminders,
    };
  }

  importBackup(backup: CampusSyncBackup): void {
    this.runInTransaction(() => {
      this.db.exec('DELETE FROM messages; DELETE FROM deadlines; DELETE FROM exams; DELETE FROM events; DELETE FROM users; DELETE FROM settings;');
      for (const m of backup.messages) this.upsertMessageStmt(m);
      for (const d of backup.deadlines) this.upsertDeadlineStmt(d);
      for (const e of backup.exams) this.upsertExamStmt(e);
      for (const ev of backup.events) this.upsertEventStmt(ev);
      if (Array.isArray(backup.groups)) {
        for (const g of backup.groups) this.saveGroup(g);
      }
      const users = backup.users.length ? backup.users : [DEFAULT_USER];
      const settingsList = backup.settings.length ? backup.settings : [DEFAULT_SETTINGS];
      for (const u of users) this.upsertUserStmt(u);
      for (const s of settingsList) this.upsertSettingsStmt(s);
    });
  }

  close(): void {
    this.db.close();
  }
}
