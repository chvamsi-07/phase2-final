import React, { useEffect, useState } from 'react';
import {
  CalendarCheck2,
  CalendarPlus,
  Check,
  Edit3,
  Lock,
  MailOpen,
  Sparkles,
  Star,
  Trash2,
  X,
  Zap,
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
import { formatTime12h } from '../utils/academicLogic';
import { categoryTextColor, priorityTextColor, sourceLabel } from '../utils/presentation';
import {
  buildMessageSpeechText,
  formatLocalizedShortDate,
  formatLocalizedTimestamp,
} from '../utils/speechFormat';
import { stopSpeaking } from '../utils/tts';
import { SpeakerButton } from './SpeakerButton';

interface MessageDetailModalProps {
  message: MessageEntity | null;
  linkedDeadline: DeadlineEntity | null;
  language: AppLanguage;
  voiceOutputEnabled: boolean;
  preferredSpeechLanguage: PreferredSpeechLanguage;
  geminiConfigured: boolean;
  onClose: () => void;
  onUpdateMessage: (msg: MessageEntity) => void;
  onConfirmCategory: (id: string, category: MessageCategory) => Promise<void>;
  onClassifyMessage: (msg: MessageEntity, mode: 'local' | 'gemini') => Promise<void>;
  onEditMessage: (msg: MessageEntity) => void;
  onDeleteMessage: (msg: MessageEntity) => void;
  onCreateDeadlineFromMessage: (msg: MessageEntity) => void;
  onReviewCalendarDeadline: (msg: MessageEntity) => void;
}

export const MessageDetailModal: React.FC<MessageDetailModalProps> = ({
  message,
  linkedDeadline,
  language,
  voiceOutputEnabled,
  preferredSpeechLanguage,
  geminiConfigured,
  onClose,
  onUpdateMessage,
  onConfirmCategory,
  onClassifyMessage,
  onEditMessage,
  onDeleteMessage,
  onCreateDeadlineFromMessage,
  onReviewCalendarDeadline,
}) => {
  const { t } = useTranslation();
  const [notes, setNotes] = useState('');
  const [classifyingMode, setClassifyingMode] = useState<'local' | 'gemini' | null>(null);

  useEffect(() => {
    setNotes(message?.notes || '');
    stopSpeaking();
    return () => {
      stopSpeaking();
    };
  }, [message?.id]);

  if (!message) return null;

  const handleSaveNotes = () => {
    if (notes !== message.notes) {
      onUpdateMessage({ ...message, notes });
    }
  };

  const handleClose = () => {
    stopSpeaking();
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="message-detail-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/50 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="w-full sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col">
        {/* Sticky Header */}
        <div className="sticky top-0 z-10 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs min-w-0">
            <span className={`font-semibold shrink-0 ${categoryTextColor(message.category)}`}>
              {t(`categories.${message.category}`)}
            </span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span className="text-slate-500 dark:text-slate-400 truncate">
              {sourceLabel(
                message.sourceType,
                t('sources.MANUAL'),
                t('sources.SAMPLE'),
                t('sources.WHATSAPP_NOTIFICATION')
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label={t('messageDetail.closeAria')}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-6">
          {/* Title, Speaker & Metadata */}
          <div>
            <div className="flex items-start justify-between gap-3">
              <h2
                id="message-detail-title"
                className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-snug break-words flex-1 min-w-0"
              >
                {message.title}
              </h2>
              <SpeakerButton
                id={`detail-msg-head-${message.id}`}
                text={buildMessageSpeechText(message)}
                labelTitle={message.title}
                voiceEnabled={voiceOutputEnabled}
                preferredSpeechLanguage={preferredSpeechLanguage}
                uiLanguage={language}
                size="md"
              />
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {message.groupName}
              </span>
              {message.senderName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{message.senderName}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {formatLocalizedTimestamp(message.receivedTimestamp, language)}
              </span>
              <span aria-hidden="true">·</span>
              <span className={priorityTextColor(message.priority)}>
                {t(`priorities.${message.priority === 'HIGH' ? 'highPriority' : message.priority === 'MEDIUM' ? 'mediumPriority' : 'lowPriority'}`)}
              </span>
            </p>
          </div>

          {/* Original Message Body */}
          <div className="p-4 sm:p-5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3">
            <p className="text-sm sm:text-[15px] text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap break-words">
              {message.originalMessage}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200/70 dark:border-slate-800">
              {t('messageDetail.originalNotice')}
            </p>
          </div>

          {/* Linked Deadline if any */}
          {linkedDeadline && (
            <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/50 dark:bg-rose-950/20 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                  {t('messageDetail.associatedDeadline')}
                </p>
                <p className="mt-0.5 text-sm font-medium text-slate-900 dark:text-white break-words">
                  {linkedDeadline.title}
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  {formatLocalizedShortDate(linkedDeadline.dueDate, language)} · {formatTime12h(linkedDeadline.dueTime)}
                  {linkedDeadline.isCompleted ? ` · ${t('common.completed')}` : ''}
                </p>
              </div>
            </div>
          )}

          {/* Phase-2 Classification & Extracted Deadline Panel */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {message.categoryConfirmedByUser ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    {t('phase2.categoryLocked')}
                  </span>
                ) : (
                  <span className="font-medium text-slate-600 dark:text-slate-300">
                    {message.classificationSource || 'LOCAL'}
                  </span>
                )}
                {typeof message.classificationConfidence === 'number' && (
                  <>
                    <span aria-hidden="true" className="text-slate-400">·</span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {t('phase2.confidenceLabel', {
                        pct: Math.round(message.classificationConfidence * 100),
                      })}
                    </span>
                  </>
                )}
                {(message.occurrenceCount ?? 1) > 1 && (
                  <>
                    <span aria-hidden="true" className="text-slate-400">·</span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {t('phase2.duplicateCount', { count: message.occurrenceCount })}
                    </span>
                  </>
                )}
              </div>
              {message.extractedDate && (
                <span className="font-mono tabular-nums text-indigo-700 dark:text-indigo-400">
                  {t('phase2.extractedDeadline', { date: message.extractedDate })}{' '}
                  {message.extractedTime
                    ? `· ${formatTime12h(message.extractedTime)}`
                    : `· ${t('phase2.noTimeStated')}`}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={classifyingMode !== null}
                onClick={async () => {
                  setClassifyingMode('local');
                  try {
                    await onClassifyMessage(message, 'local');
                  } finally {
                    setClassifyingMode(null);
                  }
                }}
                className="min-h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Zap className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {classifyingMode === 'local' ? t('phase2.classifying') : t('phase2.classifyLocal')}
                </span>
              </button>

              <button
                type="button"
                disabled={classifyingMode !== null || !geminiConfigured}
                onClick={async () => {
                  setClassifyingMode('gemini');
                  try {
                    await onClassifyMessage(message, 'gemini');
                  } finally {
                    setClassifyingMode(null);
                  }
                }}
                className="min-h-9 px-3 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/50 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {classifyingMode === 'gemini' ? t('phase2.classifying') : t('phase2.classifyGemini')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onReviewCalendarDeadline(message)}
                className="min-h-9 px-3 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-xs font-medium text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CalendarCheck2 className="w-3.5 h-3.5 shrink-0" />
                <span>{t('phase2.reviewDeadline')}</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {geminiConfigured ? t('phase2.geminiPrivacyNote') : t('phase2.geminiNotConfigured')}
            </p>
          </div>

          {/* Category & Priority Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="detail-category"
                  className="block text-xs font-medium text-slate-500 dark:text-slate-400"
                >
                  {t('messageDetail.category')}
                </label>
                {!message.categoryConfirmedByUser && (
                  <button
                    type="button"
                    onClick={() => void onConfirmCategory(message.id, message.category)}
                    className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    {t('phase2.confirmCategory')}
                  </button>
                )}
              </div>
              <select
                id="detail-category"
                value={message.category}
                onChange={(e) =>
                  void onConfirmCategory(message.id, e.target.value as MessageCategory)
                }
                className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white cursor-pointer"
              >
                {ALL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t(`categories.${c}`)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="detail-priority"
                className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
              >
                {t('messageDetail.priority')}
              </label>
              <select
                id="detail-priority"
                value={message.priority}
                onChange={(e) =>
                  onUpdateMessage({
                    ...message,
                    priority: e.target.value as PriorityLevel,
                  })
                }
                className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white cursor-pointer"
              >
                <option value={PriorityLevel.HIGH}>{t('priorities.HIGH')}</option>
                <option value={PriorityLevel.MEDIUM}>{t('priorities.MEDIUM')}</option>
                <option value={PriorityLevel.LOW}>{t('priorities.LOW')}</option>
              </select>
            </div>
          </div>

          {/* Personal Notes */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="detail-notes"
                className="text-xs font-medium text-slate-500 dark:text-slate-400"
              >
                {t('messageDetail.personalNotes')}
              </label>
              {notes !== message.notes && (
                <button
                  type="button"
                  onClick={handleSaveNotes}
                  className="text-xs font-semibold text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  {t('messageDetail.saveNotes')}
                </button>
              )}
            </div>
            <textarea
              id="detail-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={handleSaveNotes}
              placeholder={t('messageDetail.notesPlaceholder')}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
            />
          </div>

          {/* Actions Row */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onCreateDeadlineFromMessage(message)}
              className="min-h-10 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <CalendarPlus className="w-4 h-4 shrink-0" />
              <span>{t('messageDetail.createDeadline')}</span>
            </button>

            <SpeakerButton
              id={`detail-msg-head-${message.id}`}
              text={buildMessageSpeechText(message)}
              labelTitle={message.title}
              voiceEnabled={voiceOutputEnabled}
              preferredSpeechLanguage={preferredSpeechLanguage}
              uiLanguage={language}
              showLabel
              showPause
            />

            <button
              type="button"
              onClick={() => onUpdateMessage({ ...message, isRead: !message.isRead })}
              className="min-h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
            >
              {message.isRead ? (
                <>
                  <MailOpen className="w-4 h-4 shrink-0" />
                  <span>{t('inbox.markUnread')}</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{t('inbox.markRead')}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onUpdateMessage({ ...message, isFavourite: !message.isFavourite })}
              className="min-h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
            >
              <Star
                className={`w-4 h-4 shrink-0 ${
                  message.isFavourite ? 'fill-amber-500 text-amber-500' : ''
                }`}
              />
              <span>{message.isFavourite ? t('common.favourited') : t('common.favourite')}</span>
            </button>

            <button
              type="button"
              onClick={() => onEditMessage(message)}
              className="min-h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-4 h-4 shrink-0" />
              <span>{t('common.edit')}</span>
            </button>

            <button
              type="button"
              onClick={() => onDeleteMessage(message)}
              className="min-h-10 px-3.5 rounded-xl border border-rose-200 dark:border-rose-900/70 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-1.5 ml-auto cursor-pointer"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>{t('common.delete')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
