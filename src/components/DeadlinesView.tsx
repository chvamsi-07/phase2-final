import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppLanguage, DeadlineEntity, PreferredSpeechLanguage } from '../types/entities';
import {
  DeadlineFilterMode,
  DeadlineStatus,
  daysRemaining,
  filterAndSortDeadlines,
  formatTime12h,
  getDeadlineStatus,
} from '../utils/academicLogic';
import { deadlineStatusColor, priorityTextColor, sourceLabel } from '../utils/presentation';
import { buildDeadlineSpeechText, formatLocalizedShortDate } from '../utils/speechFormat';
import { SpeakerButton } from './SpeakerButton';

interface DeadlinesViewProps {
  language: AppLanguage;
  voiceOutputEnabled: boolean;
  preferredSpeechLanguage: PreferredSpeechLanguage;
  deadlines: DeadlineEntity[];
  onBackHome: () => void;
  onAddDeadline: () => void;
  onEditDeadline: (dl: DeadlineEntity) => void;
  onDeleteDeadline: (dl: DeadlineEntity) => void;
  onToggleComplete: (dl: DeadlineEntity) => void;
}

export const DeadlinesView: React.FC<DeadlinesViewProps> = ({
  language,
  voiceOutputEnabled,
  preferredSpeechLanguage,
  deadlines,
  onBackHome,
  onAddDeadline,
  onEditDeadline,
  onDeleteDeadline,
  onToggleComplete,
}) => {
  const { t } = useTranslation();
  const [mode, setMode] = useState<DeadlineFilterMode>('PENDING');
  const [searchQuery, setSearchQuery] = useState('');
  const now = new Date();

  const counts = useMemo(() => {
    const overdue = deadlines.filter((d) => getDeadlineStatus(d, now) === 'OVERDUE').length;
    const pending = deadlines.filter((d) => !d.isCompleted).length;
    const completed = deadlines.filter((d) => d.isCompleted).length;
    return { overdue, pending, completed, all: deadlines.length };
  }, [deadlines]);

  const filtered = useMemo(
    () => filterAndSortDeadlines(deadlines, mode, searchQuery, now),
    [deadlines, mode, searchQuery]
  );

  const statusText = (status: DeadlineStatus): string => {
    switch (status) {
      case 'OVERDUE':
        return t('common.overdue');
      case 'DUE_TODAY':
        return t('common.dueToday');
      case 'DUE_TOMORROW':
        return t('common.dueTomorrow');
      case 'COMPLETED':
        return t('common.completed');
      default:
        return t('common.upcoming');
    }
  };

  const formatRelDays = (days: number): string => {
    if (days === 0) return t('common.today');
    if (days === 1) return t('common.tomorrow');
    if (days === -1) return t('common.dayOverdue');
    if (days < -1) return t('common.daysOverdue', { count: Math.abs(days) });
    return t('common.daysLeft', { count: days });
  };

  const tabs: Array<{ id: DeadlineFilterMode; label: string; count: number }> = [
    { id: 'PENDING', label: t('common.pending'), count: counts.pending },
    { id: 'OVERDUE', label: t('common.overdue'), count: counts.overdue },
    { id: 'COMPLETED', label: t('common.completed'), count: counts.completed },
    { id: 'ALL', label: t('common.all'), count: counts.all },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <button
            type="button"
            onClick={onBackHome}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-400 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{t('nav.backToHome')}</span>
          </button>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t('deadlines.title')}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            {t('deadlines.summary', {
              pending: counts.pending,
              overdue: counts.overdue,
              completed: counts.completed,
            })}
          </p>
        </div>

        <button
          type="button"
          onClick={onAddDeadline}
          className="min-h-11 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium flex items-center justify-center gap-2 whitespace-nowrap self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>{t('home.addDeadline')}</span>
        </button>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={t('deadlines.statusFilterLabel')}
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
        >
          {tabs.map((tab) => {
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setMode(tab.id)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {tab.label} · <span className="font-mono tabular-nums">{tab.count}</span>
              </button>
            );
          })}
        </div>

        <div className="relative md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="deadline-search" className="sr-only">
            {t('deadlines.searchLabel')}
          </label>
          <input
            id="deadline-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('deadlines.searchPlaceholder')}
            className="w-full h-11 pl-10 pr-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={t('common.clearSearch')}
              className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Deadline Cards */}
      {filtered.length === 0 ? (
        <div className="p-10 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center">
          <p className="text-base font-semibold text-slate-800 dark:text-slate-100">
            {t('deadlines.emptyTitle')}
          </p>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            {t('deadlines.emptyDesc')}
          </p>
          <button
            type="button"
            onClick={onAddDeadline}
            className="mt-4 min-h-10 px-4 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 cursor-pointer"
          >
            {t('home.addDeadline')}
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {filtered.map((dl) => {
            const status = getDeadlineStatus(dl, now);
            const days = daysRemaining(dl.dueDate, now);
            return (
              <div
                key={dl.id}
                className={`p-4 sm:p-5 flex items-start gap-2.5 sm:gap-3.5 transition-colors ${
                  status === 'OVERDUE'
                    ? 'bg-rose-50/40 dark:bg-rose-950/15'
                    : status === 'DUE_TODAY'
                    ? 'bg-amber-50/35 dark:bg-amber-950/15'
                    : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onToggleComplete(dl)}
                  aria-label={
                    dl.isCompleted
                      ? t('deadlines.markPendingAria', { title: dl.title })
                      : t('deadlines.markCompletedAria', { title: dl.title })
                  }
                  className="mt-0.5 w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                >
                  {dl.isCompleted ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Circle className="w-5 h-5 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400" />
                  )}
                </button>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h2
                        className={`text-base font-semibold leading-snug break-words ${
                          dl.isCompleted
                            ? 'line-through text-slate-500 dark:text-slate-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {dl.title}
                      </h2>
                      <span className={`inline-block mt-0.5 text-xs font-mono tabular-nums ${deadlineStatusColor(status)}`}>
                        {statusText(status)}
                        {!dl.isCompleted && status !== 'DUE_TODAY' && status !== 'DUE_TOMORROW'
                          ? ` · ${formatRelDays(days)}`
                          : ''}
                      </span>
                    </div>
                    <SpeakerButton
                      id={`dl-${dl.id}`}
                      text={buildDeadlineSpeechText(dl, t, language)}
                      labelTitle={dl.title}
                      voiceEnabled={voiceOutputEnabled}
                      preferredSpeechLanguage={preferredSpeechLanguage}
                      uiLanguage={language}
                    />
                  </div>

                  {dl.description && (
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed break-words">
                      {dl.description}
                    </p>
                  )}

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 min-w-0">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {dl.subject || t('common.general')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {t('deadlines.atTime', {
                          date: formatLocalizedShortDate(dl.dueDate, language),
                          time: formatTime12h(dl.dueTime),
                        })}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={priorityTextColor(dl.priority)}>
                        {t(`priorities.${dl.priority === 'HIGH' ? 'highPriority' : dl.priority === 'MEDIUM' ? 'mediumPriority' : 'lowPriority'}`)}
                      </span>
                      {dl.groupName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{dl.groupName}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>
                        {sourceLabel(
                          dl.sourceType,
                          t('sources.MANUAL'),
                          t('sources.SAMPLE'),
                          t('sources.WHATSAPP_NOTIFICATION')
                        )}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditDeadline(dl)}
                        aria-label={t('deadlines.editAria', { title: dl.title })}
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-indigo-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteDeadline(dl)}
                        aria-label={t('deadlines.deleteAria', { title: dl.title })}
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
