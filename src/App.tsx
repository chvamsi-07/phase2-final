/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { VolumeX, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from './components/AppShell';
import { AuthModal } from './components/AuthModal';
import { CalendarView } from './components/CalendarView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { DeadlineConfirmModal } from './components/DeadlineConfirmModal';
import { DeadlinesView } from './components/DeadlinesView';
import {
  DeadlineFormModal,
  EventFormModal,
  ExamFormModal,
  MessageFormModal,
} from './components/EntityModals';
import { ExamsView } from './components/ExamsView';
import { HomeDashboard } from './components/HomeDashboard';
import { InboxView } from './components/InboxView';
import { MessageDetailModal } from './components/MessageDetailModal';
import { OnboardingModal } from './components/OnboardingModal';
import { SettingsView } from './components/SettingsView';
import { ToastBanner, ToastMessage } from './components/ToastBanner';
import { useCampusSyncStore } from './hooks/useCampusSyncStore';
import {
  AcademicEventEntity,
  AppLanguage,
  DeadlineEntity,
  ExamEntity,
  MessageCategory,
  MessageEntity,
  NavDestination,
  SourceType,
} from './types/entities';
import { toLocalDateKey } from './utils/academicLogic';
import { LANGUAGE_NATIVE_NAME, stopSpeaking, useSpeechPlayback } from './utils/tts';

type DeleteTarget =
  | { kind: 'MESSAGE'; item: MessageEntity }
  | { kind: 'DEADLINE'; item: DeadlineEntity }
  | { kind: 'EXAM'; item: ExamEntity }
  | { kind: 'EVENT'; item: AcademicEventEntity }
  | null;

export default function App() {
  const { t, i18n } = useTranslation();
  const store = useCampusSyncStore();
  const speech = useSpeechPlayback();
  const [activeTab, setActiveTab] = useState<NavDestination>(NavDestination.HOME);
  const [inboxInitialCategory, setInboxInitialCategory] = useState<MessageCategory | null>(null);

  // Onboarding state (auto-shows for first-time users unless ?autostart=1 is passed)
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const onboardingCheckedRef = useRef(false);

  // Detail & modal states
  const [openMessageId, setOpenMessageId] = useState<string | null>(null);
  const [messageModalOpen, setMessageModalOpen] = useState(false);
  const [editingMessage, setEditingMessage] = useState<MessageEntity | null>(null);

  const [deadlineModalOpen, setDeadlineModalOpen] = useState(false);
  const [editingDeadline, setEditingDeadline] = useState<DeadlineEntity | null>(null);
  const [seedDeadlineMessage, setSeedDeadlineMessage] = useState<MessageEntity | null>(null);

  const [examModalOpen, setExamModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<ExamEntity | null>(null);

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<AcademicEventEntity | null>(null);
  const [eventDefaultDate, setEventDefaultDate] = useState(toLocalDateKey(new Date()));

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [confirmCalMessage, setConfirmCalMessage] = useState<MessageEntity | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const lang = store.settings.preferredLanguage;
  const preferredSpeechLang = store.settings.preferredSpeechLanguage || 'AUTO';

  // Keep i18next & <html lang="..."> synced with persisted SQLite setting
  useEffect(() => {
    if (i18n.language !== lang) {
      void i18n.changeLanguage(lang);
      speech.clearError();
    }
    document.documentElement.lang = lang;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, i18n]);

  // Stop speech when leaving app or unmounting
  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  // Open onboarding once on initial load if not completed
  useEffect(() => {
    if (store.loading || onboardingCheckedRef.current) return;
    onboardingCheckedRef.current = true;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return;
    }
    if (!store.settings.onboardingCompleted) {
      setOnboardingOpen(true);
    }
  }, [store.loading, store.settings.onboardingCompleted]);

  const notify = useCallback((text: string, tone: 'success' | 'info' = 'success') => {
    setToast({ id: Date.now(), text, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const unreadCount = useMemo(
    () => store.messages.filter((m) => !m.isRead).length,
    [store.messages]
  );

  const openMessage = useMemo(
    () => store.messages.find((m) => m.id === openMessageId) || null,
    [store.messages, openMessageId]
  );

  const linkedDeadline = useMemo(() => {
    if (!openMessage?.associatedDeadlineId) return null;
    return store.deadlines.find((d) => d.id === openMessage.associatedDeadlineId) || null;
  }, [openMessage, store.deadlines]);

  const settingsCounts = useMemo(
    () => ({
      totalMessages: store.messages.length,
      sampleMessages: store.messages.filter((m) => m.sourceType === SourceType.SAMPLE).length,
      manualMessages: store.messages.filter((m) => m.sourceType === SourceType.MANUAL).length,
      deadlines: store.deadlines.length,
      exams: store.exams.length,
      events: store.events.length,
    }),
    [store.messages, store.deadlines, store.exams, store.events]
  );

  const handleNavigate = (tab: NavDestination, options?: { category?: MessageCategory }) => {
    stopSpeaking();
    speech.clearError();
    setInboxInitialCategory(options?.category ?? null);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.kind === 'MESSAGE') {
        await store.deleteMessage(deleteTarget.item.id);
        if (openMessageId === deleteTarget.item.id) setOpenMessageId(null);
        notify(t('toasts.messageDeleted'));
      } else if (deleteTarget.kind === 'DEADLINE') {
        await store.deleteDeadline(deleteTarget.item.id);
        notify(t('toasts.deadlineDeleted'));
      } else if (deleteTarget.kind === 'EXAM') {
        await store.deleteExam(deleteTarget.item.id);
        notify(t('toasts.examDeleted'));
      } else if (deleteTarget.kind === 'EVENT') {
        await store.deleteEvent(deleteTarget.item.id);
        notify(t('toasts.eventDeleted'));
      }
      setDeleteTarget(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : t('toasts.genericError'), 'info');
    }
  };

  const handleCompleteOnboarding = async () => {
    setOnboardingOpen(false);
    stopSpeaking();
    if (!store.settings.onboardingCompleted) {
      try {
        await store.updateSettings({ ...store.settings, onboardingCompleted: true });
      } catch {
        // non-blocking
      }
    }
  };

  const handleSelectLanguageFromOnboarding = (selected: AppLanguage) => {
    void i18n.changeLanguage(selected);
    document.documentElement.lang = selected;
    void store.updateSettings({ ...store.settings, preferredLanguage: selected });
    void store.updateUser({ ...store.user, preferredLanguage: selected });
  };

  const deleteKindLabel = (kind?: DeleteTarget extends infer T ? (T extends { kind: infer K } ? K : never) : never) => {
    switch (kind) {
      case 'MESSAGE':
        return t('confirm.kindMessage');
      case 'DEADLINE':
        return t('confirm.kindDeadline');
      case 'EXAM':
        return t('confirm.kindExam');
      case 'EVENT':
        return t('confirm.kindEvent');
      default:
        return t('confirm.kindMessage');
    }
  };

  const speechErrorText = useMemo(() => {
    if (!speech.error) return null;
    if (speech.error.kind === 'unsupported') {
      return t('tts.unsupported');
    }
    if (speech.error.kind === 'missing_voice') {
      return t('tts.missingVoice', {
        langName: LANGUAGE_NATIVE_NAME[speech.error.language] || speech.error.language,
      });
    }
    return t('toasts.genericError');
  }, [speech.error, t]);

  if (store.loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-3" aria-label={t('loadingApp')}>
          <div className="h-6 w-40 rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
          <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
        </div>
      </div>
    );
  }

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={(tab) => handleNavigate(tab)}
      onAddMessage={() => {
        setEditingMessage(null);
        setMessageModalOpen(true);
      }}
      unreadCount={unreadCount}
      darkMode={store.settings.darkModeEnabled}
      onToggleDarkMode={() =>
        void store
          .updateSettings({
            ...store.settings,
            darkModeEnabled: !store.settings.darkModeEnabled,
          })
          .catch(() => notify(t('toasts.themeSaveError'), 'info'))
      }
    >
      {/* Database / Network Error Banner */}
      {store.error && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-rose-800 dark:text-rose-200"
        >
          <span>{store.error}</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void store.reloadAll()}
              className="min-h-9 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium cursor-pointer"
            >
              {t('common.retry')}
            </button>
            <button
              type="button"
              onClick={store.clearError}
              className="min-h-9 px-2.5 rounded-lg text-xs font-medium hover:bg-rose-100 dark:hover:bg-rose-900/40 cursor-pointer"
            >
              {t('common.dismiss')}
            </button>
          </div>
        </div>
      )}

      {/* Friendly Missing Voice / TTS Alert Banner */}
      {speechErrorText && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 flex items-start justify-between gap-3 text-sm text-amber-900 dark:text-amber-100"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <VolumeX className="w-4 h-4 mt-0.5 shrink-0 text-amber-700 dark:text-amber-400" />
            <p className="leading-relaxed break-words">{speechErrorText}</p>
          </div>
          <button
            type="button"
            onClick={speech.clearError}
            aria-label={t('common.dismiss')}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-amber-100 dark:hover:bg-amber-900/40 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeTab === NavDestination.HOME && (
        <HomeDashboard
          user={store.user}
          language={lang}
          voiceOutputEnabled={store.settings.voiceOutputEnabled}
          preferredSpeechLanguage={preferredSpeechLang}
          messages={store.messages}
          deadlines={store.deadlines}
          exams={store.exams}
          onNavigate={handleNavigate}
          onAddMessage={() => {
            setEditingMessage(null);
            setMessageModalOpen(true);
          }}
          onAddDeadline={() => {
            setEditingDeadline(null);
            setSeedDeadlineMessage(null);
            setDeadlineModalOpen(true);
          }}
          onAddExam={() => {
            setEditingExam(null);
            setExamModalOpen(true);
          }}
          onOpenMessage={(msg) => setOpenMessageId(msg.id)}
          onToggleDeadlineComplete={async (dl) => {
            await store.upsertDeadline({ ...dl, isCompleted: !dl.isCompleted });
            notify(dl.isCompleted ? t('toasts.deadlinePending') : t('toasts.deadlineCompleted'));
          }}
        />
      )}

      {activeTab === NavDestination.INBOX && (
        <InboxView
          language={lang}
          voiceOutputEnabled={store.settings.voiceOutputEnabled}
          preferredSpeechLanguage={preferredSpeechLang}
          messages={store.messages}
          deadlines={store.deadlines}
          initialCategory={inboxInitialCategory}
          onAddMessage={() => {
            setEditingMessage(null);
            setMessageModalOpen(true);
          }}
          onOpenMessage={(msg) => setOpenMessageId(msg.id)}
          onToggleRead={async (msg) => {
            await store.updateMessage({ ...msg, isRead: !msg.isRead });
          }}
          onToggleFavourite={async (msg) => {
            await store.updateMessage({ ...msg, isFavourite: !msg.isFavourite });
          }}
          onDeleteMessage={(msg) => setDeleteTarget({ kind: 'MESSAGE', item: msg })}
        />
      )}

      {activeTab === NavDestination.DEADLINES && (
        <DeadlinesView
          language={lang}
          voiceOutputEnabled={store.settings.voiceOutputEnabled}
          preferredSpeechLanguage={preferredSpeechLang}
          deadlines={store.deadlines}
          onBackHome={() => handleNavigate(NavDestination.HOME)}
          onAddDeadline={() => {
            setEditingDeadline(null);
            setSeedDeadlineMessage(null);
            setDeadlineModalOpen(true);
          }}
          onEditDeadline={(dl) => {
            setEditingDeadline(dl);
            setSeedDeadlineMessage(null);
            setDeadlineModalOpen(true);
          }}
          onDeleteDeadline={(dl) => setDeleteTarget({ kind: 'DEADLINE', item: dl })}
          onToggleComplete={async (dl) => {
            await store.upsertDeadline({ ...dl, isCompleted: !dl.isCompleted });
            notify(dl.isCompleted ? t('toasts.deadlinePending') : t('toasts.deadlineCompleted'));
          }}
        />
      )}

      {activeTab === NavDestination.CALENDAR && (
        <CalendarView
          language={lang}
          voiceOutputEnabled={store.settings.voiceOutputEnabled}
          preferredSpeechLanguage={preferredSpeechLang}
          events={store.events}
          deadlines={store.deadlines}
          exams={store.exams}
          onAddEvent={(defaultDate) => {
            setEditingEvent(null);
            setEventDefaultDate(defaultDate);
            setEventModalOpen(true);
          }}
          onEditEvent={(evt) => {
            setEditingEvent(evt);
            setEventDefaultDate(evt.startDate);
            setEventModalOpen(true);
          }}
          onDeleteEvent={(evt) => setDeleteTarget({ kind: 'EVENT', item: evt })}
          onToggleEventComplete={async (evt) => {
            await store.upsertEvent({ ...evt, isCompleted: !evt.isCompleted });
          }}
          onNotify={(text) => notify(text, 'info')}
        />
      )}

      {activeTab === NavDestination.EXAMS && (
        <ExamsView
          language={lang}
          voiceOutputEnabled={store.settings.voiceOutputEnabled}
          preferredSpeechLanguage={preferredSpeechLang}
          exams={store.exams}
          onAddExam={() => {
            setEditingExam(null);
            setExamModalOpen(true);
          }}
          onEditExam={(exam) => {
            setEditingExam(exam);
            setExamModalOpen(true);
          }}
          onDeleteExam={(exam) => setDeleteTarget({ kind: 'EXAM', item: exam })}
          onToggleComplete={async (exam) => {
            await store.upsertExam({ ...exam, isCompleted: !exam.isCompleted });
            notify(exam.isCompleted ? t('toasts.examUpcoming') : t('toasts.examCompleted'));
          }}
        />
      )}

      {activeTab === NavDestination.SETTINGS && (
        <SettingsView
          user={store.user}
          settings={store.settings}
          groups={store.groups}
          authUser={store.authUser}
          aiStatus={store.aiStatus}
          counts={settingsCounts}
          onSaveUser={(u) => void store.updateUser(u)}
          onSaveSettings={(s) => void store.updateSettings(s)}
          onSaveGroup={async (g) => {
            await store.saveGroup(g);
          }}
          onDeleteGroup={async (id) => {
            await store.deleteGroup(id);
          }}
          onOpenAuthModal={() => setAuthModalOpen(true)}
          onLogout={() => {
            store.logout();
            notify(t('auth.signOut'));
          }}
          onLoadSampleData={store.loadSampleData}
          onClearSampleData={store.clearSampleData}
          onExportBackup={store.exportBackup}
          onImportBackup={store.importBackup}
          onReplayOnboarding={() => setOnboardingOpen(true)}
          onNotify={(text) => notify(text)}
        />
      )}

      {/* Message Detail Modal */}
      <MessageDetailModal
        message={openMessage}
        linkedDeadline={linkedDeadline}
        language={lang}
        voiceOutputEnabled={store.settings.voiceOutputEnabled}
        preferredSpeechLanguage={preferredSpeechLang}
        geminiConfigured={Boolean(store.aiStatus?.configured)}
        onClose={() => setOpenMessageId(null)}
        onUpdateMessage={async (updated) => {
          await store.updateMessage(updated);
          notify(t('toasts.messageUpdated'));
        }}
        onConfirmCategory={async (id, category) => {
          try {
            await store.confirmMessageCategory(id, category);
            notify(t('phase2.categoryLocked'));
          } catch (err) {
            notify(err instanceof Error ? err.message : t('toasts.genericError'), 'info');
          }
        }}
        onClassifyMessage={async (msg, mode) => {
          try {
            const res = await store.classifyMessage(msg, mode);
            notify(
              `${res.engine}: ${t(`categories.${res.result.category}`)} (${Math.round(res.result.confidence * 100)}%)`
            );
          } catch (err) {
            notify(err instanceof Error ? err.message : t('toasts.genericError'), 'info');
          }
        }}
        onEditMessage={(msg) => {
          setEditingMessage(msg);
          setMessageModalOpen(true);
        }}
        onDeleteMessage={(msg) => setDeleteTarget({ kind: 'MESSAGE', item: msg })}
        onCreateDeadlineFromMessage={(msg) => {
          setEditingDeadline(null);
          setSeedDeadlineMessage(msg);
          setDeadlineModalOpen(true);
        }}
        onReviewCalendarDeadline={(msg) => {
          setConfirmCalMessage(msg);
        }}
      />

      {/* Entity Form Modals */}
      <MessageFormModal
        open={messageModalOpen}
        editing={editingMessage}
        onClose={() => setMessageModalOpen(false)}
        onSave={async (data) => {
          await store.upsertMessage(data);
          notify(data.id ? t('toasts.messageUpdated') : t('toasts.messageSaved'));
        }}
      />

      <DeadlineFormModal
        open={deadlineModalOpen}
        editing={editingDeadline}
        seedFromMessage={seedDeadlineMessage}
        onClose={() => {
          setDeadlineModalOpen(false);
          setSeedDeadlineMessage(null);
        }}
        onSave={async (data) => {
          const saved = await store.upsertDeadline(data);
          if (seedDeadlineMessage) {
            await store.updateMessage({
              ...seedDeadlineMessage,
              associatedDeadlineId: saved.id,
            });
          }
          notify(data.id ? t('toasts.deadlineUpdated') : t('toasts.deadlineSaved'));
        }}
      />

      <ExamFormModal
        open={examModalOpen}
        editing={editingExam}
        onClose={() => setExamModalOpen(false)}
        onSave={async (data) => {
          await store.upsertExam(data);
          notify(data.id ? t('toasts.examUpdated') : t('toasts.examSaved'));
        }}
      />

      <EventFormModal
        open={eventModalOpen}
        editing={editingEvent}
        defaultDate={eventDefaultDate}
        onClose={() => setEventModalOpen(false)}
        onSave={async (data) => {
          await store.upsertEvent(data);
          notify(data.id ? t('toasts.eventUpdated') : t('toasts.eventSaved'));
        }}
      />

      {/* 5-step Onboarding Modal */}
      <OnboardingModal
        open={onboardingOpen}
        language={lang}
        preferredSpeechLanguage={preferredSpeechLang}
        onSelectLanguage={handleSelectLanguageFromOnboarding}
        onComplete={() => void handleCompleteOnboarding()}
      />

      {/* Calendar Deadline Confirmation Modal */}
      <DeadlineConfirmModal
        open={Boolean(confirmCalMessage)}
        message={confirmCalMessage}
        onConfirm={async (payload) => {
          try {
            const res = await store.confirmDeadlineCalendar(payload);
            setConfirmCalMessage(null);
            notify(
              res.duplicatePrevented
                ? t('toasts.deadlineUpdated')
                : t('calendarConfirm.confirmButton')
            );
          } catch (err) {
            notify(err instanceof Error ? err.message : t('toasts.genericError'), 'info');
          }
        }}
        onCancel={() => setConfirmCalMessage(null)}
      />

      {/* Account & RBAC Modal */}
      <AuthModal
        open={authModalOpen}
        language={lang}
        authStatus={store.authStatus}
        onClose={() => setAuthModalOpen(false)}
        onLogin={async (payload) => {
          await store.login(payload);
          notify(t('auth.signIn'));
        }}
        onRegisterStudent={async (payload) => {
          await store.registerStudent(payload);
          notify(t('auth.createAccount'));
        }}
        onClaimAdmin={async (payload) => {
          await store.claimAdmin(payload);
          notify(t('auth.claimAdminButton'));
        }}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t('confirm.deleteTitle', { kind: deleteKindLabel(deleteTarget?.kind) })}
        description={
          deleteTarget ? t('confirm.deleteDesc', { title: deleteTarget.item.title }) : ''
        }
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        destructive
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </AppShell>
  );
}
