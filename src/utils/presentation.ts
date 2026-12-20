import {
  EventType,
  MessageCategory,
  PriorityLevel,
  SourceType,
} from '../types/entities';
import { DeadlineStatus } from './academicLogic';

export const STUDENT_AVATAR_URL = '/src/assets/images/student_avatar_1797655466400.jpg';

export function categoryTextColor(category: MessageCategory): string {
  switch (category) {
    case MessageCategory.DEADLINE:
      return 'text-rose-700 dark:text-rose-400';
    case MessageCategory.EXAM:
      return 'text-indigo-700 dark:text-indigo-400';
    case MessageCategory.ASSIGNMENT:
      return 'text-amber-700 dark:text-amber-400';
    case MessageCategory.HOLIDAY:
      return 'text-emerald-700 dark:text-emerald-400';
    case MessageCategory.CIRCULAR:
      return 'text-sky-700 dark:text-sky-400';
    case MessageCategory.ANNOUNCEMENT:
      return 'text-slate-600 dark:text-slate-300';
  }
}

export function eventDotColor(type: EventType): string {
  switch (type) {
    case EventType.DEADLINE:
      return 'bg-rose-600 dark:bg-rose-400';
    case EventType.EXAM:
      return 'bg-indigo-600 dark:bg-indigo-400';
    case EventType.ASSIGNMENT:
      return 'bg-amber-600 dark:bg-amber-400';
    case EventType.HOLIDAY:
      return 'bg-emerald-600 dark:bg-emerald-400';
    case EventType.CIRCULAR:
      return 'bg-sky-600 dark:bg-sky-400';
    default:
      return 'bg-slate-500 dark:bg-slate-400';
  }
}

export function priorityTextColor(priority: PriorityLevel): string {
  switch (priority) {
    case PriorityLevel.HIGH:
      return 'text-rose-700 dark:text-rose-400 font-semibold';
    case PriorityLevel.MEDIUM:
      return 'text-amber-700 dark:text-amber-400 font-medium';
    case PriorityLevel.LOW:
      return 'text-slate-500 dark:text-slate-400';
  }
}

export function deadlineStatusColor(status: DeadlineStatus): string {
  switch (status) {
    case 'OVERDUE':
      return 'text-rose-700 dark:text-rose-400 font-semibold';
    case 'DUE_TODAY':
      return 'text-amber-700 dark:text-amber-400 font-semibold';
    case 'DUE_TOMORROW':
      return 'text-amber-600 dark:text-amber-400 font-medium';
    case 'COMPLETED':
      return 'text-emerald-700 dark:text-emerald-400';
    default:
      return 'text-slate-600 dark:text-slate-300';
  }
}

export function sourceLabel(
  source: SourceType,
  manualText: string,
  sampleText: string,
  whatsappText: string
): string {
  if (source === SourceType.MANUAL) return manualText;
  if (source === SourceType.WHATSAPP_NOTIFICATION) return whatsappText;
  return sampleText;
}
