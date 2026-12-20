import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Globe,
  GraduationCap,
  Inbox,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LANGUAGE_OPTIONS } from '../i18n';
import { AppLanguage, PreferredSpeechLanguage } from '../types/entities';
import { useSpeechPlayback } from '../utils/tts';

interface OnboardingModalProps {
  open: boolean;
  language: AppLanguage;
  preferredSpeechLanguage: PreferredSpeechLanguage;
  onSelectLanguage: (lang: AppLanguage) => void;
  onComplete: () => void;
}

const TOTAL_STEPS = 5;

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  open,
  language,
  preferredSpeechLanguage,
  onSelectLanguage,
  onComplete,
}) => {
  const { t } = useTranslation();
  const speech = useSpeechPlayback();
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (open) {
      setStep(0);
    } else {
      speech.stop();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const isSpeakingSample =
    speech.activeId === 'onboarding-voice-test' && speech.status !== 'idle';

  const handleClose = () => {
    speech.stop();
    onComplete();
  };

  const handleTestVoice = () => {
    if (isSpeakingSample) {
      speech.stop();
    } else {
      void speech.speak(
        'onboarding-voice-test',
        t('tts.samplePhrase'),
        preferredSpeechLanguage === 'AUTO' ? language : preferredSpeechLanguage,
        language
      );
    }
  };

  const stepIcons = [GraduationCap, Inbox, CalendarDays, Globe, Volume2];
  const StepIcon = stepIcons[step];
  const stepTitle = t(`onboarding.step${step + 1}Title`);
  const stepDesc = t(`onboarding.step${step + 1}Desc`);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header bar */}
        <div className="px-5 pt-5 pb-3 flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            {t('common.stepOf', { current: step + 1, total: TOTAL_STEPS })}
          </span>
          <button
            type="button"
            onClick={handleClose}
            aria-label={t('common.skip')}
            className="h-9 px-3 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{t('common.skip')}</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-4 flex-1 overflow-y-auto text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 flex items-center justify-center">
            <StepIcon className="w-7 h-7" strokeWidth={1.8} />
          </div>

          <h2
            id="onboarding-title"
            className="mt-5 text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-snug"
          >
            {stepTitle}
          </h2>
          <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {stepDesc}
          </p>

          {/* Step 4: Live Language Selector */}
          {step === 3 && (
            <div
              role="radiogroup"
              aria-label={t('settings.appLanguage')}
              className="mt-6 grid grid-cols-1 gap-2.5 text-left"
            >
              {LANGUAGE_OPTIONS.map((opt) => {
                const selected = language === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => onSelectLanguage(opt.code)}
                    className={`min-h-[48px] px-4 rounded-xl border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      selected
                        ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 dark:border-indigo-500 text-indigo-800 dark:text-indigo-200 font-semibold'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="text-base">{opt.nativeName}</span>
                    {selected && <Check className="w-4.5 h-4.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}

          {/* Step 5: Live Test Voice Button */}
          {step === 4 && (
            <div className="mt-6 flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={handleTestVoice}
                className={`min-h-[44px] px-5 rounded-xl text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
                  isSpeakingSample
                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                    : 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/70'
                }`}
              >
                {isSpeakingSample ? (
                  <>
                    <Square className="w-4 h-4 fill-current" />
                    <span>{t('settings.stopTestVoice')}</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-4 h-4" />
                    <span>{t('settings.testVoice')}</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Progress dots & navigation */}
        <div className="px-6 py-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
            {Array.from({ length: TOTAL_STEPS }, (_, idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-all ${
                  idx === step
                    ? 'w-6 bg-indigo-600 dark:bg-indigo-400'
                    : 'w-1.5 bg-slate-200 dark:bg-slate-700'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t('common.back')}</span>
            </button>

            {step < TOTAL_STEPS - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1))}
                className="min-h-[44px] px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>{t('common.next')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleClose}
                className="min-h-[44px] px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>{t('common.done')}</span>
                <Check className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
