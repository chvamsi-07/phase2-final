/**
 * Campus Sync Room-compatible entity definitions.
 * Designed for direct parity with Android Room SQLite entities in Phase 1
 * and seamless extension for NotificationListenerService & Gemini API in Phase 2.
 */

export enum MessageCategory {
  DEADLINE = 'DEADLINE',
  ANNOUNCEMENT = 'ANNOUNCEMENT',
  HOLIDAY = 'HOLIDAY',
  CIRCULAR = 'CIRCULAR',
  ASSIGNMENT = 'ASSIGNMENT',
  EXAM = 'EXAM',
}

export enum PriorityLevel {
  HIGH = 'HIGH',
  MEDIUM = 'MEDIUM',
  LOW = 'LOW',
}

export enum SourceType {
  MANUAL = 'MANUAL',
  SAMPLE = 'SAMPLE',
  WHATSAPP_NOTIFICATION = 'WHATSAPP_NOTIFICATION',
}

export enum ExamType {
  INTERNAL = 'INTERNAL',
  MIDTERM = 'MIDTERM',
  SEMESTER = 'SEMESTER',
  LAB_PRACTICAL = 'LAB_PRACTICAL',
  VIVA = 'VIVA',
}

export enum EventType {
  DEADLINE = 'DEADLINE',
  ASSIGNMENT = 'ASSIGNMENT',
  EXAM = 'EXAM',
  HOLIDAY = 'HOLIDAY',
  ANNOUNCEMENT = 'ANNOUNCEMENT',
  CIRCULAR = 'CIRCULAR',
  OTHER = 'OTHER',
}

export enum AppLanguage {
  EN = 'en',
  TE = 'te',
  HI = 'hi',
}

export enum NavDestination {
  HOME = 'HOME',
  INBOX = 'INBOX',
  DEADLINES = 'DEADLINES',
  CALENDAR = 'CALENDAR',
  EXAMS = 'EXAMS',
  SETTINGS = 'SETTINGS',
}

export enum ClassificationSource {
  LOCAL = 'LOCAL',
  GEMINI = 'GEMINI',
  USER_CONFIRMED = 'USER_CONFIRMED',
}

export enum ProcessingStatus {
  PENDING = 'PENDING',
  PROCESSED = 'PROCESSED',
  NEEDS_REVIEW = 'NEEDS_REVIEW',
  ERROR = 'ERROR',
}

export enum AuthRole {
  STUDENT = 'student',
  ADMIN = 'admin',
}

export enum ReminderType {
  BEFORE_24H = '24H',
  BEFORE_1H = '1H',
  DAILY_DIGEST = 'DAILY_DIGEST',
}

export enum ReminderStatus {
  SCHEDULED = 'SCHEDULED',
  CANCELLED = 'CANCELLED',
  COMPLETED = 'COMPLETED',
  SKIPPED_PAST = 'SKIPPED_PAST',
}

export interface MessageEntity {
  id: string;
  title: string;
  originalMessage: string;
  groupName: string;
  senderName: string;
  receivedTimestamp: number;
  category: MessageCategory;
  priority: PriorityLevel;
  isRead: boolean;
  isFavourite: boolean;
  sourceType: SourceType;
  notes: string;
  associatedDeadlineId: string | null;
  createdTimestamp: number;
  updatedTimestamp: number;
  // Phase-2 notification capture & AI classification metadata
  sourcePackage?: string;
  sourceGroupId?: string | null;
  notificationId?: string | null;
  dedupeKey?: string | null;
  occurrenceCount?: number;
  classificationSource?: ClassificationSource;
  classificationConfidence?: number | null;
  categoryConfirmedByUser?: boolean;
  processingStatus?: ProcessingStatus;
  extractedDate?: string | null;
  extractedTime?: string | null;
  extractedTitle?: string | null;
  extractedSubject?: string | null;
  summary?: string;
  language?: AppLanguage;
  ownerUserId?: string | null;
}

export interface DeadlineEntity {
  id: string;
  title: string;
  description: string;
  subject: string;
  groupName: string;
  dueDate: string; // YYYY-MM-DD
  dueTime: string; // HH:MM
  priority: PriorityLevel;
  isCompleted: boolean;
  associatedMessageId: string | null;
  sourceType: SourceType;
  createdTimestamp: number;
  updatedTimestamp: number;
  // Phase-2 calendar sync & reminder metadata
  calendarEventId?: string | null;
  confirmedByUser?: boolean;
  reminder24hStatus?: ReminderStatus;
  reminder1hStatus?: ReminderStatus;
  ownerUserId?: string | null;
}

export interface ExamEntity {
  id: string;
  title: string;
  subject: string;
  examDate: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  examType: ExamType;
  venue: string;
  instructions: string;
  groupName: string;
  isCompleted: boolean;
  sourceType: SourceType;
}

export interface AcademicEventEntity {
  id: string;
  title: string;
  description: string;
  eventType: EventType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  sourceMessageId: string | null;
  isCompleted?: boolean;
  sourceType: SourceType;
  createdTimestamp: number;
}

export interface UserEntity {
  id: string;
  studentName: string;
  role: string;
  preferredLanguage: AppLanguage;
  createdTimestamp: number;
}

export type PreferredSpeechLanguage = 'AUTO' | AppLanguage;

export interface AppSettingsEntity {
  id: string;
  preferredLanguage: AppLanguage;
  preferredSpeechLanguage: PreferredSpeechLanguage;
  darkModeEnabled: boolean;
  notificationsEnabled: boolean;
  onboardingCompleted: boolean;
  dailyDigestEnabled: boolean;
  voiceOutputEnabled: boolean;
}

export interface WhatsAppGroupEntity {
  id: string;
  groupName: string;
  packageName: string; // com.whatsapp | com.whatsapp.w4b
  isSelected: boolean;
  isAmbiguous: boolean;
  messageCount: number;
  lastSeenAt: number;
  createdAt: number;
}

export interface StructuredClassificationOutput {
  category: MessageCategory;
  title: string;
  summary: string;
  subject: string | null;
  deadline: {
    date: string | null; // YYYY-MM-DD
    time: string | null; // HH:MM (never invented when absent)
    timezone: string; // Asia/Kolkata
  };
  confidence: number; // 0..1
  requiresConfirmation: boolean;
  language: AppLanguage;
}

export interface ClassificationResultEntity {
  id: string;
  messageId: string;
  engine: 'LOCAL' | 'GEMINI' | 'USER_CONFIRMED';
  category: MessageCategory;
  confidence: number;
  requiresConfirmation: boolean;
  title: string;
  summary: string;
  deadlineDate: string | null;
  deadlineTime: string | null;
  timezone: string;
  language: AppLanguage;
  latencyMs: number;
  createdAt: number;
}

export interface ReminderEntity {
  id: string;
  deadlineId: string;
  reminderType: ReminderType;
  scheduledFor: number; // epoch ms
  uniqueWorkKey: string;
  status: ReminderStatus;
  updatedAt: number;
}

export interface AuthUserPublic {
  id: string;
  email: string;
  displayName: string;
  role: AuthRole;
  preferredLanguage: AppLanguage;
  createdAt: number;
}

export interface AuthStatusResponse {
  hasAdmin: boolean;
  userCount: number;
  adminPasscodeRequired: boolean;
}

export interface AuditLogEntity {
  id: string;
  userId: string;
  role: string;
  action: string;
  recordId: string | null;
  result: 'SUCCESS' | 'DENIED' | 'ERROR';
  metadata: Record<string, string | number | boolean | null>;
  timestamp: number;
}

export interface DailyDigestPayload {
  date: string; // YYYY-MM-DD
  timezone: string;
  deadlines: DeadlineEntity[];
  exams: ExamEntity[];
  events: AcademicEventEntity[];
  unreadMessagesCount: number;
}

export interface AiStatusResponse {
  configured: boolean;
  model: string;
  provider: 'gemini-interactions';
  statelessStoreFalse: boolean;
}

export interface CampusSyncBackup {
  schemaVersion: number;
  exportedAt: string;
  messages: MessageEntity[];
  deadlines: DeadlineEntity[];
  exams: ExamEntity[];
  events: AcademicEventEntity[];
  users: UserEntity[];
  settings: AppSettingsEntity[];
  groups?: WhatsAppGroupEntity[];
  reminders?: ReminderEntity[];
}

export const ALL_CATEGORIES: MessageCategory[] = [
  MessageCategory.DEADLINE,
  MessageCategory.ASSIGNMENT,
  MessageCategory.EXAM,
  MessageCategory.CIRCULAR,
  MessageCategory.HOLIDAY,
  MessageCategory.ANNOUNCEMENT,
];

export const SUPPORTED_WHATSAPP_PACKAGES = {
  STANDARD: 'com.whatsapp',
  BUSINESS: 'com.whatsapp.w4b',
} as const;

