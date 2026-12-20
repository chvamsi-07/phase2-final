import {
  AcademicEventEntity,
  DailyDigestPayload,
  DeadlineEntity,
  ExamEntity,
  MessageEntity,
  ReminderEntity,
  ReminderStatus,
  ReminderType,
} from '../types/entities';

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;
export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

export function buildDeadlineDueTimestamp(dueDate: string, dueTime: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return null;
  const safeTime = /^\d{2}:\d{2}$/.test(dueTime) ? dueTime : '09:00';
  const [y, m, d] = dueDate.split('-').map(Number);
  const [hh, mm] = safeTime.split(':').map(Number);
  // Build timestamp in Asia/Kolkata (+05:30) deterministically across server environments
  const iso = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+05:30`;
  const ts = Date.parse(iso);
  return Number.isFinite(ts) ? ts : null;
}

export function buildReminderUniqueKey(deadlineId: string, type: ReminderType): string {
  return `campus_sync_rem_${deadlineId}_${type}`;
}

export function buildDeadlineReminders(
  deadline: DeadlineEntity,
  nowMs: number = Date.now(),
  notificationsEnabled = true
): ReminderEntity[] {
  const dueTs = buildDeadlineDueTimestamp(deadline.dueDate, deadline.dueTime);
  const targets: Array<{ type: ReminderType; offsetMs: number }> = [
    { type: ReminderType.BEFORE_24H, offsetMs: DAY_MS },
    { type: ReminderType.BEFORE_1H, offsetMs: HOUR_MS },
  ];

  return targets.map(({ type, offsetMs }) => {
    const scheduledFor = dueTs !== null ? dueTs - offsetMs : nowMs;
    let status: ReminderStatus;
    if (deadline.isCompleted) {
      status = ReminderStatus.COMPLETED;
    } else if (!notificationsEnabled) {
      status = ReminderStatus.CANCELLED;
    } else if (dueTs === null || scheduledFor <= nowMs) {
      status = ReminderStatus.SKIPPED_PAST;
    } else {
      status = ReminderStatus.SCHEDULED;
    }
    return {
      id: `rem_${deadline.id}_${type.toLowerCase()}`,
      deadlineId: deadline.id,
      reminderType: type,
      scheduledFor,
      uniqueWorkKey: buildReminderUniqueKey(deadline.id, type),
      status,
      updatedAt: nowMs,
    };
  });
}

export function formatIsoDateIST(nowMs: number = Date.now()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: DEFAULT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date(nowMs));
}

export function buildDailyDigest(
  deadlines: DeadlineEntity[],
  exams: ExamEntity[],
  events: AcademicEventEntity[],
  messages: MessageEntity[],
  dateIso: string = formatIsoDateIST()
): DailyDigestPayload {
  const dueToday = deadlines.filter((d) => !d.isCompleted && d.dueDate === dateIso);
  const examsToday = exams.filter((e) => !e.isCompleted && e.examDate === dateIso);
  const eventsToday = events.filter(
    (ev) => !ev.isCompleted && ev.startDate <= dateIso && ev.endDate >= dateIso
  );
  const unreadMessagesCount = messages.filter((m) => !m.isRead).length;

  return {
    date: dateIso,
    timezone: DEFAULT_TIMEZONE,
    deadlines: dueToday,
    exams: examsToday,
    events: eventsToday,
    unreadMessagesCount,
  };
}

export function buildCalendarEventIdForDeadline(deadlineId: string): string {
  return `cal_dl_${deadlineId}`;
}
