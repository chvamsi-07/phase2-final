import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Download,
  Edit3,
  Plus,
  Trash2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  AcademicEventEntity,
  AppLanguage,
  DeadlineEntity,
  EventType,
  ExamEntity,
  PreferredSpeechLanguage,
} from '../types/entities';
import {
  buildCalendarMonthGrid,
  buildIcsEventContent,
  formatTime12h,
  toLocalDateKey,
} from '../utils/academicLogic';
import { eventDotColor } from '../utils/presentation';
import {
  buildDeadlineSpeechText,
  buildEventSpeechText,
  buildExamSpeechText,
  formatLocalizedMonthYear,
  formatLocalizedShortDate,
  getLocalizedWeekdays,
} from '../utils/speechFormat';
import { ConfirmDialog } from './ConfirmDialog';
import { SpeakerButton } from './SpeakerButton';

interface UnifiedCalendarItem {
  id: string;
  title: string;
  subtitle: string;
  spokenText: string;
  dateKey: string;
  eventType: EventType;
  origin: 'EVENT' | 'DEADLINE' | 'EXAM';
  isCompleted?: boolean;
  rawEvent?: AcademicEventEntity;
}

interface CalendarViewProps {
  language: AppLanguage;
  voiceOutputEnabled: boolean;
  preferredSpeechLanguage: PreferredSpeechLanguage;
  events: AcademicEventEntity[];
  deadlines: DeadlineEntity[];
  exams: ExamEntity[];
  onAddEvent: (defaultDate: string) => void;
  onEditEvent: (evt: AcademicEventEntity) => void;
  onDeleteEvent: (evt: AcademicEventEntity) => void;
  onToggleEventComplete: (evt: AcademicEventEntity) => void;
  onNotify: (msg: string) => void;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  language,
  voiceOutputEnabled,
  preferredSpeechLanguage,
  events,
  deadlines,
  exams,
  onAddEvent,
  onEditEvent,
  onDeleteEvent,
  onToggleEventComplete,
  onNotify,
}) => {
  const { t } = useTranslation();
  const today = new Date();
  const todayKey = toLocalDateKey(today);

  const [cursorYear, setCursorYear] = useState(today.getFullYear());
  const [cursorMonth, setCursorMonth] = useState(today.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [exportCandidate, setExportCandidate] = useState<AcademicEventEntity | null>(null);

  const grid = useMemo(
    () => buildCalendarMonthGrid(cursorYear, cursorMonth),
    [cursorYear, cursorMonth]
  );

  const weekdays = useMemo(() => getLocalizedWeekdays(language), [language]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, UnifiedCalendarItem[]>();
    const push = (key: string, item: UnifiedCalendarItem) => {
      const list = map.get(key) || [];
      list.push(item);
      map.set(key, list);
    };

    for (const evt of events) {
      push(evt.startDate, {
        id: evt.id,
        title: evt.title,
        subtitle: evt.description || t(`eventTypes.${evt.eventType}`),
        spokenText: buildEventSpeechText(evt, t, language),
        dateKey: evt.startDate,
        eventType: evt.eventType,
        origin: 'EVENT',
        isCompleted: evt.isCompleted,
        rawEvent: evt,
      });
    }

    for (const dl of deadlines) {
      push(dl.dueDate, {
        id: `dl_${dl.id}`,
        title: dl.title,
        subtitle: `${dl.subject || t('eventTypes.DEADLINE')} · ${t('calendar.dueAt', { time: formatTime12h(dl.dueTime) })}`,
        spokenText: buildDeadlineSpeechText(dl, t, language),
        dateKey: dl.dueDate,
        eventType: EventType.DEADLINE,
        origin: 'DEADLINE',
        isCompleted: dl.isCompleted,
      });
    }

    for (const ex of exams) {
      push(ex.examDate, {
        id: `ex_${ex.id}`,
        title: ex.title,
        subtitle: `${formatTime12h(ex.startTime)} – ${formatTime12h(ex.endTime)} · ${ex.venue || t('common.venueTba')}`,
        spokenText: buildExamSpeechText(ex, t, language),
        dateKey: ex.examDate,
        eventType: EventType.EXAM,
        origin: 'EXAM',
        isCompleted: ex.isCompleted,
      });
    }

    return map;
  }, [events, deadlines, exams, t, language]);

  const selectedItems = itemsByDate.get(selectedDateKey) || [];

  const upcomingMonthItems = useMemo(() => {
    const all: UnifiedCalendarItem[] = [];
    itemsByDate.forEach((list) => all.push(...list));
    return all
      .filter((item) => item.dateKey >= todayKey)
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      .slice(0, 6);
  }, [itemsByDate, todayKey]);

  const monthLabel = formatLocalizedMonthYear(cursorYear, cursorMonth, language);

  const shiftMonth = (delta: number) => {
    const next = new Date(cursorYear, cursorMonth + delta, 1);
    setCursorYear(next.getFullYear());
    setCursorMonth(next.getMonth());
  };

  const confirmExportIcs = () => {
    if (!exportCandidate) return;
    const content = buildIcsEventContent(exportCandidate);
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${exportCandidate.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExportCandidate(null);
    onNotify(t('toasts.icsExported'));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t('calendar.title')}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t('calendar.subtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onAddEvent(selectedDateKey)}
          className="min-h-11 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium flex items-center justify-center gap-2 whitespace-nowrap self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>{t('calendar.addEvent')}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Monthly Calendar Grid */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-5">
            <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white truncate">
              {monthLabel}
            </h2>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setCursorYear(today.getFullYear());
                  setCursorMonth(today.getMonth());
                  setSelectedDateKey(todayKey);
                }}
                className="min-h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {t('common.today')}
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label={t('calendar.previousMonth')}
                className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label={t('calendar.nextMonth')}
                className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 mb-2">
            {weekdays.map((day, idx) => (
              <div
                key={`${day}-${idx}`}
                className="text-center text-[10px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 py-1 truncate"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {grid.map((cell) => {
              const items = itemsByDate.get(cell.dateKey) || [];
              const isSelected = cell.dateKey === selectedDateKey;
              const isToday = cell.dateKey === todayKey;
              const distinctTypes = Array.from(new Set(items.map((i) => i.eventType))).slice(0, 3);

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => setSelectedDateKey(cell.dateKey)}
                  aria-label={
                    items.length
                      ? t('calendar.dateWithEventsAria', {
                          date: formatLocalizedShortDate(cell.dateKey, language),
                          count: items.length,
                        })
                      : formatLocalizedShortDate(cell.dateKey, language)
                  }
                  aria-pressed={isSelected}
                  className={`h-11 sm:h-12 w-full max-w-[52px] mx-auto rounded-xl flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-600 text-white'
                      : isToday
                      ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 font-semibold'
                      : cell.inCurrentMonth
                      ? 'text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                      : 'text-slate-400 dark:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <span className="font-mono text-xs sm:text-sm tabular-nums leading-none">
                    {cell.day}
                  </span>
                  <span className="h-1.5 flex items-center justify-center gap-0.5">
                    {distinctTypes.map((type) => (
                      <span
                        key={type}
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSelected ? 'bg-white' : eventDotColor(type)
                        }`}
                      />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Quiet legend */}
          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-slate-500 dark:text-slate-400">
            {[EventType.DEADLINE, EventType.EXAM, EventType.HOLIDAY, EventType.ANNOUNCEMENT].map(
              (type) => (
                <span key={type} className="flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${eventDotColor(type)}`} />
                  <span>{t(`eventTypes.${type}`)}</span>
                </span>
              )
            )}
          </div>
        </section>

        {/* Right Column: Selected Date Agenda + Upcoming */}
        <div className="lg:col-span-5 space-y-6 min-w-0">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {formatLocalizedShortDate(selectedDateKey, language)}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {selectedItems.length === 1
                    ? t('calendar.itemsScheduledOne')
                    : t('calendar.itemsScheduledMany', { count: selectedItems.length })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onAddEvent(selectedDateKey)}
                className="min-h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                + {t('common.add')}
              </button>
            </div>

            {selectedItems.length === 0 ? (
              <div className="py-6 text-center">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {t('calendar.nothingScheduled')}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {t('calendar.nothingScheduledDesc')}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {selectedItems.map((item) => (
                  <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-start gap-2.5">
                    {item.origin === 'EVENT' && item.rawEvent ? (
                      <button
                        type="button"
                        onClick={() => onToggleEventComplete(item.rawEvent!)}
                        aria-label={t('calendar.toggleEventAria', { title: item.title })}
                        className="mt-0.5 shrink-0 cursor-pointer"
                      >
                        {item.isCompleted ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-400 hover:text-indigo-600" />
                        )}
                      </button>
                    ) : (
                      <span
                        className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${eventDotColor(
                          item.eventType
                        )}`}
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`text-sm font-semibold leading-snug break-words min-w-0 flex-1 ${
                            item.isCompleted
                              ? 'line-through text-slate-500 dark:text-slate-400'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {item.title}
                        </p>
                        <SpeakerButton
                          id={`cal-${item.id}`}
                          text={item.spokenText}
                          labelTitle={item.title}
                          voiceEnabled={voiceOutputEnabled}
                          preferredSpeechLanguage={preferredSpeechLanguage}
                          uiLanguage={language}
                        />
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 break-words">
                        {t(`eventTypes.${item.eventType}`)} · {item.subtitle}
                      </p>
                      {item.origin === 'EVENT' && item.rawEvent && (
                        <div className="mt-1.5 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setExportCandidate(item.rawEvent!)}
                            aria-label={t('calendar.exportAria', { title: item.title })}
                            title={t('calendar.exportTooltip')}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditEvent(item.rawEvent!)}
                            aria-label={t('deadlines.editAria', { title: item.title })}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteEvent(item.rawEvent!)}
                            aria-label={t('deadlines.deleteAria', { title: item.title })}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-3">
              {t('calendar.upcomingEvents')}
            </h2>
            {upcomingMonthItems.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('calendar.noUpcomingEvents')}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {upcomingMonthItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedDateKey(item.dateKey)}
                    className="w-full text-left py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 hover:opacity-80 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {t(`eventTypes.${item.eventType}`)}
                      </p>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                      {formatLocalizedShortDate(item.dateKey, language)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(exportCandidate)}
        title={t('calendar.exportTitle')}
        description={
          exportCandidate
            ? t('calendar.exportDesc', { title: exportCandidate.title })
            : ''
        }
        confirmLabel={t('calendar.exportConfirm')}
        cancelLabel={t('common.cancel')}
        onConfirm={confirmExportIcs}
        onCancel={() => setExportCandidate(null)}
      />
    </div>
  );
};
