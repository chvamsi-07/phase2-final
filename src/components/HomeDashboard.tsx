import React, { useState } from 'react';
import {
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  Clock,
  GraduationCap,
  Inbox,
  Plus,
  Star,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  AppLanguage,
  DeadlineEntity,
  ExamEntity,
  MessageCategory,
  MessageEntity,
  NavDestination,
  PreferredSpeechLanguage,
  UserEntity,
} from '../types/entities';
import {
  computeDashboardStats,
  daysRemaining,
  getDeadlineStatus,
} from '../utils/academicLogic';
import {
  STUDENT_AVATAR_URL,
  categoryTextColor,
  deadlineStatusColor,
  priorityTextColor,
  sourceLabel,
} from '../utils/presentation';
import {
  buildDeadlineSpeechText,
  buildExamSpeechText,
  buildMessageSpeechText,
  formatLocalizedFullDate,
  formatLocalizedShortDate,
  formatLocalizedTimestamp,
} from '../utils/speechFormat';
import { SpeakerButton } from './SpeakerButton';

interface HomeDashboardProps {
  user: UserEntity;
  language: AppLanguage;
  voiceOutputEnabled: boolean;
  preferredSpeechLanguage: PreferredSpeechLanguage;
  messages: MessageEntity[];
  deadlines: DeadlineEntity[];
  exams: ExamEntity[];
  onNavigate: (tab: NavDestination, options?: { category?: MessageCategory }) => void;
  onAddMessage: () => void;
  onAddDeadline: () => void;
  onAddExam: () => void;
  onOpenMessage: (msg: MessageEntity) => void;
  onToggleDeadlineComplete: (dl: DeadlineEntity) => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  user,
  language,
  voiceOutputEnabled,
  preferredSpeechLanguage,
  messages,
  deadlines,
  exams,
  onNavigate,
  onAddMessage,
  onAddDeadline,
  onAddExam,
  onOpenMessage,
  onToggleDeadlineComplete,
}) => {
  const { t } = useTranslation();
  const [avatarFailed, setAvatarFailed] = useState(false);
  const now = new Date();
  const stats = computeDashboardStats(messages, deadlines, exams, now);

  const upcomingDeadlines = deadlines
    .filter((d) => !d.isCompleted)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.dueTime.localeCompare(b.dueTime))
    .slice(0, 4);

  const nextThreeExams = exams
    .filter((e) => !e.isCompleted && daysRemaining(e.examDate, now) >= 0)
    .sort((a, b) => a.examDate.localeCompare(b.examDate) || a.startTime.localeCompare(b.startTime))
    .slice(0, 3);

  const recentMessages = [...messages]
    .sort((a, b) => b.receivedTimestamp - a.receivedTimestamp)
    .slice(0, 4);

  const hour = now.getHours();
  const greeting =
    hour < 12
      ? t('home.greetingMorning')
      : hour < 17
      ? t('home.greetingAfternoon')
      : t('home.greetingEvening');

  const formatRelDays = (days: number): string => {
    if (days === 0) return t('common.today');
    if (days === 1) return t('common.tomorrow');
    if (days === -1) return t('common.dayOverdue');
    if (days < -1) return t('common.daysOverdue', { count: Math.abs(days) });
    return t('common.daysLeft', { count: days });
  };

  const initials = user.studentName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="space-y-8">
      {/* Welcome Section */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {formatLocalizedFullDate(now, language)}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white leading-snug">
            {greeting}, {user.studentName.split(' ')[0]}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
            {t('home.productivityNote')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate(NavDestination.SETTINGS)}
          aria-label={t('home.openProfile', { name: user.studentName })}
          className="flex items-center gap-3 self-start sm:self-center p-1.5 pr-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors shrink-0 cursor-pointer max-w-full"
        >
          {!avatarFailed ? (
            <img
              src={STUDENT_AVATAR_URL}
              alt={user.studentName}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-11 h-11 rounded-xl object-cover shrink-0 bg-slate-200 dark:bg-slate-800"
            />
          ) : (
            <div className="w-11 h-11 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 flex items-center justify-center font-semibold text-sm shrink-0">
              {initials || 'CS'}
            </div>
          )}
          <div className="text-left min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate max-w-[160px]">
              {user.studentName}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
              {user.role}
            </p>
          </div>
        </button>
      </section>

      {/* Quick Actions */}
      <section aria-label={t('home.quickActions')} className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={onAddMessage}
          className="min-h-12 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer text-center"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span className="leading-tight break-words min-w-0">{t('home.addMessage')}</span>
        </button>
        <button
          type="button"
          onClick={onAddDeadline}
          className="min-h-12 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer text-center"
        >
          <Clock className="w-4 h-4 shrink-0 text-slate-500 dark:text-slate-400" />
          <span className="leading-tight break-words min-w-0">{t('home.addDeadline')}</span>
        </button>
        <button
          type="button"
          onClick={onAddExam}
          className="min-h-12 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer text-center"
        >
          <CalendarPlus className="w-4 h-4 shrink-0 text-slate-500 dark:text-slate-400" />
          <span className="leading-tight break-words min-w-0">{t('home.addExam')}</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate(NavDestination.INBOX)}
          className="min-h-12 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer text-center"
        >
          <Inbox className="w-4 h-4 shrink-0 text-slate-500 dark:text-slate-400" />
          <span className="leading-tight break-words min-w-0">{t('home.openInbox')}</span>
        </button>
      </section>

      {/* Academic Overview — 4 Live DB KPIs */}
      <section aria-label={t('home.overviewLabel')} className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate(NavDestination.DEADLINES)}
          className="text-left p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors cursor-pointer min-w-0"
        >
          <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 leading-snug">
            {t('home.pendingDeadlines')}
          </span>
          <span className="mt-2 block font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {stats.pendingDeadlines}
          </span>
          <span className="mt-1.5 block text-xs text-slate-500 dark:text-slate-400">
            {stats.overdueDeadlines > 0 ? (
              <span className="text-rose-700 dark:text-rose-400 font-medium">
                {t('home.overdueCount', { count: stats.overdueDeadlines })}
              </span>
            ) : (
              t('common.allOnTrack')
            )}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(NavDestination.EXAMS)}
          className="text-left p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors cursor-pointer min-w-0"
        >
          <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 leading-snug">
            {t('home.upcomingExams')}
          </span>
          <span className="mt-2 block font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {stats.upcomingExams}
          </span>
          <span className="mt-1.5 block text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {nextThreeExams[0]
              ? t('common.nextInDays', { count: daysRemaining(nextThreeExams[0].examDate, now) })
              : t('common.noneScheduled')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(NavDestination.INBOX, { category: MessageCategory.ASSIGNMENT })}
          className="text-left p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors cursor-pointer min-w-0"
        >
          <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 leading-snug">
            {t('home.assignments')}
          </span>
          <span className="mt-2 block font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {stats.assignmentsCount}
          </span>
          <span className="mt-1.5 block text-xs text-slate-500 dark:text-slate-400">
            {t('common.inOrganizedInbox')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(NavDestination.INBOX)}
          className="text-left p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors cursor-pointer min-w-0"
        >
          <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 leading-snug">
            {t('home.unreadMessages')}
          </span>
          <span className="mt-2 block font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-indigo-700 dark:text-indigo-400">
            {stats.unreadMessages}
          </span>
          <span className="mt-1.5 block text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {t('common.ofSaved', { count: stats.totalMessages })}
          </span>
        </button>
      </section>

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left Column: Deadlines + Recent Messages */}
        <div className="lg:col-span-7 space-y-8 min-w-0">
          {/* Upcoming Deadlines */}
          <section>
            <div className="flex items-center justify-between gap-4 mb-3">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
                {t('home.upcomingDeadlinesTitle')}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate(NavDestination.DEADLINES)}
                className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{t('common.viewAll')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
              {upcomingDeadlines.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    {t('home.noPendingDeadlines')}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {t('home.noPendingDeadlinesDesc')}
                  </p>
                  <button
                    type="button"
                    onClick={onAddDeadline}
                    className="mt-4 min-h-[40px] px-4 rounded-xl bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 cursor-pointer"
                  >
                    {t('home.addDeadline')}
                  </button>
                </div>
              ) : (
                upcomingDeadlines.map((dl) => {
                  const days = daysRemaining(dl.dueDate, now);
                  const status = getDeadlineStatus(dl, now);
                  return (
                    <div
                      key={dl.id}
                      className="p-4 flex items-start gap-2.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleDeadlineComplete(dl)}
                        aria-label={t('deadlines.markCompletedAria', { title: dl.title })}
                        className="mt-0.5 w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 shrink-0 cursor-pointer"
                      >
                        <CheckCircle2 className="w-5 h-5" strokeWidth={1.75} />
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug break-words">
                              {dl.title}
                            </h3>
                            <span className={`inline-block mt-0.5 text-xs font-mono tabular-nums ${deadlineStatusColor(status)}`}>
                              {formatRelDays(days)}
                            </span>
                          </div>
                          <SpeakerButton
                            id={`home-dl-${dl.id}`}
                            text={buildDeadlineSpeechText(dl, t, language)}
                            labelTitle={dl.title}
                            voiceEnabled={voiceOutputEnabled}
                            preferredSpeechLanguage={preferredSpeechLanguage}
                            uiLanguage={language}
                          />
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span>{dl.subject || t('common.general')}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {t('home.dueLabel', { date: formatLocalizedShortDate(dl.dueDate, language) })}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className={priorityTextColor(dl.priority)}>
                            {t(`priorities.${dl.priority === 'HIGH' ? 'highPriority' : dl.priority === 'MEDIUM' ? 'mediumPriority' : 'lowPriority'}`)}
                          </span>
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Recent Messages */}
          <section>
            <div className="flex items-center justify-between gap-4 mb-3">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
                {t('home.recentMessagesTitle')}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate(NavDestination.INBOX)}
                className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{t('home.openInbox')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
              {recentMessages.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    {t('home.noRecentMessages')}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {t('home.noRecentMessagesDesc')}
                  </p>
                </div>
              ) : (
                recentMessages.map((msg) => (
                  <div
                    key={msg.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpenMessage(msg)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onOpenMessage(msg);
                      }
                    }}
                    className="w-full text-left p-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="flex items-center gap-1.5 min-w-0 truncate">
                        <span className={`font-medium ${categoryTextColor(msg.category)}`}>
                          {t(`categories.${msg.category}`)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{msg.groupName}</span>
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
                        {msg.isFavourite && (
                          <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" aria-label={t('common.favourite')} />
                        )}
                        {!msg.isRead && (
                          <span className="text-indigo-700 dark:text-indigo-400 font-sans font-semibold">
                            {t('common.unread')}
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="mt-1 flex items-start justify-between gap-2">
                      <h3
                        className={`text-sm leading-snug min-w-0 flex-1 break-words ${
                          !msg.isRead
                            ? 'font-semibold text-slate-900 dark:text-white'
                            : 'font-medium text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {msg.title}
                      </h3>
                      <SpeakerButton
                        id={`home-msg-${msg.id}`}
                        text={buildMessageSpeechText(msg)}
                        labelTitle={msg.title}
                        voiceEnabled={voiceOutputEnabled}
                        preferredSpeechLanguage={preferredSpeechLanguage}
                        uiLanguage={language}
                      />
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
                      {msg.originalMessage}
                    </p>
                    <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                      <span className="tabular-nums">{formatLocalizedTimestamp(msg.receivedTimestamp, language)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {sourceLabel(
                          msg.sourceType,
                          t('sources.MANUAL'),
                          t('sources.SAMPLE'),
                          t('sources.WHATSAPP_NOTIFICATION')
                        )}
                      </span>
                    </p>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Right Column: Next 3 Exams Countdown */}
        <section className="lg:col-span-5 min-w-0">
          <div className="flex items-center justify-between gap-4 mb-3">
            <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
              {t('home.upcomingExamsTitle')}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate(NavDestination.EXAMS)}
              className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{t('common.viewAll')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3">
            {nextThreeExams.length === 0 ? (
              <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center">
                <GraduationCap className="w-8 h-8 mx-auto text-slate-400" strokeWidth={1.5} />
                <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">
                  {t('home.noUpcomingExams')}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {t('home.noUpcomingExamsDesc')}
                </p>
                <button
                  type="button"
                  onClick={onAddExam}
                  className="mt-4 min-h-[40px] px-4 rounded-xl bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 cursor-pointer"
                >
                  {t('home.addExam')}
                </button>
              </div>
            ) : (
              nextThreeExams.map((exam) => {
                const days = daysRemaining(exam.examDate, now);
                return (
                  <div
                    key={exam.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onNavigate(NavDestination.EXAMS)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onNavigate(NavDestination.EXAMS);
                      }
                    }}
                    className="w-full text-left p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-indigo-700 dark:text-indigo-400">
                        {t(`examTypes.${exam.examType}`)} · {exam.subject}
                      </p>
                      <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white leading-snug break-words">
                        {exam.title}
                      </h3>
                      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatLocalizedShortDate(exam.examDate, language)} · {exam.venue || t('common.venueTba')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <SpeakerButton
                        id={`home-exam-${exam.id}`}
                        text={buildExamSpeechText(exam, t, language)}
                        labelTitle={exam.title}
                        voiceEnabled={voiceOutputEnabled}
                        preferredSpeechLanguage={preferredSpeechLanguage}
                        uiLanguage={language}
                      />
                      <div className="text-right pl-2.5 border-l border-slate-100 dark:border-slate-800 min-w-[58px]">
                        <span className="block font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white leading-none">
                          {days}
                        </span>
                        <span className="mt-1 block text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                          {days === 0
                            ? t('common.today')
                            : days === 1
                            ? t('common.dayLeft')
                            : t('common.daysLeft', { count: days })}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
