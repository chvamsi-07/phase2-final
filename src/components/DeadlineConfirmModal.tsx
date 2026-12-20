import React, { useEffect, useState } from 'react';
import { CalendarCheck2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MessageEntity } from '../types/entities';
import { formatIsoDateIST } from '../utils/reminderLogic';

interface DeadlineConfirmModalProps {
  open: boolean;
  message: MessageEntity | null;
  initialDeadlineId?: string | null;
  initialTitle?: string;
  initialDueDate?: string | null;
  initialDueTime?: string | null;
  initialSubject?: string | null;
  onConfirm: (payload: {
    deadlineId: string;
    title: string;
    dueDate: string;
    dueTime: string;
    subject: string;
    description: string;
    messageId: string | null;
  }) => Promise<void>;
  onCancel: () => void;
}

export const DeadlineConfirmModal: React.FC<DeadlineConfirmModalProps> = ({
  open,
  message,
  initialDeadlineId,
  initialTitle,
  initialDueDate,
  initialDueTime,
  initialSubject,
  onConfirm,
  onCancel,
}) => {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(formatIsoDateIST());
  const [dueTime, setDueTime] = useState('');
  const [subject, setSubject] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(initialTitle || message?.extractedTitle || message?.title || '');
    setDueDate(initialDueDate || message?.extractedDate || formatIsoDateIST());
    // Never invent a time when none was extracted — leave blank for explicit user choice
    setDueTime(initialDueTime ?? message?.extractedTime ?? '');
    setSubject(initialSubject || message?.extractedSubject || '');
  }, [open, message, initialTitle, initialDueDate, initialDueTime, initialSubject]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !dueDate) return;
    setSubmitting(true);
    try {
      const deadlineId =
        initialDeadlineId || message?.associatedDeadlineId || `dl_cal_${message?.id || Date.now()}`;
      await onConfirm({
        deadlineId,
        title: title.trim(),
        dueDate,
        dueTime: dueTime.trim() || '09:00',
        subject: subject.trim() || 'General',
        description: message?.summary || message?.originalMessage.slice(0, 240) || '',
        messageId: message?.id ?? null,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="deadline-confirm-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/60 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <CalendarCheck2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <h2
              id="deadline-confirm-title"
              className="text-base font-semibold text-slate-900 dark:text-white truncate"
            >
              {t('calendarConfirm.title')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label={t('common.cancel')}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {t('calendarConfirm.description')}
          </p>

          {message && (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 max-h-28 overflow-y-auto break-words">
              <span className="block font-medium text-slate-500 dark:text-slate-400 mb-1">
                {t('calendarConfirm.sourceMessage')}
              </span>
              {message.originalMessage}
            </div>
          )}

          <div>
            <label
              htmlFor="confirm-dl-title"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
            >
              {t('modals.titleLabel')}
            </label>
            <input
              id="confirm-dl-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="confirm-dl-date"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                {t('modals.dueDateLabel')}
              </label>
              <input
                id="confirm-dl-date"
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="confirm-dl-time"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                {t('calendarConfirm.timeOptionalLabel')}
              </label>
              <input
                id="confirm-dl-time"
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="confirm-dl-subject"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
            >
              {t('modals.subjectLabel')}
            </label>
            <input
              id="confirm-dl-subject"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={t('modals.subjectPlaceholder')}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {t('calendarConfirm.reminderNote')}
          </p>

          <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-11 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium cursor-pointer disabled:opacity-50"
            >
              {submitting ? t('common.saving') : t('calendarConfirm.confirmButton')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
