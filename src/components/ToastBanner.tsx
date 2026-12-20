import React from 'react';
import { CheckCircle2, Info, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'success' | 'info';
}

interface ToastBannerProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export const ToastBanner: React.FC<ToastBannerProps> = ({ toast, onDismiss }) => {
  const { t } = useTranslation();
  if (!toast) return null;
  const Icon = toast.tone === 'info' ? Info : CheckCircle2;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[76px] lg:bottom-6 right-4 left-4 sm:left-auto z-50 max-w-sm bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-xl px-4 py-3 shadow-lg flex items-center justify-between gap-3 transition-transform"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <Icon className="w-4 h-4 shrink-0 text-emerald-400 dark:text-emerald-600" />
        <p className="text-sm font-medium leading-snug">{toast.text}</p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t('toasts.dismissAria')}
        className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10 dark:hover:bg-slate-900/10 shrink-0 cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
