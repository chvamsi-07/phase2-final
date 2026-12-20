import {
  AcademicEventEntity,
  AppLanguage,
  AppSettingsEntity,
  CampusSyncBackup,
  ClassificationSource,
  DeadlineEntity,
  EventType,
  ExamEntity,
  ExamType,
  MessageCategory,
  MessageEntity,
  PriorityLevel,
  ProcessingStatus,
  ReminderStatus,
  SourceType,
  UserEntity,
  WhatsAppGroupEntity,
} from '../src/types/entities';

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

const MESSAGE_CATEGORIES = new Set<string>(Object.values(MessageCategory));
const PRIORITY_LEVELS = new Set<string>(Object.values(PriorityLevel));
const SOURCE_TYPES = new Set<string>(Object.values(SourceType));
const EXAM_TYPES = new Set<string>(Object.values(ExamType));
const EVENT_TYPES = new Set<string>(Object.values(EventType));
const APP_LANGUAGES = new Set<string>(Object.values(AppLanguage));
const CLASSIFICATION_SOURCES = new Set<string>(Object.values(ClassificationSource));
const PROCESSING_STATUSES = new Set<string>(Object.values(ProcessingStatus));
const REMINDER_STATUSES = new Set<string>(Object.values(ReminderStatus));

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function asString(v: unknown, fallback = '', maxLen = 5000): string {
  if (typeof v !== 'string') return fallback;
  return v.slice(0, maxLen);
}

function asRequiredString(v: unknown, field: string, maxLen = 5000): ValidationResult<string> {
  if (typeof v !== 'string' || v.trim().length === 0) {
    return { ok: false, error: `Field "${field}" must be a non-empty string.` };
  }
  return { ok: true, data: v.trim().slice(0, maxLen) };
}

function asTimestamp(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
}

function asBool(v: unknown, fallback = false): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function isValidId(id: unknown): id is string {
  return typeof id === 'string' && id.trim().length > 0 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

export function validateIdParam(id: unknown): ValidationResult<string> {
  if (!isValidId(id)) {
    return { ok: false, error: 'Invalid record ID.' };
  }
  return { ok: true, data: id };
}

export function validateMessage(input: unknown, forcedId?: string): ValidationResult<MessageEntity> {
  if (!isRecord(input)) return { ok: false, error: 'Message body must be a JSON object.' };
  const id = forcedId ?? input.id;
  if (!isValidId(id)) return { ok: false, error: 'Invalid message ID.' };

  const titleRes = asRequiredString(input.title, 'title', 300);
  if (!titleRes.ok) return titleRes;

  const bodyRes = asRequiredString(input.originalMessage, 'originalMessage', 10000);
  if (!bodyRes.ok) return bodyRes;

  if (typeof input.category !== 'string' || !MESSAGE_CATEGORIES.has(input.category)) {
    return { ok: false, error: 'Invalid message category.' };
  }
  if (typeof input.priority !== 'string' || !PRIORITY_LEVELS.has(input.priority)) {
    return { ok: false, error: 'Invalid message priority.' };
  }
  const sourceType =
    typeof input.sourceType === 'string' && SOURCE_TYPES.has(input.sourceType)
      ? (input.sourceType as SourceType)
      : SourceType.MANUAL;

  const now = Date.now();
  const deadlineId =
    input.associatedDeadlineId === null || input.associatedDeadlineId === undefined
      ? null
      : isValidId(input.associatedDeadlineId)
      ? input.associatedDeadlineId
      : null;

  const classificationSource =
    typeof input.classificationSource === 'string' && CLASSIFICATION_SOURCES.has(input.classificationSource)
      ? (input.classificationSource as ClassificationSource)
      : undefined;

  const processingStatus =
    typeof input.processingStatus === 'string' && PROCESSING_STATUSES.has(input.processingStatus)
      ? (input.processingStatus as ProcessingStatus)
      : undefined;

  const language =
    typeof input.language === 'string' && APP_LANGUAGES.has(input.language)
      ? (input.language as AppLanguage)
      : undefined;

  return {
    ok: true,
    data: {
      id,
      title: titleRes.data,
      originalMessage: bodyRes.data,
      groupName: asString(input.groupName, 'Personal entry', 200).trim() || 'Personal entry',
      senderName: asString(input.senderName, '', 200).trim(),
      receivedTimestamp: asTimestamp(input.receivedTimestamp, now),
      category: input.category as MessageCategory,
      priority: input.priority as PriorityLevel,
      isRead: asBool(input.isRead, false),
      isFavourite: asBool(input.isFavourite, false),
      sourceType,
      notes: asString(input.notes, '', 5000),
      associatedDeadlineId: deadlineId,
      createdTimestamp: asTimestamp(input.createdTimestamp, now),
      updatedTimestamp: asTimestamp(input.updatedTimestamp, now),
      sourcePackage: typeof input.sourcePackage === 'string' ? asString(input.sourcePackage, '', 120) : undefined,
      sourceGroupId: typeof input.sourceGroupId === 'string' ? asString(input.sourceGroupId, '', 128) : input.sourceGroupId === null ? null : undefined,
      notificationId: typeof input.notificationId === 'string' ? asString(input.notificationId, '', 200) : input.notificationId === null ? null : undefined,
      dedupeKey: typeof input.dedupeKey === 'string' ? asString(input.dedupeKey, '', 128) : input.dedupeKey === null ? null : undefined,
      occurrenceCount: typeof input.occurrenceCount === 'number' && Number.isFinite(input.occurrenceCount) && input.occurrenceCount >= 1 ? Math.floor(input.occurrenceCount) : undefined,
      classificationSource,
      classificationConfidence: typeof input.classificationConfidence === 'number' && Number.isFinite(input.classificationConfidence) ? Math.min(1, Math.max(0, input.classificationConfidence)) : input.classificationConfidence === null ? null : undefined,
      categoryConfirmedByUser: typeof input.categoryConfirmedByUser === 'boolean' ? input.categoryConfirmedByUser : undefined,
      processingStatus,
      extractedDate: typeof input.extractedDate === 'string' && ISO_DATE_RE.test(input.extractedDate) ? input.extractedDate : input.extractedDate === null ? null : undefined,
      extractedTime: typeof input.extractedTime === 'string' && TIME_RE.test(input.extractedTime) ? input.extractedTime : input.extractedTime === null ? null : undefined,
      extractedTitle: typeof input.extractedTitle === 'string' ? asString(input.extractedTitle, '', 300) : input.extractedTitle === null ? null : undefined,
      extractedSubject: typeof input.extractedSubject === 'string' ? asString(input.extractedSubject, '', 200) : input.extractedSubject === null ? null : undefined,
      summary: typeof input.summary === 'string' ? asString(input.summary, '', 600) : undefined,
      language,
      ownerUserId: typeof input.ownerUserId === 'string' && isValidId(input.ownerUserId) ? input.ownerUserId : input.ownerUserId === null ? null : undefined,
    },
  };
}

export function validateDeadline(input: unknown, forcedId?: string): ValidationResult<DeadlineEntity> {
  if (!isRecord(input)) return { ok: false, error: 'Deadline body must be a JSON object.' };
  const id = forcedId ?? input.id;
  if (!isValidId(id)) return { ok: false, error: 'Invalid deadline ID.' };

  const titleRes = asRequiredString(input.title, 'title', 300);
  if (!titleRes.ok) return titleRes;

  if (typeof input.dueDate !== 'string' || !ISO_DATE_RE.test(input.dueDate)) {
    return { ok: false, error: 'Field "dueDate" must be YYYY-MM-DD.' };
  }
  const dueTime = typeof input.dueTime === 'string' && TIME_RE.test(input.dueTime) ? input.dueTime : '17:00';

  if (typeof input.priority !== 'string' || !PRIORITY_LEVELS.has(input.priority)) {
    return { ok: false, error: 'Invalid deadline priority.' };
  }
  const sourceType =
    typeof input.sourceType === 'string' && SOURCE_TYPES.has(input.sourceType)
      ? (input.sourceType as SourceType)
      : SourceType.MANUAL;

  const now = Date.now();
  const associatedMessageId =
    input.associatedMessageId === null || input.associatedMessageId === undefined
      ? null
      : isValidId(input.associatedMessageId)
      ? input.associatedMessageId
      : null;

  const reminder24hStatus =
    typeof input.reminder24hStatus === 'string' && REMINDER_STATUSES.has(input.reminder24hStatus)
      ? (input.reminder24hStatus as ReminderStatus)
      : undefined;
  const reminder1hStatus =
    typeof input.reminder1hStatus === 'string' && REMINDER_STATUSES.has(input.reminder1hStatus)
      ? (input.reminder1hStatus as ReminderStatus)
      : undefined;

  return {
    ok: true,
    data: {
      id,
      title: titleRes.data,
      description: asString(input.description, '', 5000),
      subject: asString(input.subject, 'General', 200).trim() || 'General',
      groupName: asString(input.groupName, '', 200).trim(),
      dueDate: input.dueDate,
      dueTime,
      priority: input.priority as PriorityLevel,
      isCompleted: asBool(input.isCompleted, false),
      associatedMessageId,
      sourceType,
      createdTimestamp: asTimestamp(input.createdTimestamp, now),
      updatedTimestamp: asTimestamp(input.updatedTimestamp, now),
      calendarEventId: typeof input.calendarEventId === 'string' ? asString(input.calendarEventId, '', 160) : input.calendarEventId === null ? null : undefined,
      confirmedByUser: typeof input.confirmedByUser === 'boolean' ? input.confirmedByUser : undefined,
      reminder24hStatus,
      reminder1hStatus,
      ownerUserId: typeof input.ownerUserId === 'string' && isValidId(input.ownerUserId) ? input.ownerUserId : input.ownerUserId === null ? null : undefined,
    },
  };
}

export function validateExam(input: unknown, forcedId?: string): ValidationResult<ExamEntity> {
  if (!isRecord(input)) return { ok: false, error: 'Exam body must be a JSON object.' };
  const id = forcedId ?? input.id;
  if (!isValidId(id)) return { ok: false, error: 'Invalid exam ID.' };

  const titleRes = asRequiredString(input.title, 'title', 300);
  if (!titleRes.ok) return titleRes;

  const subjectRes = asRequiredString(input.subject, 'subject', 200);
  if (!subjectRes.ok) return subjectRes;

  if (typeof input.examDate !== 'string' || !ISO_DATE_RE.test(input.examDate)) {
    return { ok: false, error: 'Field "examDate" must be YYYY-MM-DD.' };
  }
  const startTime = typeof input.startTime === 'string' && TIME_RE.test(input.startTime) ? input.startTime : '09:30';
  const endTime = typeof input.endTime === 'string' && TIME_RE.test(input.endTime) ? input.endTime : '11:30';

  if (typeof input.examType !== 'string' || !EXAM_TYPES.has(input.examType)) {
    return { ok: false, error: 'Invalid exam type.' };
  }
  const sourceType =
    typeof input.sourceType === 'string' && SOURCE_TYPES.has(input.sourceType)
      ? (input.sourceType as SourceType)
      : SourceType.MANUAL;

  return {
    ok: true,
    data: {
      id,
      title: titleRes.data,
      subject: subjectRes.data,
      examDate: input.examDate,
      startTime,
      endTime,
      examType: input.examType as ExamType,
      venue: asString(input.venue, '', 300).trim(),
      instructions: asString(input.instructions, '', 5000),
      groupName: asString(input.groupName, '', 200).trim(),
      isCompleted: asBool(input.isCompleted, false),
      sourceType,
    },
  };
}

export function validateEvent(input: unknown, forcedId?: string): ValidationResult<AcademicEventEntity> {
  if (!isRecord(input)) return { ok: false, error: 'Event body must be a JSON object.' };
  const id = forcedId ?? input.id;
  if (!isValidId(id)) return { ok: false, error: 'Invalid event ID.' };

  const titleRes = asRequiredString(input.title, 'title', 300);
  if (!titleRes.ok) return titleRes;

  if (typeof input.eventType !== 'string' || !EVENT_TYPES.has(input.eventType)) {
    return { ok: false, error: 'Invalid event type.' };
  }
  if (typeof input.startDate !== 'string' || !ISO_DATE_RE.test(input.startDate)) {
    return { ok: false, error: 'Field "startDate" must be YYYY-MM-DD.' };
  }
  const endDate =
    typeof input.endDate === 'string' && ISO_DATE_RE.test(input.endDate) && input.endDate >= input.startDate
      ? input.endDate
      : input.startDate;

  const sourceType =
    typeof input.sourceType === 'string' && SOURCE_TYPES.has(input.sourceType)
      ? (input.sourceType as SourceType)
      : SourceType.MANUAL;

  const sourceMessageId =
    input.sourceMessageId === null || input.sourceMessageId === undefined
      ? null
      : isValidId(input.sourceMessageId)
      ? input.sourceMessageId
      : null;

  return {
    ok: true,
    data: {
      id,
      title: titleRes.data,
      description: asString(input.description, '', 5000),
      eventType: input.eventType as EventType,
      startDate: input.startDate,
      endDate,
      sourceMessageId,
      isCompleted: asBool(input.isCompleted, false),
      sourceType,
      createdTimestamp: asTimestamp(input.createdTimestamp, Date.now()),
    },
  };
}

export function validateUser(input: unknown): ValidationResult<UserEntity> {
  if (!isRecord(input)) return { ok: false, error: 'User profile must be a JSON object.' };
  const nameRes = asRequiredString(input.studentName, 'studentName', 150);
  if (!nameRes.ok) return nameRes;

  const preferredLanguage =
    typeof input.preferredLanguage === 'string' && APP_LANGUAGES.has(input.preferredLanguage)
      ? (input.preferredLanguage as AppLanguage)
      : AppLanguage.EN;

  const id = isValidId(input.id) ? input.id : 'default_student';

  return {
    ok: true,
    data: {
      id,
      studentName: nameRes.data,
      role: asString(input.role, 'Student', 150).trim() || 'Student',
      preferredLanguage,
      createdTimestamp: asTimestamp(input.createdTimestamp, Date.now()),
    },
  };
}

export function validateSettings(input: unknown): ValidationResult<AppSettingsEntity> {
  if (!isRecord(input)) return { ok: false, error: 'Settings must be a JSON object.' };
  const preferredLanguage =
    typeof input.preferredLanguage === 'string' && APP_LANGUAGES.has(input.preferredLanguage)
      ? (input.preferredLanguage as AppLanguage)
      : AppLanguage.EN;

  const preferredSpeechLanguage =
    input.preferredSpeechLanguage === 'AUTO' ||
    (typeof input.preferredSpeechLanguage === 'string' && APP_LANGUAGES.has(input.preferredSpeechLanguage))
      ? (input.preferredSpeechLanguage as 'AUTO' | AppLanguage)
      : 'AUTO';

  const id = isValidId(input.id) ? input.id : 'default_settings';

  return {
    ok: true,
    data: {
      id,
      preferredLanguage,
      preferredSpeechLanguage,
      darkModeEnabled: asBool(input.darkModeEnabled, false),
      notificationsEnabled: asBool(input.notificationsEnabled, true),
      onboardingCompleted: asBool(input.onboardingCompleted, true),
      dailyDigestEnabled: asBool(input.dailyDigestEnabled, false),
      voiceOutputEnabled: asBool(input.voiceOutputEnabled, true),
    },
  };
}

export function validateBackup(input: unknown): ValidationResult<CampusSyncBackup> {
  if (!isRecord(input)) return { ok: false, error: 'Backup payload must be a JSON object.' };
  if (!Array.isArray(input.messages)) {
    return { ok: false, error: 'Backup payload must include a messages array.' };
  }

  const messages: MessageEntity[] = [];
  for (const item of input.messages.slice(0, 5000)) {
    const res = validateMessage(item);
    if (!res.ok) return { ok: false, error: `Invalid message in backup: ${res.error}` };
    messages.push(res.data);
  }

  const deadlines: DeadlineEntity[] = [];
  if (Array.isArray(input.deadlines)) {
    for (const item of input.deadlines.slice(0, 5000)) {
      const res = validateDeadline(item);
      if (!res.ok) return { ok: false, error: `Invalid deadline in backup: ${res.error}` };
      deadlines.push(res.data);
    }
  }

  const exams: ExamEntity[] = [];
  if (Array.isArray(input.exams)) {
    for (const item of input.exams.slice(0, 2000)) {
      const res = validateExam(item);
      if (!res.ok) return { ok: false, error: `Invalid exam in backup: ${res.error}` };
      exams.push(res.data);
    }
  }

  const events: AcademicEventEntity[] = [];
  if (Array.isArray(input.events)) {
    for (const item of input.events.slice(0, 5000)) {
      const res = validateEvent(item);
      if (!res.ok) return { ok: false, error: `Invalid event in backup: ${res.error}` };
      events.push(res.data);
    }
  }

  const users: UserEntity[] = [];
  if (Array.isArray(input.users)) {
    for (const item of input.users.slice(0, 10)) {
      const res = validateUser(item);
      if (!res.ok) return { ok: false, error: `Invalid user in backup: ${res.error}` };
      users.push(res.data);
    }
  }

  const settings: AppSettingsEntity[] = [];
  if (Array.isArray(input.settings)) {
    for (const item of input.settings.slice(0, 10)) {
      const res = validateSettings(item);
      if (!res.ok) return { ok: false, error: `Invalid settings in backup: ${res.error}` };
      settings.push(res.data);
    }
  }

  return {
    ok: true,
    data: {
      schemaVersion: typeof input.schemaVersion === 'number' ? input.schemaVersion : 1,
      exportedAt: asString(input.exportedAt, new Date().toISOString(), 64),
      messages,
      deadlines,
      exams,
      events,
      users,
      settings,
    },
  };
}

export function validateWhatsAppGroup(input: unknown, forcedId?: string): ValidationResult<WhatsAppGroupEntity> {
  if (!isRecord(input)) return { ok: false, error: 'Group body must be a JSON object.' };
  const id = forcedId ?? input.id;
  if (!isValidId(id)) return { ok: false, error: 'Invalid group ID.' };

  const groupNameRes = asRequiredString(input.groupName, 'groupName', 200);
  if (!groupNameRes.ok) return groupNameRes;

  const pkg = asString(input.packageName, 'com.whatsapp', 80).trim();
  if (pkg !== 'com.whatsapp' && pkg !== 'com.whatsapp.w4b') {
    return { ok: false, error: 'Unsupported package name. Use com.whatsapp or com.whatsapp.w4b.' };
  }

  const now = Date.now();
  return {
    ok: true,
    data: {
      id,
      groupName: groupNameRes.data,
      packageName: pkg,
      isSelected: asBool(input.isSelected, false),
      isAmbiguous: asBool(input.isAmbiguous, false),
      messageCount: typeof input.messageCount === 'number' && Number.isFinite(input.messageCount) && input.messageCount >= 0 ? Math.floor(input.messageCount) : 0,
      lastSeenAt: asTimestamp(input.lastSeenAt, now),
      createdAt: asTimestamp(input.createdAt, now),
    },
  };
}

export interface NotificationIngestInput {
  packageName: string;
  groupName: string;
  senderName: string;
  messageText: string;
  notificationId?: string;
  receivedTimestamp: number;
}

export function validateNotificationIngest(input: unknown): ValidationResult<NotificationIngestInput> {
  if (!isRecord(input)) return { ok: false, error: 'Notification payload must be a JSON object.' };
  const packageName = asString(input.packageName, 'com.whatsapp', 80).trim();
  if (packageName !== 'com.whatsapp' && packageName !== 'com.whatsapp.w4b') {
    return { ok: false, error: 'Only com.whatsapp and com.whatsapp.w4b packages are accepted.' };
  }
  const groupRes = asRequiredString(input.groupName, 'groupName', 200);
  if (!groupRes.ok) return groupRes;
  const textRes = asRequiredString(input.messageText, 'messageText', 8000);
  if (!textRes.ok) return textRes;

  return {
    ok: true,
    data: {
      packageName,
      groupName: groupRes.data,
      senderName: asString(input.senderName, 'Group member', 200).trim() || 'Group member',
      messageText: textRes.data,
      notificationId: typeof input.notificationId === 'string' ? asString(input.notificationId, '', 200).trim() : undefined,
      receivedTimestamp: asTimestamp(input.receivedTimestamp, Date.now()),
    },
  };
}

export interface AuthCredentialsInput {
  email: string;
  password: string;
  displayName?: string;
  preferredLanguage?: AppLanguage;
  adminPasscode?: string;
}

export function validateAuthRegister(input: unknown): ValidationResult<AuthCredentialsInput> {
  if (!isRecord(input)) return { ok: false, error: 'Request body must be a JSON object.' };
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (!EMAIL_RE.test(email) || email.length > 200) {
    return { ok: false, error: 'Enter a valid email address.' };
  }
  const password = typeof input.password === 'string' ? input.password : '';
  if (password.length < 8 || password.length > 128) {
    return { ok: false, error: 'Password must be between 8 and 128 characters.' };
  }
  const displayName = asString(input.displayName, email.split('@')[0] || 'Student', 120).trim();
  const preferredLanguage =
    typeof input.preferredLanguage === 'string' && APP_LANGUAGES.has(input.preferredLanguage)
      ? (input.preferredLanguage as AppLanguage)
      : AppLanguage.EN;
  const adminPasscode = typeof input.adminPasscode === 'string' ? input.adminPasscode.slice(0, 128) : undefined;
  return {
    ok: true,
    data: { email, password, displayName: displayName || 'Student', preferredLanguage, adminPasscode },
  };
}

export function validateAuthLogin(input: unknown): ValidationResult<{ email: string; password: string }> {
  if (!isRecord(input)) return { ok: false, error: 'Request body must be a JSON object.' };
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (!EMAIL_RE.test(email)) {
    return { ok: false, error: 'Enter a valid email address.' };
  }
  const password = typeof input.password === 'string' ? input.password : '';
  if (password.length === 0 || password.length > 128) {
    return { ok: false, error: 'Enter your password.' };
  }
  return { ok: true, data: { email, password } };
}

export function validateAiClassifyRequest(
  input: unknown
): ValidationResult<{ text: string; messageId?: string; groupName?: string; referenceTimestamp: number }> {
  if (!isRecord(input)) return { ok: false, error: 'AI classify body must be a JSON object.' };
  const textRes = asRequiredString(input.text, 'text', 6000);
  if (!textRes.ok) return textRes;
  const messageId = isValidId(input.messageId) ? input.messageId : undefined;
  return {
    ok: true,
    data: {
      text: textRes.data,
      messageId,
      groupName: asString(input.groupName, '', 200).trim(),
      referenceTimestamp: asTimestamp(input.referenceTimestamp, Date.now()),
    },
  };
}

export function validateConfirmCalendarRequest(
  input: unknown
): ValidationResult<{ title: string; dueDate: string; dueTime: string; subject: string; description: string; messageId: string | null }> {
  if (!isRecord(input)) return { ok: false, error: 'Confirmation body must be a JSON object.' };
  const titleRes = asRequiredString(input.title, 'title', 300);
  if (!titleRes.ok) return titleRes;
  if (typeof input.dueDate !== 'string' || !ISO_DATE_RE.test(input.dueDate)) {
    return { ok: false, error: 'Field "dueDate" must be YYYY-MM-DD.' };
  }
  const dueTime = typeof input.dueTime === 'string' && TIME_RE.test(input.dueTime) ? input.dueTime : '09:00';
  const messageId = input.messageId === null || input.messageId === undefined
    ? null
    : isValidId(input.messageId)
    ? input.messageId
    : null;
  return {
    ok: true,
    data: {
      title: titleRes.data,
      dueDate: input.dueDate,
      dueTime,
      subject: asString(input.subject, 'General', 200).trim() || 'General',
      description: asString(input.description, '', 4000),
      messageId,
    },
  };
}

