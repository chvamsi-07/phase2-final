import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Shield } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AdminStatsResponse, CampusSyncRepository } from '../db/campusSyncDb';
import { AuditLogEntity, AuthRole, AuthUserPublic } from '../types/entities';

interface AdminAuditSectionProps {
  currentUser: AuthUserPublic;
  onNotify: (msg: string) => void;
}

export const AdminAuditSection: React.FC<AdminAuditSectionProps> = ({ currentUser, onNotify }) => {
  const { t } = useTranslation();
  const [logs, setLogs] = useState<AuditLogEntity[]>([]);
  const [users, setUsers] = useState<AuthUserPublic[]>([]);
  const [stats, setStats] = useState<AdminStatsResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [auditRes, usersRes, statsRes] = await Promise.all([
        CampusSyncRepository.listAuditLogs(40),
        CampusSyncRepository.listAdminUsers(),
        CampusSyncRepository.getAdminStats(),
      ]);
      setLogs(auditRes.logs);
      setUsers(usersRes.users);
      setStats(statsRes);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t('auth.genericError'));
    } finally {
      setLoading(false);
    }
  }, [onNotify, t]);

  useEffect(() => {
    if (currentUser.role === AuthRole.ADMIN) {
      void loadAll();
    }
  }, [currentUser.role, loadAll]);

  const handleRoleToggle = async (target: AuthUserPublic) => {
    const nextRole = target.role === AuthRole.ADMIN ? AuthRole.STUDENT : AuthRole.ADMIN;
    try {
      await CampusSyncRepository.updateAdminUserRole(target.id, nextRole);
      onNotify(t('admin.roleUpdated'));
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t('auth.genericError'));
    }
  };

  if (currentUser.role !== AuthRole.ADMIN) return null;

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Shield className="w-5 h-5 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {t('admin.title')}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {t('admin.desc')}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="min-h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{t('common.refresh')}</span>
        </button>
      </div>

      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <span className="block text-slate-500 dark:text-slate-400">{t('admin.statUsers')}</span>
            <span className="mt-1 block font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
              {stats.authUsersCount}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <span className="block text-slate-500 dark:text-slate-400">{t('admin.statGroups')}</span>
            <span className="mt-1 block font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
              {stats.selectedGroupsCount} / {stats.totalGroupsCount}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <span className="block text-slate-500 dark:text-slate-400">{t('admin.statReminders')}</span>
            <span className="mt-1 block font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
              {stats.scheduledRemindersCount}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <span className="block text-slate-500 dark:text-slate-400">{t('admin.statAudit')}</span>
            <span className="mt-1 block font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
              {stats.auditLogCount}
            </span>
          </div>
        </div>
      )}

      {/* Users Table */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          {t('admin.usersHeading')}
        </h3>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-100 dark:border-slate-800 rounded-xl">
          {users.map((u) => (
            <div key={u.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <p className="font-medium text-slate-900 dark:text-white">{u.displayName}</p>
                <p className="text-slate-500 dark:text-slate-400 truncate">{u.email}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono text-[11px] text-indigo-700 dark:text-indigo-400 uppercase">
                  {u.role}
                </span>
                {u.id !== currentUser.id && (
                  <button
                    type="button"
                    onClick={() => void handleRoleToggle(u)}
                    className="min-h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {u.role === AuthRole.ADMIN ? t('admin.makeStudent') : t('admin.makeAdmin')}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          {t('admin.auditHeading')}
        </h3>
        <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-slate-800">
          <table className="w-full text-left text-[11px]">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-2 px-3 font-medium">{t('admin.colAction')}</th>
                <th className="py-2 px-3 font-medium">{t('admin.colRole')}</th>
                <th className="py-2 px-3 font-medium">{t('admin.colResult')}</th>
                <th className="py-2 px-3 font-medium">{t('admin.colTime')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {logs.map((entry) => (
                <tr key={entry.id}>
                  <td className="py-2 px-3 font-mono text-slate-800 dark:text-slate-200 whitespace-nowrap">
                    {entry.action}
                  </td>
                  <td className="py-2 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {entry.role}
                  </td>
                  <td
                    className={`py-2 px-3 font-medium whitespace-nowrap ${
                      entry.result === 'SUCCESS'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {entry.result}
                  </td>
                  <td className="py-2 px-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {new Date(entry.timestamp).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          {t('admin.privacyNote')}
        </p>
      </div>
    </section>
  );
};
