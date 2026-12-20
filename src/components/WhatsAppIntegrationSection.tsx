import React, { useEffect, useState } from 'react';
import { AlertTriangle, MessageSquareLock, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SUPPORTED_WHATSAPP_PACKAGES, WhatsAppGroupEntity } from '../types/entities';
import { isAmbiguousGroupName, normalizeGroupIdentity, stableHashHex } from '../utils/dedupe';
import {
  NotificationAccessStatus,
  getNotificationAccessStatus,
  openAndroidNotificationSettings,
} from '../utils/nativeBridge';

interface WhatsAppIntegrationSectionProps {
  groups: WhatsAppGroupEntity[];
  onSaveGroup: (group: WhatsAppGroupEntity) => Promise<void>;
  onDeleteGroup: (id: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

export const WhatsAppIntegrationSection: React.FC<WhatsAppIntegrationSectionProps> = ({
  groups,
  onSaveGroup,
  onDeleteGroup,
  onNotify,
}) => {
  const { t } = useTranslation();
  const [accessStatus, setAccessStatus] = useState<NotificationAccessStatus>({
    available: false,
    granted: false,
    platform: 'web',
    supportedPackages: [SUPPORTED_WHATSAPP_PACKAGES.STANDARD, SUPPORTED_WHATSAPP_PACKAGES.BUSINESS],
  });
  const [newGroupName, setNewGroupName] = useState('');
  const [newPackage, setNewPackage] = useState<string>(SUPPORTED_WHATSAPP_PACKAGES.STANDARD);

  useEffect(() => {
    void getNotificationAccessStatus().then(setAccessStatus);
  }, []);

  const handleOpenSettings = async () => {
    const opened = await openAndroidNotificationSettings();
    if (!opened) {
      onNotify(t('whatsapp.webOnlyNotice'));
    }
  };

  const handleAddGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newGroupName.trim();
    if (!cleaned) return;
    const id = `grp_${stableHashHex(normalizeGroupIdentity(cleaned, newPackage))}`;
    const now = Date.now();
    await onSaveGroup({
      id,
      groupName: cleaned,
      packageName: newPackage,
      isSelected: !isAmbiguousGroupName(cleaned),
      isAmbiguous: isAmbiguousGroupName(cleaned),
      messageCount: 0,
      lastSeenAt: now,
      createdAt: now,
    });
    setNewGroupName('');
    onNotify(t('whatsapp.groupAdded'));
  };

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
      <div className="flex items-start gap-3">
        <MessageSquareLock className="w-5 h-5 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {t('whatsapp.title')}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {t('whatsapp.consentExplanation')}
          </p>
        </div>
      </div>

      {/* Honest Platform & Permission Status */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <p className="text-xs font-semibold text-slate-900 dark:text-white">
            {t('whatsapp.permissionStatusLabel')}:{' '}
            <span
              className={
                accessStatus.granted
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : accessStatus.available
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-slate-600 dark:text-slate-300'
              }
            >
              {accessStatus.granted
                ? t('whatsapp.statusGranted')
                : accessStatus.available
                ? t('whatsapp.statusNotGranted')
                : t('whatsapp.statusWebUnavailable')}
            </span>
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {accessStatus.available ? t('whatsapp.androidReadyNote') : t('whatsapp.webOnlyNotice')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleOpenSettings()}
          className="min-h-10 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium whitespace-nowrap cursor-pointer shrink-0"
        >
          {t('whatsapp.enableButton')}
        </button>
      </div>

      {/* Add Group Form */}
      <form onSubmit={(e) => void handleAddGroup(e)} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <input
          type="text"
          value={newGroupName}
          onChange={(e) => setNewGroupName(e.target.value)}
          placeholder={t('whatsapp.groupNamePlaceholder')}
          aria-label={t('whatsapp.groupNamePlaceholder')}
          className="sm:col-span-6 h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
        />
        <select
          value={newPackage}
          onChange={(e) => setNewPackage(e.target.value)}
          aria-label={t('whatsapp.packageLabel')}
          className="sm:col-span-4 h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white cursor-pointer"
        >
          <option value={SUPPORTED_WHATSAPP_PACKAGES.STANDARD}>WhatsApp</option>
          <option value={SUPPORTED_WHATSAPP_PACKAGES.BUSINESS}>WhatsApp Business</option>
        </select>
        <button
          type="submit"
          className="sm:col-span-2 min-h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>{t('common.add')}</span>
        </button>
      </form>

      {/* Group List */}
      {groups.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {t('whatsapp.noGroupsYet')}
        </p>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {groups.map((grp) => (
            <div
              key={grp.id}
              className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {grp.groupName}
                  </p>
                  {grp.isAmbiguous && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      {t('whatsapp.ambiguousWarning')}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {grp.packageName === SUPPORTED_WHATSAPP_PACKAGES.BUSINESS
                    ? 'WhatsApp Business'
                    : 'WhatsApp'}{' '}
                  · {t('whatsapp.capturedCount', { count: grp.messageCount })}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked={grp.isSelected}
                  aria-label={grp.groupName}
                  onClick={() => void onSaveGroup({ ...grp, isSelected: !grp.isSelected })}
                  className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer ${
                    grp.isSelected ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      grp.isSelected ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => void onDeleteGroup(grp.id)}
                  aria-label={t('common.delete')}
                  className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
