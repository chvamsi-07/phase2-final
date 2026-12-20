import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Database,
  Download,
  Globe,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LANGUAGE_OPTIONS } from '../i18n';
import {
  AiStatusResponse,
  AppLanguage,
  AppSettingsEntity,
  AuthUserPublic,
  CampusSyncBackup,
  PreferredSpeechLanguage,
  UserEntity,
  WhatsAppGroupEntity,
} from '../types/entities';
import {
  VoiceStatusInfo,
  checkVoiceAvailability,
  useSpeechPlayback,
} from '../utils/tts';
import { AdminAuditSection } from './AdminAuditSection';
import { ConfirmDialog } from './ConfirmDialog';
import { WhatsAppIntegrationSection } from './WhatsAppIntegrationSection';

interface SettingsViewProps {
  user: UserEntity;
  settings: AppSettingsEntity;
  groups: WhatsAppGroupEntity[];
  authUser: AuthUserPublic | null;
  aiStatus: AiStatusResponse | null;
  counts: {
    totalMessages: number;
    sampleMessages: number;
    manualMessages: number;
    deadlines: number;
    exams: number;
    events: number;
  };
  onSaveUser: (user: UserEntity) => void;
  onSaveSettings: (settings: AppSettingsEntity) => void;
  onSaveGroup: (group: WhatsAppGroupEntity) => Promise<void>;
  onDeleteGroup: (id: string) => Promise<void>;
  onOpenAuthModal: () => void;
  onLogout: () => void;
  onLoadSampleData: () => Promise<void>;
  onClearSampleData: () => Promise<void>;
  onExportBackup: () => Promise<CampusSyncBackup>;
  onImportBackup: (backup: CampusSyncBackup) => Promise<void>;
  onReplayOnboarding: () => void;
  onNotify: (msg: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  settings,
  groups,
  authUser,
  aiStatus,
  counts,
  onSaveUser,
  onSaveSettings,
  onSaveGroup,
  onDeleteGroup,
  onOpenAuthModal,
  onLogout,
  onLoadSampleData,
  onClearSampleData,
  onExportBackup,
  onImportBackup,
  onReplayOnboarding,
  onNotify,
}) => {
  const { t } = useTranslation();
  const speech = useSpeechPlayback();
  const [studentName, setStudentName] = useState(user.studentName);
  const [role, setRole] = useState(user.role);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [voiceStatuses, setVoiceStatuses] = useState<Record<AppLanguage, VoiceStatusInfo> | null>(
    null
  );
  const [checkingVoices, setCheckingVoices] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setStudentName(user.studentName);
    setRole(user.role);
  }, [user.studentName, user.role]);

  const handleProfileSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = studentName.trim();
    if (!trimmed) return;
    onSaveUser({ ...user, studentName: trimmed, role: role.trim() || 'Student' });
    onNotify(t('toasts.profileSaved'));
  };

  const handleSelectLanguage = (lang: AppLanguage) => {
    onSaveSettings({ ...settings, preferredLanguage: lang });
    onSaveUser({ ...user, preferredLanguage: lang });
    onNotify(t('toasts.languageUpdated'));
  };

  const handleCheckVoices = async () => {
    setCheckingVoices(true);
    try {
      const result = await checkVoiceAvailability();
      setVoiceStatuses(result);
    } finally {
      setCheckingVoices(false);
    }
  };

  const isTestingVoice =
    speech.activeId === 'settings-voice-test' && speech.status !== 'idle';

  const handleTestVoice = () => {
    if (isTestingVoice) {
      speech.stop();
      return;
    }
    const targetSpeechLang =
      settings.preferredSpeechLanguage === 'AUTO'
        ? settings.preferredLanguage
        : settings.preferredSpeechLanguage;
    void speech.speak(
      'settings-voice-test',
      t('tts.samplePhrase'),
      targetSpeechLang,
      settings.preferredLanguage
    );
  };

  const handleExport = async () => {
    const backup = await onExportBackup();
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `campus-sync-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify(t('toasts.backupExported'));
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as CampusSyncBackup;
      if (!parsed || !Array.isArray(parsed.messages)) {
        onNotify(t('toasts.backupInvalid'));
        return;
      }
      await onImportBackup(parsed);
      onNotify(t('toasts.backupRestored'));
    } catch {
      onNotify(t('toasts.backupReadError'));
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const toggleSetting = (key: keyof AppSettingsEntity) => {
    const current = settings[key];
    if (typeof current !== 'boolean') return;
    if (key === 'voiceOutputEnabled' && current === true) {
      speech.stop();
    }
    onSaveSettings({ ...settings, [key]: !current });
  };

  const engineLabel =
    speech.engine === 'native'
      ? t('tts.nativeEngine')
      : speech.engine === 'web'
      ? t('tts.webEngine')
      : t('tts.unsupported');

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t('settings.title')}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {t('settings.subtitle')}
        </p>
      </div>

      {/* Language & Accessibility Section */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
        <div className="flex items-start gap-3">
          <Globe className="w-5 h-5 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {t('settings.languageSectionTitle')}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {t('settings.languageSectionDesc')}
            </p>
          </div>
        </div>

        {/* Native Language Switcher Buttons */}
        <div>
          <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            {t('settings.appLanguage')}
          </span>
          <div
            role="radiogroup"
            aria-label={t('settings.appLanguage')}
            className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
          >
            {LANGUAGE_OPTIONS.map((opt) => {
              const selected = settings.preferredLanguage === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => handleSelectLanguage(opt.code)}
                  className={`min-h-[46px] px-4 rounded-xl border text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    selected
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-800 font-semibold dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-200'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{opt.nativeName}</span>
                  {selected && <Check className="w-4 h-4 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* TTS Enable Toggle */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              {t('settings.ttsToggleTitle')}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              {t('settings.ttsToggleDesc')}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.voiceOutputEnabled}
            aria-label={t('settings.ttsToggleTitle')}
            onClick={() => toggleSetting('voiceOutputEnabled')}
            className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
              settings.voiceOutputEnabled ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                settings.voiceOutputEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Preferred Speech Language + Actions */}
        <div className="space-y-3">
          <div className="max-w-sm">
            <label
              htmlFor="preferred-speech-lang"
              className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
            >
              {t('settings.preferredSpeechLang')}
            </label>
            <select
              id="preferred-speech-lang"
              value={settings.preferredSpeechLanguage || 'AUTO'}
              onChange={(e) =>
                onSaveSettings({
                  ...settings,
                  preferredSpeechLanguage: e.target.value as PreferredSpeechLanguage,
                })
              }
              className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white cursor-pointer"
            >
              <option value="AUTO">{t('settings.speechLangAuto')}</option>
              <option value={AppLanguage.EN}>{t('settings.speechLangEn')}</option>
              <option value={AppLanguage.TE}>{t('settings.speechLangTe')}</option>
              <option value={AppLanguage.HI}>{t('settings.speechLangHi')}</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleTestVoice}
              disabled={!settings.voiceOutputEnabled}
              className={`min-h-11 px-4 rounded-xl text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                isTestingVoice
                  ? 'bg-rose-600 hover:bg-rose-700 text-white'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white'
              }`}
            >
              {isTestingVoice ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current shrink-0" />
                  <span>{t('settings.stopTestVoice')}</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4 shrink-0" />
                  <span>{t('settings.testVoice')}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleCheckVoices()}
              disabled={checkingVoices}
              className="min-h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${checkingVoices ? 'animate-spin' : ''}`} />
              <span>{t('settings.checkVoices')}</span>
            </button>
          </div>
        </div>

        {/* Voice Availability Status List */}
        {voiceStatuses && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                {t('settings.voiceAvailabilityTitle')}
              </p>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {engineLabel}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {LANGUAGE_OPTIONS.map((opt) => {
                const status = voiceStatuses[opt.code];
                return (
                  <div
                    key={opt.code}
                    className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-white">{opt.nativeName}</p>
                      <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {status.locale}
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-semibold shrink-0 ${
                        status.available
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {status.available ? t('settings.voiceAvailable') : t('settings.voiceMissing')}
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {t('settings.voiceInstallHelp')}
            </p>
          </div>
        )}

        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          {t('settings.playbackInfo')}
        </p>

        {/* Replay onboarding */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              {t('settings.replayOnboarding')}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t('settings.replayOnboardingDesc')}
            </p>
          </div>
          <button
            type="button"
            onClick={onReplayOnboarding}
            className="min-h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t('settings.replayOnboarding')}</span>
          </button>
        </div>
      </section>

      {/* Student Profile */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          {t('settings.profileTitle')}
        </h2>
        <form onSubmit={handleProfileSave} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="profile-name"
                className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
              >
                {t('settings.fullName')}
              </label>
              <input
                id="profile-name"
                type="text"
                required
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label
                htmlFor="profile-role"
                className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
              >
                {t('settings.programYear')}
              </label>
              <input
                id="profile-role"
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder={t('settings.programPlaceholder')}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>
          <button
            type="submit"
            className="min-h-10 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium cursor-pointer"
          >
            {t('common.save')}
          </button>
        </form>
      </section>

      {/* Appearance & Preferences */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          {t('settings.appearanceTitle')}
        </h2>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {[
            {
              key: 'darkModeEnabled' as const,
              title: t('settings.darkThemeTitle'),
              desc: t('settings.darkThemeDesc'),
            },
            {
              key: 'notificationsEnabled' as const,
              title: t('phase2.notificationsToggleTitle'),
              desc: t('phase2.notificationsToggleDesc'),
            },
            {
              key: 'dailyDigestEnabled' as const,
              title: t('settings.dailyDigestTitle'),
              desc: t('phase2.remindersDesc'),
            },
          ].map((item) => {
            const enabled = Boolean(settings[item.key]);
            return (
              <div
                key={item.key}
                className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{item.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{item.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={item.title}
                  onClick={() => toggleSetting(item.key)}
                  className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
                    enabled ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Local SQLite Database */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
        <div className="flex items-start gap-3">
          <Database className="w-5 h-5 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {t('settings.dbTitle')}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {t('settings.dbDesc', { dbFile: 'data/campus-sync.db' })}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <span className="block text-slate-500 dark:text-slate-400">{t('settings.statMessages')}</span>
            <span className="mt-1 block font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
              {counts.totalMessages}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <span className="block text-slate-500 dark:text-slate-400">{t('settings.statManual')}</span>
            <span className="mt-1 block font-mono text-lg font-semibold tabular-nums text-indigo-700 dark:text-indigo-400">
              {counts.manualMessages}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <span className="block text-slate-500 dark:text-slate-400">{t('settings.statSample')}</span>
            <span className="mt-1 block font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
              {counts.sampleMessages}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <span className="block text-slate-500 dark:text-slate-400">
              {t('settings.statDeadlinesExams')}
            </span>
            <span className="mt-1 block font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
              {counts.deadlines} / {counts.exams}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={async () => {
              await onLoadSampleData();
              onNotify(t('toasts.sampleLoaded'));
            }}
            className="min-h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{t('settings.loadSample')}</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="min-h-10 px-4 rounded-xl border border-rose-200 dark:border-rose-900/70 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t('settings.clearSample')}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExport()}
            className="min-h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t('settings.exportBackup')}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{t('settings.importBackup')}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
            aria-label={t('settings.importAria')}
          />
        </div>
      </section>

      {/* WhatsApp Notification Capture & Selected Groups */}
      <WhatsAppIntegrationSection
        groups={groups}
        onSaveGroup={onSaveGroup}
        onDeleteGroup={onDeleteGroup}
        onNotify={onNotify}
      />

      {/* Account & Role Access */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {t('auth.title')}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 break-words">
                {authUser
                  ? t('auth.signedInAs', { name: authUser.displayName, role: authUser.role })
                  : t('auth.notSignedIn')}
              </p>
            </div>
          </div>
          {authUser ? (
            <button
              type="button"
              onClick={onLogout}
              className="min-h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              {t('auth.signOut')}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="min-h-10 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium cursor-pointer shrink-0"
            >
              {t('auth.openAuthButton')}
            </button>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400">{t('phase2.aiStatusLabel')}</span>
          <span
            className={`font-medium ${
              aiStatus?.configured
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {aiStatus?.configured ? t('phase2.aiReady') : t('phase2.aiNotConfigured')}
          </span>
        </div>
      </section>

      {/* Admin-only Audit & Role Control */}
      {authUser && <AdminAuditSection currentUser={authUser} onNotify={onNotify} />}

      {/* Architecture Scope Notice */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          {t('settings.architectureTitle')}
        </h2>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {t('settings.architectureDesc')}
        </p>
      </section>

      <ConfirmDialog
        open={confirmClearOpen}
        title={t('settings.clearSampleTitle')}
        description={t('settings.clearSampleDesc', { count: counts.manualMessages })}
        confirmLabel={t('settings.clearSample')}
        cancelLabel={t('common.cancel')}
        destructive
        onConfirm={async () => {
          await onClearSampleData();
          setConfirmClearOpen(false);
          onNotify(t('toasts.sampleCleared'));
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
};
