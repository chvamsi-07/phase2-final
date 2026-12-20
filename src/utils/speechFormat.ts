import type { TFunction } from 'i18next';
import {
  AcademicEventEntity,
  AppLanguage,
  DeadlineEntity,
  ExamEntity,
  MessageEntity,
} from '../types/entities';
import { formatTime12h, parseLocalDateKey } from './academicLogic';
import { SPEECH_LOCALE_MAP } from './tts';

export function getUiLocale(language: AppLanguage): string {
  return SPEECH_LOCALE_MAP[language] || 'en-IN';
}

export function formatLocalizedShortDate(dateStr: string, language: AppLanguage): string {
  const date = parseLocalDateKey(dateStr);
  return date.toLocaleDateString(getUiLocale(language), { day: 'numeric', month: 'short' });
}

export function formatLocalizedFullDate(date: Date, language: AppLanguage): string {
  return date.toLocaleDateString(getUiLocale(language), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function formatLocalizedTimestamp(ts: number, language: AppLanguage): string {
  return new Date(ts).toLocaleDateString(getUiLocale(language), {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatLocalizedMonthYear(year: number, month: number, language: AppLanguage): string {
  return new Date(year, month, 1).toLocaleDateString(getUiLocale(language), {
    month: 'long',
    year: 'numeric',
  });
}

export function getLocalizedWeekdays(language: AppLanguage): string[] {
  const locale = getUiLocale(language);
  // Jan 4, 2026 is a Sunday
  return Array.from({ length: 7 }, (_, i) =>
    new Date(2026, 0, 4 + i).toLocaleDateString(locale, { weekday: 'short' })
  );
}

export function buildMessageSpeechText(message: MessageEntity): string {
  return `${message.title}. ${message.originalMessage}`.trim();
}

export function buildDeadlineSpeechText(
  deadline: DeadlineEntity,
  t: TFunction,
  language: AppLanguage
): string {
  return t('tts.deadlineSpoken', {
    title: deadline.title,
    subject: deadline.subject || t('common.general'),
    date: formatLocalizedShortDate(deadline.dueDate, language),
    time: formatTime12h(deadline.dueTime),
    description: deadline.description || '',
  }).trim();
}

export function buildExamSpeechText(
  exam: ExamEntity,
  t: TFunction,
  language: AppLanguage
): string {
  return t('tts.examSpoken', {
    title: exam.title,
    subject: exam.subject,
    type: t(`examTypes.${exam.examType}`),
    date: formatLocalizedShortDate(exam.examDate, language),
    start: formatTime12h(exam.startTime),
    end: formatTime12h(exam.endTime),
    venue: exam.venue || t('common.venueTba'),
    instructions: exam.instructions || '',
  }).trim();
}

export function buildEventSpeechText(
  event: AcademicEventEntity,
  t: TFunction,
  language: AppLanguage
): string {
  return t('tts.eventSpoken', {
    type: t(`eventTypes.${event.eventType}`),
    title: event.title,
    date: formatLocalizedShortDate(event.startDate, language),
    description: event.description || '',
  }).trim();
}
