import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  ALL_CATEGORIES,
  AcademicEventEntity,
  DeadlineEntity,
  EventType,
  ExamEntity,
  ExamType,
  MessageCategory,
  MessageEntity,
  PriorityLevel,
  SourceType,
} from '../types/entities';
import { toLocalDateKey } from '../utils/academicLogic';

function ModalFrame({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="entity-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/50 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="sticky top-0 z-10 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="entity-modal-title"
              className="text-lg font-semibold text-slate-900 dark:text-white leading-snug"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.closeModal')}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

const inputCls =
  'w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-400';
const labelCls = 'block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5';

function currentTimeHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function timestampToDateAndTime(ts: number): { date: string; time: string } {
  const d = new Date(ts);
  return {
    date: toLocalDateKey(d),
    time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
  };
}

/* ---------- MESSAGE MODAL ---------- */
export function MessageFormModal({
  open,
  editing,
  onClose,
  onSave,
}: {
  open: boolean;
  editing: MessageEntity | null;
  onClose: () => void;
  onSave: (
    data: Omit<MessageEntity, 'id' | 'createdTimestamp' | 'updatedTimestamp'> & {
      id?: string;
      createdTimestamp?: number;
    }
  ) => void;
}) {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [originalMessage, setOriginalMessage] = useState('');
  const [groupName, setGroupName] = useState('');
  const [senderName, setSenderName] = useState('');
  const [receivedDate, setReceivedDate] = useState(toLocalDateKey(new Date()));
  const [receivedTime, setReceivedTime] = useState(currentTimeHHMM());
  const [category, setCategory] = useState<MessageCategory>(MessageCategory.ANNOUNCEMENT);
  const [priority, setPriority] = useState<PriorityLevel>(PriorityLevel.MEDIUM);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editing) {
      const dt = timestampToDateAndTime(editing.receivedTimestamp);
      setTitle(editing.title);
      setOriginalMessage(editing.originalMessage);
      setGroupName(editing.groupName);
      setSenderName(editing.senderName);
      setReceivedDate(dt.date);
      setReceivedTime(dt.time);
      setCategory(editing.category);
      setPriority(editing.priority);
      setNotes(editing.notes);
    } else {
      setTitle('');
      setOriginalMessage('');
      setGroupName('');
      setSenderName('');
      setReceivedDate(toLocalDateKey(new Date()));
      setReceivedTime(currentTimeHHMM());
      setCategory(MessageCategory.ANNOUNCEMENT);
      setPriority(PriorityLevel.MEDIUM);
      setNotes('');
    }
  }, [open, editing]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !originalMessage.trim()) return;
    const [y, m, d] = receivedDate.split('-').map(Number);
    const [hh, mm] = receivedTime.split(':').map(Number);
    const receivedTimestamp = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0).getTime();

    onSave({
      id: editing?.id,
      title: title.trim(),
      originalMessage: originalMessage.trim(),
      groupName: groupName.trim() || t('common.personalEntry'),
      senderName: senderName.trim(),
      receivedTimestamp,
      category,
      priority,
      isRead: editing ? editing.isRead : false,
      isFavourite: editing ? editing.isFavourite : false,
      sourceType: editing ? editing.sourceType : SourceType.MANUAL,
      notes: notes.trim(),
      associatedDeadlineId: editing?.associatedDeadlineId ?? null,
      createdTimestamp: editing?.createdTimestamp,
    });
    onClose();
  };

  return (
    <ModalFrame
      title={editing ? t('forms.editMessage') : t('home.addMessage')}
      subtitle={t('forms.addMessageSubtitle')}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="msg-title" className={labelCls}>
            {t('forms.msgTitle')} {t('common.requiredMark')}
          </label>
          <input
            id="msg-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('forms.msgTitlePlaceholder')}
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor="msg-body" className={labelCls}>
            {t('forms.msgBody')} {t('common.requiredMark')}
          </label>
          <textarea
            id="msg-body"
            rows={4}
            required
            value={originalMessage}
            onChange={(e) => setOriginalMessage(e.target.value)}
            placeholder={t('forms.msgBodyPlaceholder')}
            className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="msg-group" className={labelCls}>
              {t('forms.msgGroup')}
            </label>
            <input
              id="msg-group"
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder={t('forms.msgGroupPlaceholder')}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="msg-sender" className={labelCls}>
              {t('forms.msgSender')}
            </label>
            <input
              id="msg-sender"
              type="text"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder={t('common.optional')}
              className={inputCls}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="msg-date" className={labelCls}>
              {t('forms.receivedDate')}
            </label>
            <input
              id="msg-date"
              type="date"
              required
              value={receivedDate}
              onChange={(e) => setReceivedDate(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="msg-time" className={labelCls}>
              {t('forms.receivedTime')}
            </label>
            <input
              id="msg-time"
              type="time"
              required
              value={receivedTime}
              onChange={(e) => setReceivedTime(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="msg-category" className={labelCls}>
              {t('messageDetail.category')}
            </label>
            <select
              id="msg-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as MessageCategory)}
              className={inputCls}
            >
              {ALL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(`categories.${c}`)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="msg-priority" className={labelCls}>
              {t('messageDetail.priority')}
            </label>
            <select
              id="msg-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as PriorityLevel)}
              className={inputCls}
            >
              <option value={PriorityLevel.HIGH}>{t('priorities.HIGH')}</option>
              <option value={PriorityLevel.MEDIUM}>{t('priorities.MEDIUM')}</option>
              <option value={PriorityLevel.LOW}>{t('priorities.LOW')}</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="msg-notes" className={labelCls}>
            {t('forms.notesOptional')}
          </label>
          <input
            id="msg-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('forms.notesHint')}
            className={inputCls}
          />
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            className="min-h-11 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium cursor-pointer"
          >
            {t('common.save')}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}

/* ---------- DEADLINE MODAL ---------- */
export function DeadlineFormModal({
  open,
  editing,
  seedFromMessage,
  onClose,
  onSave,
}: {
  open: boolean;
  editing: DeadlineEntity | null;
  seedFromMessage: MessageEntity | null;
  onClose: () => void;
  onSave: (
    data: Omit<DeadlineEntity, 'id' | 'createdTimestamp' | 'updatedTimestamp'> & {
      id?: string;
      createdTimestamp?: number;
    }
  ) => void;
}) {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState('');
  const [groupName, setGroupName] = useState('');
  const [dueDate, setDueDate] = useState(toLocalDateKey(new Date()));
  const [dueTime, setDueTime] = useState('17:00');
  const [priority, setPriority] = useState<PriorityLevel>(PriorityLevel.HIGH);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setTitle(editing.title);
      setDescription(editing.description);
      setSubject(editing.subject);
      setGroupName(editing.groupName);
      setDueDate(editing.dueDate);
      setDueTime(editing.dueTime);
      setPriority(editing.priority);
    } else if (seedFromMessage) {
      setTitle(seedFromMessage.title);
      setDescription(seedFromMessage.originalMessage);
      setSubject('');
      setGroupName(seedFromMessage.groupName);
      setDueDate(toLocalDateKey(new Date(Date.now() + 86400000 * 2)));
      setDueTime('17:00');
      setPriority(seedFromMessage.priority);
    } else {
      setTitle('');
      setDescription('');
      setSubject('');
      setGroupName('');
      setDueDate(toLocalDateKey(new Date(Date.now() + 86400000)));
      setDueTime('17:00');
      setPriority(PriorityLevel.HIGH);
    }
  }, [open, editing, seedFromMessage]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSave({
      id: editing?.id,
      title: title.trim(),
      description: description.trim(),
      subject: subject.trim() || t('common.general'),
      groupName: groupName.trim(),
      dueDate,
      dueTime,
      priority,
      isCompleted: editing?.isCompleted ?? false,
      associatedMessageId: editing?.associatedMessageId ?? seedFromMessage?.id ?? null,
      sourceType: editing?.sourceType ?? SourceType.MANUAL,
      createdTimestamp: editing?.createdTimestamp,
    });
    onClose();
  };

  return (
    <ModalFrame
      title={editing ? t('forms.editDeadline') : t('home.addDeadline')}
      subtitle={seedFromMessage ? t('forms.deadlineLinkedSubtitle') : t('forms.deadlineDefaultSubtitle')}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="dl-title" className={labelCls}>
            {t('forms.dlTitle')} {t('common.requiredMark')}
          </label>
          <input
            id="dl-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('forms.dlTitlePlaceholder')}
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor="dl-desc" className={labelCls}>
            {t('forms.dlDesc')}
          </label>
          <textarea
            id="dl-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('forms.dlDescPlaceholder')}
            className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="dl-subject" className={labelCls}>
              {t('forms.subject')}
            </label>
            <input
              id="dl-subject"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={t('forms.subjectPlaceholder')}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="dl-group" className={labelCls}>
              {t('forms.sourceGroup')}
            </label>
            <input
              id="dl-group"
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder={t('forms.sourceGroupPlaceholder')}
              className={inputCls}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
          <div>
            <label htmlFor="dl-date" className={labelCls}>
              {t('forms.dueDate')}
            </label>
            <input
              id="dl-date"
              type="date"
              required
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="dl-time" className={labelCls}>
              {t('forms.dueTime')}
            </label>
            <input
              id="dl-time"
              type="time"
              required
              value={dueTime}
              onChange={(e) => setDueTime(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label htmlFor="dl-priority" className={labelCls}>
              {t('messageDetail.priority')}
            </label>
            <select
              id="dl-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as PriorityLevel)}
              className={inputCls}
            >
              <option value={PriorityLevel.HIGH}>{t('priorities.HIGH')}</option>
              <option value={PriorityLevel.MEDIUM}>{t('priorities.MEDIUM')}</option>
              <option value={PriorityLevel.LOW}>{t('priorities.LOW')}</option>
            </select>
          </div>
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            className="min-h-11 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium cursor-pointer"
          >
            {t('common.save')}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}

/* ---------- EXAM MODAL ---------- */
export function ExamFormModal({
  open,
  editing,
  onClose,
  onSave,
}: {
  open: boolean;
  editing: ExamEntity | null;
  onClose: () => void;
  onSave: (data: Omit<ExamEntity, 'id'> & { id?: string }) => void;
}) {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [examDate, setExamDate] = useState(toLocalDateKey(new Date(Date.now() + 86400000 * 7)));
  const [startTime, setStartTime] = useState('09:30');
  const [endTime, setEndTime] = useState('11:30');
  const [examType, setExamType] = useState<ExamType>(ExamType.INTERNAL);
  const [venue, setVenue] = useState('');
  const [instructions, setInstructions] = useState('');
  const [groupName, setGroupName] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setTitle(editing.title);
      setSubject(editing.subject);
      setExamDate(editing.examDate);
      setStartTime(editing.startTime);
      setEndTime(editing.endTime);
      setExamType(editing.examType);
      setVenue(editing.venue);
      setInstructions(editing.instructions);
      setGroupName(editing.groupName);
    } else {
      setTitle('');
      setSubject('');
      setExamDate(toLocalDateKey(new Date(Date.now() + 86400000 * 7)));
      setStartTime('09:30');
      setEndTime('11:30');
      setExamType(ExamType.INTERNAL);
      setVenue('');
      setInstructions('');
      setGroupName('');
    }
  }, [open, editing]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !subject.trim()) return;
    onSave({
      id: editing?.id,
      title: title.trim(),
      subject: subject.trim(),
      examDate,
      startTime,
      endTime,
      examType,
      venue: venue.trim(),
      instructions: instructions.trim(),
      groupName: groupName.trim(),
      isCompleted: editing?.isCompleted ?? false,
      sourceType: editing?.sourceType ?? SourceType.MANUAL,
    });
    onClose();
  };

  return (
    <ModalFrame title={editing ? t('forms.editExam') : t('exams.addExam')} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="ex-title" className={labelCls}>
            {t('forms.exTitle')} {t('common.requiredMark')}
          </label>
          <input
            id="ex-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('forms.exTitlePlaceholder')}
            className={inputCls}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="ex-subject" className={labelCls}>
              {t('forms.subject')} {t('common.requiredMark')}
            </label>
            <input
              id="ex-subject"
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={t('forms.exSubjectPlaceholder')}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="ex-type" className={labelCls}>
              {t('forms.examType')}
            </label>
            <select
              id="ex-type"
              value={examType}
              onChange={(e) => setExamType(e.target.value as ExamType)}
              className={inputCls}
            >
              {Object.values(ExamType).map((et) => (
                <option key={et} value={et}>
                  {t(`examTypes.${et}`)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label htmlFor="ex-date" className={labelCls}>
              {t('forms.examDate')}
            </label>
            <input
              id="ex-date"
              type="date"
              required
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="ex-start" className={labelCls}>
              {t('forms.startTime')}
            </label>
            <input
              id="ex-start"
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="ex-end" className={labelCls}>
              {t('forms.endTime')}
            </label>
            <input
              id="ex-end"
              type="time"
              required
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="ex-venue" className={labelCls}>
              {t('forms.venue')}
            </label>
            <input
              id="ex-venue"
              type="text"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder={t('forms.venuePlaceholder')}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="ex-group" className={labelCls}>
              {t('forms.sourceGroup')}
            </label>
            <input
              id="ex-group"
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder={t('forms.sourceGroupPlaceholder')}
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label htmlFor="ex-instructions" className={labelCls}>
            {t('forms.instructions')}
          </label>
          <textarea
            id="ex-instructions"
            rows={3}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder={t('forms.instructionsPlaceholder')}
            className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
          />
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            className="min-h-11 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium cursor-pointer"
          >
            {t('common.save')}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}

/* ---------- EVENT MODAL ---------- */
export function EventFormModal({
  open,
  editing,
  defaultDate,
  onClose,
  onSave,
}: {
  open: boolean;
  editing: AcademicEventEntity | null;
  defaultDate: string;
  onClose: () => void;
  onSave: (
    data: Omit<AcademicEventEntity, 'id' | 'createdTimestamp'> & {
      id?: string;
      createdTimestamp?: number;
    }
  ) => void;
}) {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [eventType, setEventType] = useState<EventType>(EventType.ANNOUNCEMENT);
  const [startDate, setStartDate] = useState(defaultDate);
  const [endDate, setEndDate] = useState(defaultDate);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setTitle(editing.title);
      setDescription(editing.description);
      setEventType(editing.eventType);
      setStartDate(editing.startDate);
      setEndDate(editing.endDate);
    } else {
      setTitle('');
      setDescription('');
      setEventType(EventType.ANNOUNCEMENT);
      setStartDate(defaultDate);
      setEndDate(defaultDate);
    }
  }, [open, editing, defaultDate]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSave({
      id: editing?.id,
      title: title.trim(),
      description: description.trim(),
      eventType,
      startDate,
      endDate: endDate >= startDate ? endDate : startDate,
      sourceMessageId: editing?.sourceMessageId ?? null,
      isCompleted: editing?.isCompleted ?? false,
      sourceType: editing?.sourceType ?? SourceType.MANUAL,
      createdTimestamp: editing?.createdTimestamp,
    });
    onClose();
  };

  return (
    <ModalFrame title={editing ? t('forms.editEvent') : t('calendar.addEvent')} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="ev-title" className={labelCls}>
            {t('forms.evTitle')} {t('common.requiredMark')}
          </label>
          <input
            id="ev-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('forms.evTitlePlaceholder')}
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor="ev-type" className={labelCls}>
            {t('forms.eventType')}
          </label>
          <select
            id="ev-type"
            value={eventType}
            onChange={(e) => setEventType(e.target.value as EventType)}
            className={inputCls}
          >
            {Object.values(EventType).map((et) => (
              <option key={et} value={et}>
                {t(`eventTypes.${et}`)}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="ev-start" className={labelCls}>
              {t('forms.startDate')}
            </label>
            <input
              id="ev-start"
              type="date"
              required
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (endDate < e.target.value) setEndDate(e.target.value);
              }}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="ev-end" className={labelCls}>
              {t('forms.endDate')}
            </label>
            <input
              id="ev-end"
              type="date"
              required
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label htmlFor="ev-desc" className={labelCls}>
            {t('forms.dlDesc')}
          </label>
          <textarea
            id="ev-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('forms.evDescPlaceholder')}
            className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
          />
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            className="min-h-11 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium cursor-pointer"
          >
            {t('common.save')}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}
