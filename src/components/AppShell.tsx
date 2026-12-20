import React from 'react';
import {
  CalendarDays,
  GraduationCap,
  Home,
  Inbox,
  Moon,
  Plus,
  Settings,
  Sun,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavDestination } from '../types/entities';

interface AppShellProps {
  activeTab: NavDestination;
  onSelectTab: (tab: NavDestination) => void;
  onAddMessage: () => void;
  unreadCount: number;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onSelectTab,
  onAddMessage,
  unreadCount,
  darkMode,
  onToggleDarkMode,
  children,
}) => {
  const { t } = useTranslation();

  const navItems: Array<{
    id: NavDestination;
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    count?: number;
  }> = [
    { id: NavDestination.HOME, label: t('nav.home'), icon: Home },
    { id: NavDestination.INBOX, label: t('nav.inbox'), icon: Inbox, count: unreadCount },
    { id: NavDestination.CALENDAR, label: t('nav.calendar'), icon: CalendarDays },
    { id: NavDestination.EXAMS, label: t('nav.exams'), icon: GraduationCap },
    { id: NavDestination.SETTINGS, label: t('nav.settings'), icon: Settings },
  ];

  const isNavActive = (id: NavDestination) =>
    activeTab === id || (activeTab === NavDestination.DEADLINES && id === NavDestination.HOME);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row overflow-x-hidden">
      {/* Desktop Sidebar Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-6">
        <div className="px-2 mb-6">
          <button
            type="button"
            onClick={() => onSelectTab(NavDestination.HOME)}
            className="text-left group focus-visible:rounded-md cursor-pointer"
          >
            <span className="block text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              {t('appName')}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={onAddMessage}
          className="mb-6 w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 active:scale-[0.98] text-slate-900 dark:text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0 text-indigo-600 dark:text-indigo-400" strokeWidth={2.2} />
          <span className="truncate">{t('home.addMessage')}</span>
        </button>

        <nav aria-label={t('nav.primaryLabel')} className="flex-1 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full h-11 px-3 rounded-xl flex items-center justify-between text-sm transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white font-medium'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={active ? 2.2 : 1.8} />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span className="font-mono text-xs tabular-nums text-indigo-700 dark:text-indigo-300 ml-2">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="pt-4 mt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between px-2 gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {darkMode ? t('theme.dark') : t('theme.light')}
          </span>
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? t('theme.switchToLight') : t('theme.switchToDark')}
            className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </aside>

      {/* Mobile Compact Top Header (h-14 = 56px) */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onSelectTab(NavDestination.HOME)}
          className="text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap truncate min-w-0 cursor-pointer"
        >
          {t('appName')}
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? t('theme.switchToLight') : t('theme.switchToDark')}
            className="w-11 h-11 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {darkMode ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
          </button>
          {activeTab !== NavDestination.HOME && activeTab !== NavDestination.SETTINGS && (
            <button
              type="button"
              onClick={onAddMessage}
              aria-label={t('home.addMessage')}
              className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-medium flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
              <span>{t('nav.messageShort')}</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 pb-24 lg:pb-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 lg:py-8">
          {children}
        </div>
      </main>

      {/* Mobile Fixed 5-Tab Bottom Navigation (h-16 = 64px) */}
      <nav
        aria-label={t('nav.mobileLabel')}
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-5 min-h-16 max-w-lg mx-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                aria-label={
                  typeof item.count === 'number' && item.count > 0
                    ? `${item.label}, ${t('nav.unreadSuffix', { count: item.count })}`
                    : item.label
                }
                className={`relative flex flex-col items-center justify-center min-h-[52px] px-0.5 py-1.5 transition-colors cursor-pointer min-w-0 ${
                  active
                    ? 'text-indigo-700 dark:text-indigo-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span className="relative flex items-center justify-center">
                  <Icon className="w-5 h-5" strokeWidth={active ? 2.3 : 1.75} />
                  {typeof item.count === 'number' && item.count > 0 && (
                    <span className="absolute -top-1 -right-3 font-mono text-[10px] leading-none font-semibold text-indigo-700 dark:text-indigo-300 tabular-nums">
                      {item.count > 99 ? '99+' : item.count}
                    </span>
                  )}
                </span>
                <span
                  className={`mt-1 text-[10px] leading-tight text-center truncate max-w-full ${
                    active ? 'font-semibold' : 'font-medium'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
