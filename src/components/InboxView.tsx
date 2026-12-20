import React, { useMemo, useState } from 'react';
import {
  Check,
  MailOpen,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  ALL_CATEGORIES,
  AppLanguage,
  DeadlineEntity,
  MessageCategory,
  MessageEntity,
  PreferredSpeechLanguage,
  PriorityLevel,
} from '../types/entities';
import {
  MessageSortOrder,
  filterAndSortMessages,
} from '../utils/academicLogic';
import { categoryTextColor, priorityTextColor, sourceLabel } from '../utils/presentation';
import {
  buildMessageSpeechText,
  formatLocalizedShortDate,
  formatLocalizedTimestamp,
} from '../utils/speechFormat';
import { SpeakerButton } from './SpeakerButton';

interface InboxViewProps {
  language: AppLanguage;
  voiceOutputEnabled: boolean;
  preferredSpeechLanguage: PreferredSpeechLanguage;
  messages: MessageEntity[];
  deadlines: DeadlineEntity[];
  initialCategory?: MessageCategory | null;
  onAddMessage: () => void;
  onOpenMessage: (msg: MessageEntity) => void;
  onToggleRead: (msg: MessageEntity) => void;
  onToggleFavourite: (msg: MessageEntity) => void;
  onDeleteMessage: (msg: MessageEntity) => void;
}

export const InboxView: React.FC<InboxViewProps> = ({
  language,
  voiceOutputEnabled,
  preferredSpeechLanguage,
  messages,
  deadlines,
  initialCategory = null,
  onAddMessage,
  onOpenMessage,
  onToggleRead,
  onToggleFavourite,
  onDeleteMessage,
}) => {
  const { t } = useTranslation();
  const [selectedCategories, setSelectedCategories] = useState<MessageCategory[]>(
    initialCategory ? [initialCategory] : []
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [favouritesOnly, setFavouritesOnly] = useState(false);
  const [sortOrder, setSortOrder] = useState<MessageSortOrder>('NEWEST');

  React.useEffect(() => {
    if (initialCategory) {
      setSelectedCategories([initialCategory]);
    }
  }, [initialCategory]);

  const deadlineMap = useMemo(() => {
    const map = new Map<string, DeadlineEntity>();
    for (const d of deadlines) {
      map.set(d.id, d);
    }
    return map;
  }, [deadlines]);

  const categoryCounts = useMemo(() => {
    const counts: Record<MessageCategory, number> = {
      [MessageCategory.DEADLINE]: 0,
      [MessageCategory.ASSIGNMENT]: 0,
      [MessageCategory.EXAM]: 0,
      [MessageCategory.CIRCULAR]: 0,
      [MessageCategory.HOLIDAY]: 0,
      [MessageCategory.ANNOUNCEMENT]: 0,
    };
    for (const m of messages) {
      counts[m.category] = (counts[m.category] || 0) + 1;
    }
    return counts;
  }, [messages]);

  const filteredMessages = useMemo(
    () =>
      filterAndSortMessages(messages, {
        categories: selectedCategories,
        searchQuery,
        unreadOnly,
        favouritesOnly,
        sortOrder,
      }),
    [messages, selectedCategories, searchQuery, unreadOnly, favouritesOnly, sortOrder]
  );

  const toggleCategory = (cat: MessageCategory) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const resetFilters = () => {
    setSelectedCategories([]);
    setSearchQuery('');
    setUnreadOnly(false);
    setFavouritesOnly(false);
    setSortOrder('NEWEST');
  };

  const hasActiveFilters =
    selectedCategories.length > 0 || searchQuery.trim() !== '' || unreadOnly || favouritesOnly;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t('inbox.title')}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            {t('inbox.showingCount', { shown: filteredMessages.length, total: messages.length })}
          </p>
        </div>

        <button
          type="button"
          onClick={onAddMessage}
          className="min-h-11 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium flex items-center justify-center gap-2 whitespace-nowrap self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>{t('home.addMessage')}</span>
        </button>
      </div>

      {/* Category Filter Tabs */}
      <div
        role="group"
        aria-label={t('inbox.categoryFiltersLabel')}
        className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
      >
        <button
          type="button"
          onClick={() => setSelectedCategories([])}
          aria-pressed={selectedCategories.length === 0}
          className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            selectedCategories.length === 0
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          {t('common.all')} · <span className="font-mono tabular-nums">{messages.length}</span>
        </button>

        {ALL_CATEGORIES.map((cat) => {
          const active = selectedCategories.includes(cat);
          return (
            <button
              key={cat}
              type="button"
              onClick={() => toggleCategory(cat)}
              aria-pressed={active}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-indigo-600 text-white dark:bg-indigo-500 dark:text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {t(`categories.${cat}`)} ·{' '}
              <span className="font-mono tabular-nums">{categoryCounts[cat]}</span>
            </button>
          );
        })}
      </div>

      {/* Search & Controls Bar */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="inbox-search" className="sr-only">
            {t('inbox.searchLabel')}
          </label>
          <input
            id="inbox-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('inbox.searchPlaceholder')}
            className="w-full h-11 pl-10 pr-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-indigo-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={t('common.clearSearch')}
              className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setUnreadOnly((v) => !v)}
            aria-pressed={unreadOnly}
            className={`min-h-11 px-3.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              unreadOnly
                ? 'bg-indigo-50 text-indigo-700 border border-indigo-300 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-700'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {t('inbox.unreadOnly')}
          </button>

          <button
            type="button"
            onClick={() => setFavouritesOnly((v) => !v)}
            aria-pressed={favouritesOnly}
            className={`min-h-11 px-3.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors cursor-pointer ${
              favouritesOnly
                ? 'bg-amber-50 text-amber-800 border border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${favouritesOnly ? 'fill-current' : ''}`} />
            <span>{t('inbox.favouritesOnly')}</span>
          </button>

          <label htmlFor="inbox-sort" className="sr-only">
            {t('inbox.sortLabel')}
          </label>
          <select
            id="inbox-sort"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as MessageSortOrder)}
            className="min-h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
          >
            <option value="NEWEST">{t('inbox.sortNewest')}</option>
            <option value="OLDEST">{t('inbox.sortOldest')}</option>
            <option value="PRIORITY">{t('inbox.sortPriority')}</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-11 px-3 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('common.reset')}
            </button>
          )}
        </div>
      </div>

      {/* Message List */}
      {filteredMessages.length === 0 ? (
        <div className="p-10 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center">
          <p className="text-base font-semibold text-slate-800 dark:text-slate-100">
            {t('inbox.emptyTitle')}
          </p>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            {hasActiveFilters ? t('inbox.emptyFilteredDesc') : t('inbox.emptyAllDesc')}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 min-h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {t('inbox.resetFilters')}
            </button>
          ) : (
            <button
              type="button"
              onClick={onAddMessage}
              className="mt-4 min-h-10 px-4 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 cursor-pointer"
            >
              {t('home.addMessage')}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredMessages.map((msg) => {
            const linkedDeadline = msg.associatedDeadlineId
              ? deadlineMap.get(msg.associatedDeadlineId)
              : undefined;
            const isHighPriority = msg.priority === PriorityLevel.HIGH;

            return (
              <article
                key={msg.id}
                className={`rounded-2xl border transition-colors flex flex-col min-w-0 ${
                  isHighPriority
                    ? 'border-rose-200/85 bg-white dark:border-rose-900/60 dark:bg-slate-900'
                    : !msg.isRead
                    ? 'border-indigo-200 bg-white dark:border-indigo-900/60 dark:bg-slate-900'
                    : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenMessage(msg)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenMessage(msg);
                    }
                  }}
                  className="flex-1 text-left p-4 sm:p-5 w-full cursor-pointer min-w-0"
                >
                  {/* Top unboxed metadata row */}
                  <div className="flex items-start justify-between gap-2 text-xs">
                    <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
                      <span className={`font-semibold ${categoryTextColor(msg.category)}`}>
                        {t(`categories.${msg.category}`)}
                      </span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span className={priorityTextColor(msg.priority)}>
                        {t(`priorities.${msg.priority}`)}
                      </span>
                      {!msg.isRead && (
                        <>
                          <span aria-hidden="true" className="text-slate-400">·</span>
                          <span className="font-semibold text-indigo-700 dark:text-indigo-400">
                            {t('common.unread')}
                          </span>
                        </>
                      )}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {formatLocalizedTimestamp(msg.receivedTimestamp, language)}
                    </span>
                  </div>

                  {/* Title & Speaker button on right side */}
                  <div className="mt-2 flex items-start justify-between gap-2">
                    <h2
                      className={`text-base leading-snug min-w-0 flex-1 break-words ${
                        !msg.isRead
                          ? 'font-semibold text-slate-900 dark:text-white'
                          : 'font-medium text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {msg.title}
                    </h2>
                    <SpeakerButton
                      id={`inbox-msg-${msg.id}`}
                      text={buildMessageSpeechText(msg)}
                      labelTitle={msg.title}
                      voiceEnabled={voiceOutputEnabled}
                      preferredSpeechLanguage={preferredSpeechLanguage}
                      uiLanguage={language}
                    />
                  </div>

                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed break-words">
                    {msg.originalMessage}
                  </p>

                  {/* Source/Group/Deadline unboxed metadata */}
                  <div className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-600 dark:text-slate-300 break-words">
                      {msg.groupName}
                    </span>
                    {msg.senderName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{msg.senderName}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>
                      {sourceLabel(
                        msg.sourceType,
                        t('sources.MANUAL'),
                        t('sources.SAMPLE'),
                        t('sources.WHATSAPP_NOTIFICATION')
                      )}
                    </span>
                    {(msg.occurrenceCount ?? 1) > 1 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {t('phase2.duplicateCount', { count: msg.occurrenceCount })}
                        </span>
                      </>
                    )}
                    {msg.categoryConfirmedByUser && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                          {t('phase2.categoryLocked')}
                        </span>
                      </>
                    )}
                    {msg.processingStatus === 'NEEDS_REVIEW' && !msg.categoryConfirmedByUser && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-700 dark:text-amber-400 font-medium">
                          {t('phase2.needsReview')}
                        </span>
                      </>
                    )}
                    {linkedDeadline && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-rose-700 dark:text-rose-400 font-medium tabular-nums">
                          {t('home.dueLabel', { date: formatLocalizedShortDate(linkedDeadline.dueDate, language) })}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Bottom subtle action bar */}
                <div className="px-3 py-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleRead(msg)}
                    aria-label={
                      msg.isRead
                        ? t('inbox.markUnreadAria', { title: msg.title })
                        : t('inbox.markReadAria', { title: msg.title })
                    }
                    className="min-h-[40px] px-2.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors cursor-pointer min-w-0"
                  >
                    {msg.isRead ? (
                      <>
                        <MailOpen className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{t('inbox.markUnread')}</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                        <span className="truncate">{t('inbox.markRead')}</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleFavourite(msg)}
                      aria-label={
                        msg.isFavourite
                          ? t('inbox.removeFavAria', { title: msg.title })
                          : t('inbox.addFavAria', { title: msg.title })
                      }
                      className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                        msg.isFavourite
                          ? 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                          : 'text-slate-400 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Star className={`w-4 h-4 ${msg.isFavourite ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMessage(msg)}
                      aria-label={t('inbox.deleteAria', { title: msg.title })}
                      className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
