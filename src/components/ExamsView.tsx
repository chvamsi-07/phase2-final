import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Edit3,
  GraduationCap,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppLanguage, ExamEntity, PreferredSpeechLanguage } from '../types/entities';
import { daysRemaining, formatTime12h } from '../utils/academicLogic';
import { sourceLabel } from '../utils/presentation';
import { buildExamSpeechText, formatLocalizedShortDate } from '../utils/speechFormat';
import { SpeakerButton } from './SpeakerButton';

interface ExamsViewProps {
  language: AppLanguage;
  voiceOutputEnabled: boolean;
  preferredSpeechLanguage: PreferredSpeechLanguage;
  exams: ExamEntity[];
  onAddExam: () => void;
  onEditExam: (exam: ExamEntity) => void;
  onDeleteExam: (exam: ExamEntity) => void;
  onToggleComplete: (exam: ExamEntity) => void;
}

export const ExamsView: React.FC<ExamsViewProps> = ({
  language,
  voiceOutputEnabled,
  preferredSpeechLanguage,
  exams,
  onAddExam,
  onEditExam,
  onDeleteExam,
  onToggleComplete,
}) => {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'UPCOMING' | 'COMPLETED'>('UPCOMING');
  const now = new Date();

  const { upcoming, completed } = useMemo(() => {
    const up = exams
      .filter((e) => !e.isCompleted)
      .sort((a, b) => a.examDate.localeCompare(b.examDate) || a.startTime.localeCompare(b.startTime));
    const done = exams
      .filter((e) => e.isCompleted)
      .sort((a, b) => b.examDate.localeCompare(a.examDate));
    return { upcoming: up, completed: done };
  }, [exams]);

  const nextThree = upcoming.filter((e) => daysRemaining(e.examDate, now) >= 0).slice(0, 3);
  const visible = tab === 'UPCOMING' ? upcoming : completed;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t('exams.title')}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            {t('exams.summary', { upcoming: upcoming.length, completed: completed.length })}
          </p>
        </div>
        <button
          type="button"
          onClick={onAddExam}
          className="min-h-11 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium flex items-center justify-center gap-2 whitespace-nowrap self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>{t('exams.addExam')}</span>
        </button>
      </div>

      {/* Countdown Spotlight (Next 3 Exams) */}
      {nextThree.length > 0 && (
        <section aria-label={t('exams.countdownHeading')}>
          <h2 className="text-sm font-semibold text-slate-600 dark:text-slate-300 mb-3">
            {t('exams.countdownHeading')}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {nextThree.map((exam, idx) => {
              const days = daysRemaining(exam.examDate, now);
              return (
                <div
                  key={exam.id}
                  className={`p-5 rounded-2xl border ${
                    idx === 0
                      ? 'bg-indigo-600 text-white border-indigo-600 dark:bg-indigo-700 dark:border-indigo-700'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className={`text-xs font-medium ${
                        idx === 0 ? 'text-indigo-100' : 'text-indigo-700 dark:text-indigo-400'
                      }`}
                    >
                      {t(`examTypes.${exam.examType}`)}
                    </span>
                    <span
                      className={`font-mono text-3xl font-bold tabular-nums leading-none ${
                        idx === 0 ? 'text-white' : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {days}
                    </span>
                  </div>
                  <p
                    className={`mt-1 text-right text-[11px] ${
                      idx === 0 ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {days === 0
                      ? t('common.today')
                      : days === 1
                      ? t('common.dayRemaining')
                      : t('common.daysRemaining')}
                  </p>
                  <div className="mt-3 flex items-start justify-between gap-2">
                    <h3 className="text-base font-semibold leading-snug break-words min-w-0 flex-1">
                      {exam.title}
                    </h3>
                    <SpeakerButton
                      id={`exam-spot-${exam.id}`}
                      text={buildExamSpeechText(exam, t, language)}
                      labelTitle={exam.title}
                      voiceEnabled={voiceOutputEnabled}
                      preferredSpeechLanguage={preferredSpeechLanguage}
                      uiLanguage={language}
                      className={idx === 0 ? '[&_button]:text-indigo-100 [&_button]:hover:bg-white/15 [&_button]:hover:text-white' : ''}
                    />
                  </div>
                  <p
                    className={`mt-1 text-xs ${
                      idx === 0 ? 'text-indigo-100' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {exam.subject}
                  </p>
                  <p
                    className={`mt-3 pt-3 border-t text-xs font-mono tabular-nums ${
                      idx === 0
                        ? 'border-white/20 text-indigo-50'
                        : 'border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {formatLocalizedShortDate(exam.examDate, language)} · {formatTime12h(exam.startTime)}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Upcoming / Completed Tabs */}
      <div role="tablist" aria-label={t('exams.statusLabel')} className="flex items-center gap-2">
        <button
          role="tab"
          type="button"
          aria-selected={tab === 'UPCOMING'}
          onClick={() => setTab('UPCOMING')}
          className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
            tab === 'UPCOMING'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
          }`}
        >
          {t('common.upcoming')} · <span className="font-mono tabular-nums">{upcoming.length}</span>
        </button>
        <button
          role="tab"
          type="button"
          aria-selected={tab === 'COMPLETED'}
          onClick={() => setTab('COMPLETED')}
          className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
            tab === 'COMPLETED'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
          }`}
        >
          {t('common.completed')} · <span className="font-mono tabular-nums">{completed.length}</span>
        </button>
      </div>

      {/* Exam List */}
      {visible.length === 0 ? (
        <div className="p-10 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center">
          <GraduationCap className="w-8 h-8 mx-auto text-slate-400" strokeWidth={1.5} />
          <p className="mt-3 text-base font-semibold text-slate-800 dark:text-slate-100">
            {tab === 'UPCOMING' ? t('exams.emptyUpcomingTitle') : t('exams.emptyCompletedTitle')}
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t('exams.emptyDesc')}
          </p>
          {tab === 'UPCOMING' && (
            <button
              type="button"
              onClick={onAddExam}
              className="mt-4 min-h-10 px-4 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 cursor-pointer"
            >
              {t('exams.addExam')}
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {visible.map((exam) => {
            const days = daysRemaining(exam.examDate, now);
            return (
              <div key={exam.id} className="p-4 sm:p-5 flex items-start gap-2.5 sm:gap-3.5">
                <button
                  type="button"
                  onClick={() => onToggleComplete(exam)}
                  aria-label={
                    exam.isCompleted
                      ? t('exams.markUpcomingAria', { title: exam.title })
                      : t('exams.markCompletedAria', { title: exam.title })
                  }
                  className="mt-0.5 w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                >
                  {exam.isCompleted ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Circle className="w-5 h-5 text-slate-400 hover:text-indigo-600" />
                  )}
                </button>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h3
                        className={`text-base font-semibold leading-snug break-words ${
                          exam.isCompleted
                            ? 'line-through text-slate-500 dark:text-slate-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {exam.title}
                      </h3>
                      {!exam.isCompleted && (
                        <span className="inline-block mt-0.5 font-mono text-xs tabular-nums font-medium text-indigo-700 dark:text-indigo-400">
                          {days === 0
                            ? t('common.today')
                            : days === 1
                            ? t('common.dayLeft')
                            : days < 0
                            ? t('common.daysAgo', { count: Math.abs(days) })
                            : t('common.daysLeft', { count: days })}
                        </span>
                      )}
                    </div>
                    <SpeakerButton
                      id={`exam-list-${exam.id}`}
                      text={buildExamSpeechText(exam, t, language)}
                      labelTitle={exam.title}
                      voiceEnabled={voiceOutputEnabled}
                      preferredSpeechLanguage={preferredSpeechLanguage}
                      uiLanguage={language}
                    />
                  </div>

                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {exam.subject}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{t(`examTypes.${exam.examType}`)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatLocalizedShortDate(exam.examDate, language)} ({formatTime12h(exam.startTime)} –{' '}
                      {formatTime12h(exam.endTime)})
                    </span>
                    {exam.venue && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 shrink-0" />
                          {exam.venue}
                        </span>
                      </>
                    )}
                  </p>

                  {exam.instructions && (
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed break-words">
                      {exam.instructions}
                    </p>
                  )}

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {exam.groupName || t('common.personal')} ·{' '}
                      {sourceLabel(
                        exam.sourceType,
                        t('sources.MANUAL'),
                        t('sources.SAMPLE'),
                        t('sources.WHATSAPP_NOTIFICATION')
                      )}
                    </p>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditExam(exam)}
                        aria-label={t('exams.editAria', { title: exam.title })}
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-indigo-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteExam(exam)}
                        aria-label={t('exams.deleteAria', { title: exam.title })}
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
