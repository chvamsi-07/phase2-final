import React, { useEffect, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppLanguage, AuthStatusResponse } from '../types/entities';

interface AuthModalProps {
  open: boolean;
  language: AppLanguage;
  authStatus: AuthStatusResponse | null;
  onClose: () => void;
  onLogin: (payload: { email: string; password: string }) => Promise<void>;
  onRegisterStudent: (payload: {
    email: string;
    password: string;
    displayName: string;
    preferredLanguage: AppLanguage;
  }) => Promise<void>;
  onClaimAdmin: (payload: {
    email: string;
    password: string;
    displayName: string;
    preferredLanguage: AppLanguage;
    adminPasscode?: string;
  }) => Promise<void>;
}

type AuthTab = 'login' | 'register' | 'admin';

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  language,
  authStatus,
  onClose,
  onLogin,
  onRegisterStudent,
  onClaimAdmin,
}) => {
  const { t } = useTranslation();
  const [tab, setTab] = useState<AuthTab>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [adminPasscode, setAdminPasscode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setError(null);
      setPassword('');
      setAdminPasscode('');
    }
  }, [open, tab]);

  if (!open) return null;

  const canClaimAdmin = !authStatus?.hasAdmin || authStatus.adminPasscodeRequired;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (tab === 'login') {
        await onLogin({ email, password });
      } else if (tab === 'register') {
        await onRegisterStudent({ email, password, displayName, preferredLanguage: language });
      } else {
        await onClaimAdmin({
          email,
          password,
          displayName: displayName || 'Admin',
          preferredLanguage: language,
          adminPasscode: adminPasscode || undefined,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.genericError'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/60 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h2 id="auth-modal-title" className="text-base font-semibold text-slate-900 dark:text-white">
              {t('auth.title')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.cancel')}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs font-medium">
            <button
              type="button"
              onClick={() => setTab('login')}
              className={`min-h-9 rounded-lg transition-colors cursor-pointer ${
                tab === 'login'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t('auth.signIn')}
            </button>
            <button
              type="button"
              onClick={() => setTab('register')}
              className={`min-h-9 rounded-lg transition-colors cursor-pointer ${
                tab === 'register'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t('auth.studentSignup')}
            </button>
            <button
              type="button"
              onClick={() => setTab('admin')}
              disabled={!canClaimAdmin}
              className={`min-h-9 rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                tab === 'admin'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t('auth.adminSetup')}
            </button>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {tab === 'login'
              ? t('auth.loginDesc')
              : tab === 'register'
              ? t('auth.registerDesc')
              : t('auth.adminSetupDesc')}
          </p>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
            {tab !== 'login' && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t('settings.fullName')}
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {t('auth.emailLabel')}
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {t('auth.passwordLabel')}
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={tab === 'login' ? 1 : 8}
                autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>

            {tab === 'admin' && authStatus?.adminPasscodeRequired && (
              <div>
                <label htmlFor="auth-passcode" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t('auth.adminPasscodeLabel')}
                </label>
                <input
                  id="auth-passcode"
                  type="password"
                  required
                  value={adminPasscode}
                  onChange={(e) => setAdminPasscode(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium cursor-pointer disabled:opacity-50"
            >
              {submitting
                ? t('common.saving')
                : tab === 'login'
                ? t('auth.signIn')
                : tab === 'register'
                ? t('auth.createAccount')
                : t('auth.claimAdminButton')}
            </button>
          </form>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {t('auth.memoryTokenNotice')}
          </p>
        </div>
      </div>
    </div>
  );
};
