import React from 'react';
import { Pause, Play, Square, Volume2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppLanguage, PreferredSpeechLanguage } from '../types/entities';
import { useSpeechPlayback } from '../utils/tts';

interface SpeakerButtonProps {
  id: string;
  text: string;
  labelTitle: string;
  voiceEnabled: boolean;
  preferredSpeechLanguage: PreferredSpeechLanguage;
  uiLanguage: AppLanguage;
  size?: 'sm' | 'md';
  showLabel?: boolean;
  showPause?: boolean;
  className?: string;
}

export const SpeakerButton: React.FC<SpeakerButtonProps> = ({
  id,
  text,
  labelTitle,
  voiceEnabled,
  preferredSpeechLanguage,
  uiLanguage,
  size = 'sm',
  showLabel = false,
  showPause = false,
  className = '',
}) => {
  const { t } = useTranslation();
  const speech = useSpeechPlayback();

  if (!voiceEnabled) return null;

  const isActive = speech.activeId === id && speech.status !== 'idle';
  const isPaused = isActive && speech.status === 'paused';

  const handleMainClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (isActive) {
      speech.stop();
    } else {
      void speech.speak(id, text, preferredSpeechLanguage, uiLanguage);
    }
  };

  const handlePauseToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (isPaused) {
      speech.resume();
    } else {
      speech.pause();
    }
  };

  const baseSize = showLabel
    ? 'h-10 px-3.5 rounded-xl gap-1.5 text-xs font-medium'
    : size === 'md'
    ? 'w-11 h-11 rounded-xl'
    : 'w-10 h-10 rounded-xl';

  return (
    <span className={`inline-flex items-center gap-1 shrink-0 ${className}`}>
      <button
        type="button"
        onClick={handleMainClick}
        aria-pressed={isActive}
        aria-label={
          isActive
            ? t('tts.stopAria', { title: labelTitle })
            : t('tts.readAloudAria', { title: labelTitle })
        }
        title={isActive ? t('tts.stopReading') : t('tts.readAloud')}
        className={`${baseSize} inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
          isActive
            ? 'bg-indigo-600 text-white hover:bg-indigo-700'
            : showLabel
            ? 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
            : 'text-slate-500 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/60'
        }`}
      >
        {isActive ? (
          <Square className={size === 'md' ? 'w-4 h-4 fill-current' : 'w-3.5 h-3.5 fill-current'} />
        ) : (
          <Volume2 className={size === 'md' ? 'w-4.5 h-4.5' : 'w-4 h-4'} />
        )}
        {showLabel && (
          <span className="whitespace-nowrap">
            {isActive ? t('tts.stopReading') : t('tts.readAloud')}
          </span>
        )}
      </button>

      {isActive && showPause && speech.canPause && (
        <button
          type="button"
          onClick={handlePauseToggle}
          aria-label={
            isPaused
              ? t('tts.resumeAria', { title: labelTitle })
              : t('tts.pauseAria', { title: labelTitle })
          }
          title={isPaused ? t('tts.resume') : t('tts.pause')}
          className="h-10 px-3 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          <span className="whitespace-nowrap">
            {isPaused ? t('tts.resume') : t('tts.pause')}
          </span>
        </button>
      )}
    </span>
  );
};
