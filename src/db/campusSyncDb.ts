import {
  AcademicEventEntity,
  AiStatusResponse,
  AppLanguage,
  AppSettingsEntity,
  AuditLogEntity,
  AuthRole,
  AuthStatusResponse,
  AuthUserPublic,
  CampusSyncBackup,
  DailyDigestPayload,
  DeadlineEntity,
  ExamEntity,
  MessageCategory,
  MessageEntity,
  ReminderEntity,
  StructuredClassificationOutput,
  UserEntity,
  WhatsAppGroupEntity,
} from '../types/entities';

/**
 * Frontend API client repository backed by the local Express + SQLite server.
 * Bearer tokens are held strictly in JavaScript memory (never localStorage/sessionStorage).
 */

let inMemoryAuthToken: string | null = null;

export function setInMemoryAuthToken(token: string | null): void {
  inMemoryAuthToken = token;
}

export function getInMemoryAuthToken(): string | null {
  return inMemoryAuthToken;
}

export interface CampusSyncSnapshot {
  messages: MessageEntity[];
  deadlines: DeadlineEntity[];
  exams: ExamEntity[];
  events: AcademicEventEntity[];
  groups?: WhatsAppGroupEntity[];
  reminders?: ReminderEntity[];
  user: UserEntity;
  settings: AppSettingsEntity;
  storage?: {
    engine: 'sqlite';
    schemaVersion: number;
    dbFile: string;
  };
}

export interface ClassifyApiResponse {
  engine: 'LOCAL' | 'GEMINI';
  model?: string;
  result: StructuredClassificationOutput;
  latencyMs: number;
  updatedMessage: MessageEntity | null;
}

export interface ConfirmCalendarResponse {
  deadline: DeadlineEntity;
  event: AcademicEventEntity;
  duplicatePrevented: boolean;
  reminders: ReminderEntity[];
}

export interface AdminStatsResponse {
  messagesCount: number;
  whatsappMessagesCount: number;
  deadlinesCount: number;
  examsCount: number;
  eventsCount: number;
  selectedGroupsCount: number;
  totalGroupsCount: number;
  scheduledRemindersCount: number;
  authUsersCount: number;
  auditLogCount: number;
  aiStatus: AiStatusResponse;
  schemaVersion: number;
}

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

function looksLikeHtml(text: string): boolean {
  const sample = text.trimStart().slice(0, 64).toLowerCase();
  return sample.startsWith('<!doctype') || sample.startsWith('<html') || sample.startsWith('<');
}

async function apiRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const authHeaders: Record<string, string> = {};
  if (inMemoryAuthToken) {
    authHeaders.Authorization = `Bearer ${inMemoryAuthToken}`;
  }
  const res = await fetch(url, {
    ...options,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...authHeaders,
      ...(options?.headers || {}),
    },
  });

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const rawText = await res.text();
  const trimmed = rawText.trim();

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    if (trimmed.length > 0 && !looksLikeHtml(trimmed)) {
      try {
        const payload = JSON.parse(trimmed) as { error?: string };
        if (payload?.error) message = payload.error;
      } catch {
        // keep status message
      }
    } else if (looksLikeHtml(trimmed)) {
      message = `Server returned an HTML page instead of JSON (HTTP ${res.status}) for ${url}. Please refresh or restart the Campus Sync server.`;
    }
    throw new Error(message);
  }

  if (trimmed.length === 0) {
    throw new Error(`Empty response received from ${url}.`);
  }

  if (looksLikeHtml(trimmed) || (contentType.includes('text/html') && !contentType.includes('json'))) {
    throw new Error(
      `API endpoint ${url} returned an HTML page instead of JSON. Ensure the Campus Sync Node server (server.ts / server.js) is running and serving /api routes.`
    );
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new Error(`Invalid JSON response received from ${url}.`);
  }
}

export const CampusSyncRepository = {
  initAndLoad: () => apiRequest<CampusSyncSnapshot>('/api/bootstrap'),

  // Messages
  saveMessage: (msg: MessageEntity) =>
    apiRequest<MessageEntity>(`/api/messages/${encodeURIComponent(msg.id)}`, {
      method: 'PUT',
      body: JSON.stringify(msg),
    }),
  confirmMessageCategory: (id: string, category: MessageCategory) =>
    apiRequest<MessageEntity>(`/api/messages/${encodeURIComponent(id)}/confirm-category`, {
      method: 'POST',
      body: JSON.stringify({ category }),
    }),
  deleteMessage: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/api/messages/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // WhatsApp Groups
  listGroups: () => apiRequest<{ groups: WhatsAppGroupEntity[] }>('/api/groups'),
  saveGroup: (group: WhatsAppGroupEntity) =>
    apiRequest<WhatsAppGroupEntity>(`/api/groups/${encodeURIComponent(group.id)}`, {
      method: 'PUT',
      body: JSON.stringify(group),
    }),
  deleteGroup: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/api/groups/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // Hybrid Classification
  getAiStatus: () => apiRequest<AiStatusResponse>('/api/ai/status'),
  classifyMessage: (payload: {
    text: string;
    messageId?: string;
    groupName?: string;
    referenceTimestamp?: number;
    mode?: 'local' | 'gemini';
  }) =>
    apiRequest<ClassifyApiResponse>('/api/ai/classify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Deadlines, Calendar Confirmation & Reminders
  saveDeadline: (dl: DeadlineEntity) =>
    apiRequest<DeadlineEntity>(`/api/deadlines/${encodeURIComponent(dl.id)}`, {
      method: 'PUT',
      body: JSON.stringify(dl),
    }),
  confirmDeadlineCalendar: (
    deadlineId: string,
    payload: {
      title: string;
      dueDate: string;
      dueTime: string;
      subject: string;
      description: string;
      messageId: string | null;
    }
  ) =>
    apiRequest<ConfirmCalendarResponse>(
      `/api/deadlines/${encodeURIComponent(deadlineId)}/confirm-calendar`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  deleteDeadline: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/api/deadlines/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  listReminders: () => apiRequest<{ reminders: ReminderEntity[] }>('/api/reminders'),
  getDailyDigest: () => apiRequest<DailyDigestPayload>('/api/digest/today'),

  // Exams
  saveExam: (exam: ExamEntity) =>
    apiRequest<ExamEntity>(`/api/exams/${encodeURIComponent(exam.id)}`, {
      method: 'PUT',
      body: JSON.stringify(exam),
    }),
  deleteExam: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/api/exams/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // Events
  saveEvent: (evt: AcademicEventEntity) =>
    apiRequest<AcademicEventEntity>(`/api/events/${encodeURIComponent(evt.id)}`, {
      method: 'PUT',
      body: JSON.stringify(evt),
    }),
  deleteEvent: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/api/events/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // User & Settings
  saveUser: (user: UserEntity) =>
    apiRequest<UserEntity>('/api/user', {
      method: 'PUT',
      body: JSON.stringify(user),
    }),
  saveSettings: (settings: AppSettingsEntity) =>
    apiRequest<AppSettingsEntity>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),

  // Sample data lifecycle
  loadSampleData: () =>
    apiRequest<CampusSyncSnapshot>('/api/sample/load', { method: 'POST' }),
  clearSampleData: () =>
    apiRequest<CampusSyncSnapshot>('/api/sample/clear', { method: 'POST' }),

  // Backup
  exportBackup: () => apiRequest<CampusSyncBackup>('/api/backup'),
  importBackup: (backup: CampusSyncBackup) =>
    apiRequest<CampusSyncSnapshot>('/api/backup', {
      method: 'POST',
      body: JSON.stringify(backup),
    }),

  // Auth & RBAC
  getAuthStatus: () => apiRequest<AuthStatusResponse>('/api/auth/status'),
  getMe: () => apiRequest<{ user: AuthUserPublic }>('/api/auth/me'),
  registerStudent: (payload: {
    email: string;
    password: string;
    displayName: string;
    preferredLanguage: AppLanguage;
  }) =>
    apiRequest<{ user: AuthUserPublic; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  claimAdmin: (payload: {
    email: string;
    password: string;
    displayName: string;
    preferredLanguage: AppLanguage;
    adminPasscode?: string;
  }) =>
    apiRequest<{ user: AuthUserPublic; token: string }>('/api/auth/claim-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    apiRequest<{ user: AuthUserPublic; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Admin endpoints (require admin bearer token)
  listAuditLogs: (limit = 50) =>
    apiRequest<{ logs: AuditLogEntity[] }>(`/api/audit?limit=${encodeURIComponent(String(limit))}`),
  listAdminUsers: () => apiRequest<{ users: AuthUserPublic[] }>('/api/admin/users'),
  updateAdminUserRole: (id: string, role: AuthRole) =>
    apiRequest<{ user: AuthUserPublic }>(`/api/admin/users/${encodeURIComponent(id)}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),
  getAdminStats: () => apiRequest<AdminStatsResponse>('/api/admin/stats'),
};
