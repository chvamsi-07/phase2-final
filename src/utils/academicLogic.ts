import {
  AcademicEventEntity,
  AppLanguage,
  DeadlineEntity,
  ExamEntity,
  MessageCategory,
  MessageEntity,
  PriorityLevel,
} from '../types/entities';
import { STRINGS } from './i18n';

export type MessageSortOrder = 'NEWEST' | 'OLDEST' | 'PRIORITY';
export type DeadlineFilterMode = 'PENDING' | 'OVERDUE' | 'COMPLETED' | 'ALL';
export type DeadlineStatus = 'OVERDUE' | 'DUE_TODAY' | 'DUE_TOMORROW' | 'UPCOMING' | 'COMPLETED';

export interface MessageFilterOptions {
  categories: MessageCategory[];
  searchQuery: string;
  unreadOnly: boolean;
  favouritesOnly: boolean;
  sortOrder: MessageSortOrder;
}

export interface DashboardStats {
  pendingDeadlines: number;
  overdueDeadlines: number;
  upcomingExams: number;
  assignmentsCount: number;
  unreadMessages: number;
  totalMessages: number;
}

const PRIORITY_WEIGHT: Record<PriorityLevel, number> = {
  [PriorityLevel.HIGH]: 3,
  [PriorityLevel.MEDIUM]: 2,
  [PriorityLevel.LOW]: 1,
};

/** Returns YYYY-MM-DD in local time for a given Date. */
export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Parses YYYY-MM-DD safely at local midnight without UTC drift. */
export function parseLocalDateKey(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map((n) => Number.parseInt(n, 10));
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

/** Returns integer days remaining from `now` local midnight to `targetDateStr` local midnight. */
export function daysRemaining(targetDateStr: string, now: Date = new Date()): number {
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const target = parseLocalDateKey(targetDateStr);
  const diffMs = target.getTime() - startToday.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function getDeadlineStatus(
  deadline: Pick<DeadlineEntity, 'dueDate' | 'isCompleted'>,
  now: Date = new Date()
): DeadlineStatus {
  if (deadline.isCompleted) {
    return 'COMPLETED';
  }
  const days = daysRemaining(deadline.dueDate, now);
  if (days < 0) return 'OVERDUE';
  if (days === 0) return 'DUE_TODAY';
  if (days === 1) return 'DUE_TOMORROW';
  return 'UPCOMING';
}

export function formatRelativeDays(days: number): string {
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return '1 day overdue';
  if (days < -1) return `${Math.abs(days)} days overdue`;
  return `${days} days left`;
}

export function formatShortDate(dateStr: string): string {
  const date = parseLocalDateKey(dateStr);
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function formatFullDate(date: Date): string {
  return date.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function formatMessageTimestamp(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatTime12h(time24: string): string {
  if (!time24 || !time24.includes(':')) return time24;
  const [hStr, mStr] = time24.split(':');
  const h = Number.parseInt(hStr, 10);
  const m = Number.parseInt(mStr, 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return time24;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

export function getGreetingByHour(hour: number, language: AppLanguage = AppLanguage.EN): string {
  const bundle = STRINGS[language];
  if (hour < 12) return bundle.greetingMorning;
  if (hour < 17) return bundle.greetingAfternoon;
  return bundle.greetingEvening;
}

export function filterAndSortMessages(
  messages: MessageEntity[],
  filters: MessageFilterOptions
): MessageEntity[] {
  const query = filters.searchQuery.trim().toLowerCase();

  const filtered = messages.filter((msg) => {
    if (filters.categories.length > 0 && !filters.categories.includes(msg.category)) {
      return false;
    }
    if (filters.unreadOnly && msg.isRead) {
      return false;
    }
    if (filters.favouritesOnly && !msg.isFavourite) {
      return false;
    }
    if (query) {
      const hay = `${msg.title} ${msg.originalMessage} ${msg.groupName} ${msg.senderName} ${msg.notes}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    if (filters.sortOrder === 'OLDEST') {
      return a.receivedTimestamp - b.receivedTimestamp;
    }
    if (filters.sortOrder === 'PRIORITY') {
      const diff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (diff !== 0) return diff;
      return b.receivedTimestamp - a.receivedTimestamp;
    }
    return b.receivedTimestamp - a.receivedTimestamp;
  });
}

export function filterAndSortDeadlines(
  deadlines: DeadlineEntity[],
  mode: DeadlineFilterMode,
  searchQuery: string,
  now: Date = new Date()
): DeadlineEntity[] {
  const query = searchQuery.trim().toLowerCase();

  const filtered = deadlines.filter((d) => {
    const status = getDeadlineStatus(d, now);
    if (mode === 'PENDING' && d.isCompleted) return false;
    if (mode === 'COMPLETED' && !d.isCompleted) return false;
    if (mode === 'OVERDUE' && status !== 'OVERDUE') return false;

    if (query) {
      const hay = `${d.title} ${d.description} ${d.subject} ${d.groupName}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
    const dateCompare = a.dueDate.localeCompare(b.dueDate);
    if (dateCompare !== 0) return dateCompare;
    return a.dueTime.localeCompare(b.dueTime);
  });
}

export function computeDashboardStats(
  messages: MessageEntity[],
  deadlines: DeadlineEntity[],
  exams: ExamEntity[],
  now: Date = new Date()
): DashboardStats {
  const pendingDeadlines = deadlines.filter((d) => !d.isCompleted).length;
  const overdueDeadlines = deadlines.filter((d) => getDeadlineStatus(d, now) === 'OVERDUE').length;
  const upcomingExams = exams.filter((e) => !e.isCompleted && daysRemaining(e.examDate, now) >= 0).length;
  const assignmentsCount = messages.filter((m) => m.category === MessageCategory.ASSIGNMENT).length;
  const unreadMessages = messages.filter((m) => !m.isRead).length;

  return {
    pendingDeadlines,
    overdueDeadlines,
    upcomingExams,
    assignmentsCount,
    unreadMessages,
    totalMessages: messages.length,
  };
}

export interface CalendarCell {
  dateKey: string;
  day: number;
  inCurrentMonth: boolean;
}

/** Builds a 6-week (42 cell) Sunday-first calendar grid for a given year and 0-indexed month. */
export function buildCalendarMonthGrid(year: number, month: number): CalendarCell[] {
  const firstDay = new Date(year, month, 1);
  const startWeekday = firstDay.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const cells: CalendarCell[] = [];

  for (let i = startWeekday - 1; i >= 0; i--) {
    const day = daysInPrevMonth - i;
    const d = new Date(year, month - 1, day);
    cells.push({ dateKey: toLocalDateKey(d), day, inCurrentMonth: false });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, month, day);
    cells.push({ dateKey: toLocalDateKey(d), day, inCurrentMonth: true });
  }

  let nextDay = 1;
  while (cells.length < 42) {
    const d = new Date(year, month + 1, nextDay);
    cells.push({ dateKey: toLocalDateKey(d), day: nextDay, inCurrentMonth: false });
    nextDay++;
  }

  return cells;
}

/** Generates a valid RFC 5545 .ics calendar export string for optional device calendar import. */
export function buildIcsEventContent(event: AcademicEventEntity): string {
  const formatIcsDate = (dateStr: string) => dateStr.replaceAll('-', '');
  const endDateObj = parseLocalDateKey(event.endDate || event.startDate);
  endDateObj.setDate(endDateObj.getDate() + 1);
  const dtEnd = toLocalDateKey(endDateObj).replaceAll('-', '');
  const dtStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const escape = (val: string) =>
    val.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Campus Sync//Student Dashboard//EN',
    'BEGIN:VEVENT',
    `UID:${event.id}@campussync.local`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;VALUE=DATE:${formatIcsDate(event.startDate)}`,
    `DTEND;VALUE=DATE:${dtEnd}`,
    `SUMMARY:${escape(event.title)}`,
    `DESCRIPTION:${escape(event.description || `${event.eventType} recorded in Campus Sync`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}
