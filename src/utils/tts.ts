import { useEffect, useState } from 'react';
import { AppLanguage, PreferredSpeechLanguage } from '../types/entities';

export const SPEECH_LOCALE_MAP: Record<AppLanguage, string> = {
  [AppLanguage.EN]: 'en-IN',
  [AppLanguage.TE]: 'te-IN',
  [AppLanguage.HI]: 'hi-IN',
};

export const LANGUAGE_NATIVE_NAME: Record<AppLanguage, string> = {
  [AppLanguage.EN]: 'English',
  [AppLanguage.TE]: 'తెలుగు',
  [AppLanguage.HI]: 'हिन्दी',
};

export interface CampusSyncTTSPlugin {
  speak(options: { text: string; language: string; utteranceId?: string }): Promise<{ status?: string }>;
  stop(): Promise<void>;
  pause?(): Promise<void>;
  resume?(): Promise<void>;
  getAvailableLanguages?(): Promise<{ languages: string[] }>;
  isLanguageAvailable?(options: { language: string }): Promise<{ available: boolean }>;
}

interface CapacitorGlobal {
  Plugins?: {
    CampusSyncTTS?: CampusSyncTTSPlugin;
  };
}

export type SpeechEngineType = 'native' | 'web' | 'none';
export type SpeechStatus = 'idle' | 'playing' | 'paused';

export interface SpeechError {
  kind: 'unsupported' | 'missing_voice' | 'playback_error';
  language: AppLanguage;
  detail?: string;
}

export interface SpeechPlaybackSnapshot {
  activeId: string | null;
  status: SpeechStatus;
  language: AppLanguage | null;
  engine: SpeechEngineType;
  canPause: boolean;
  error: SpeechError | null;
}

export interface VoiceStatusInfo {
  available: boolean;
  voiceName?: string;
  locale: string;
}

export type SpeakResult =
  | { ok: true; language: AppLanguage; engine: SpeechEngineType }
  | { ok: false; reason: 'empty' | 'unsupported' | 'missing_voice' | 'playback_error'; language: AppLanguage };

/** Detects script language from message/content text (Telugu, Hindi Devanagari, or English). */
export function detectTextLanguage(text: string): AppLanguage {
  if (!text) return AppLanguage.EN;
  const teMatches = text.match(/[\u0C00-\u0C7F]/g);
  const hiMatches = text.match(/[\u0900-\u097F]/g);
  const teCount = teMatches ? teMatches.length : 0;
  const hiCount = hiMatches ? hiMatches.length : 0;

  if (teCount > 0 && teCount >= hiCount) return AppLanguage.TE;
  if (hiCount > 0 && hiCount > teCount) return AppLanguage.HI;
  return AppLanguage.EN;
}

/** Resolves effective speech language respecting explicit user preference or auto-detection. */
export function resolveSpeechLanguage(
  text: string,
  preferred: PreferredSpeechLanguage = 'AUTO',
  fallbackUiLanguage: AppLanguage = AppLanguage.EN
): AppLanguage {
  if (preferred === AppLanguage.EN || preferred === AppLanguage.TE || preferred === AppLanguage.HI) {
    return preferred;
  }
  const detected = detectTextLanguage(text);
  return detected || fallbackUiLanguage;
}

/** Splits long text into natural sentence/word-safe chunks so TTS engines never truncate content. */
export function splitTextForSpeech(text: string, maxLen = 220): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  if (normalized.length <= maxLen) return [normalized];

  // Split on sentence boundaries including Devanagari danda (।)
  const rawParts = normalized.split(/(?<=[.!?।;])\s+/u).filter(Boolean);
  const chunks: string[] = [];
  let current = '';

  const pushOversized = (segment: string) => {
    const words = segment.split(' ');
    let line = '';
    for (const word of words) {
      if (!word) continue;
      if (word.length > maxLen) {
        if (line) {
          chunks.push(line);
          line = '';
        }
        for (let i = 0; i < word.length; i += maxLen) {
          chunks.push(word.slice(i, i + maxLen));
        }
        continue;
      }
      if (!line) {
        line = word;
      } else if (line.length + 1 + word.length <= maxLen) {
        line = `${line} ${word}`;
      } else {
        chunks.push(line);
        line = word;
      }
    }
    if (line) chunks.push(line);
  };

  for (const part of rawParts) {
    if (part.length > maxLen) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      pushOversized(part);
      continue;
    }

    if (!current) {
      current = part;
    } else if (current.length + 1 + part.length <= maxLen) {
      current = `${current} ${part}`;
    } else {
      chunks.push(current);
      current = part;
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

export function getNativeTTSPlugin(): CampusSyncTTSPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  const plugin = cap?.Plugins?.CampusSyncTTS;
  if (plugin && typeof plugin.speak === 'function' && typeof plugin.stop === 'function') {
    return plugin;
  }
  return null;
}

export function isWebSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function getActiveSpeechEngine(): SpeechEngineType {
  if (getNativeTTSPlugin()) return 'native';
  if (isWebSpeechSupported()) return 'web';
  return 'none';
}

export function isSpeechSupported(): boolean {
  return getActiveSpeechEngine() !== 'none';
}

function getVoicesWithWait(timeoutMs = 150): Promise<SpeechSynthesisVoice[]> {
  if (!isWebSpeechSupported()) return Promise.resolve([]);
  const existing = window.speechSynthesis.getVoices();
  if (existing.length > 0) return Promise.resolve(existing);

  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.speechSynthesis.removeEventListener?.('voiceschanged', finish);
      resolve(window.speechSynthesis.getVoices());
    };
    window.speechSynthesis.addEventListener?.('voiceschanged', finish);
    window.setTimeout(finish, timeoutMs);
  });
}

function findBestWebVoice(
  voices: SpeechSynthesisVoice[],
  language: AppLanguage
): SpeechSynthesisVoice | undefined {
  const target = SPEECH_LOCALE_MAP[language].toLowerCase();
  const prefix = language.toLowerCase();
  return (
    voices.find((v) => v.lang.toLowerCase() === target) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(`${prefix}-`)) ||
    voices.find((v) => v.lang.toLowerCase() === prefix) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(prefix))
  );
}

/** Checks availability of English, Telugu, and Hindi voice data on the current engine. */
export async function checkVoiceAvailability(): Promise<Record<AppLanguage, VoiceStatusInfo>> {
  const result: Record<AppLanguage, VoiceStatusInfo> = {
    [AppLanguage.EN]: { available: false, locale: SPEECH_LOCALE_MAP[AppLanguage.EN] },
    [AppLanguage.TE]: { available: false, locale: SPEECH_LOCALE_MAP[AppLanguage.TE] },
    [AppLanguage.HI]: { available: false, locale: SPEECH_LOCALE_MAP[AppLanguage.HI] },
  };

  const native = getNativeTTSPlugin();
  if (native) {
    for (const lang of [AppLanguage.EN, AppLanguage.TE, AppLanguage.HI]) {
      const locale = SPEECH_LOCALE_MAP[lang];
      if (native.isLanguageAvailable) {
        try {
          const check = await native.isLanguageAvailable({ language: locale });
          result[lang] = {
            available: Boolean(check?.available),
            voiceName: check?.available ? 'Android TTS' : undefined,
            locale,
          };
          continue;
        } catch {
          result[lang] = { available: false, locale };
        }
      }
    }
    if (!native.isLanguageAvailable && native.getAvailableLanguages) {
      try {
        const list = await native.getAvailableLanguages();
        const lower = (list?.languages || []).map((l) => l.toLowerCase());
        for (const lang of [AppLanguage.EN, AppLanguage.TE, AppLanguage.HI]) {
          const locale = SPEECH_LOCALE_MAP[lang];
          const found = lower.some((l) => l.startsWith(lang));
          result[lang] = { available: found, voiceName: found ? 'Android TTS' : undefined, locale };
        }
      } catch {
        // leave defaults
      }
    }
    return result;
  }

  if (!isWebSpeechSupported()) {
    return result;
  }

  const voices = await getVoicesWithWait(250);
  for (const lang of [AppLanguage.EN, AppLanguage.TE, AppLanguage.HI]) {
    const match = findBestWebVoice(voices, lang);
    result[lang] = {
      available: Boolean(match),
      voiceName: match?.name,
      locale: SPEECH_LOCALE_MAP[lang],
    };
  }
  return result;
}

type Listener = () => void;

class SpeechController {
  private listeners = new Set<Listener>();
  private sessionToken = 0;
  private state: SpeechPlaybackSnapshot = {
    activeId: null,
    status: 'idle',
    language: null,
    engine: 'none',
    canPause: false,
    error: null,
  };

  private emit() {
    for (const listener of this.listeners) {
      listener();
    }
  }

  private setState(partial: Partial<SpeechPlaybackSnapshot>) {
    this.state = {
      ...this.state,
      ...partial,
      engine: getActiveSpeechEngine(),
    };
    this.emit();
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): SpeechPlaybackSnapshot {
    return {
      ...this.state,
      engine: getActiveSpeechEngine(),
    };
  }

  clearError() {
    if (this.state.error) {
      this.setState({ error: null });
    }
  }

  stop() {
    this.sessionToken += 1;
    const native = getNativeTTSPlugin();
    if (native) {
      void native.stop().catch(() => {});
    }
    if (isWebSpeechSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore browser cancel errors
      }
    }
    if (this.state.status !== 'idle' || this.state.activeId !== null) {
      this.setState({
        activeId: null,
        status: 'idle',
        language: null,
        canPause: false,
      });
    }
  }

  pause() {
    if (this.state.status !== 'playing') return;
    const native = getNativeTTSPlugin();
    if (native?.pause) {
      void native.pause().catch(() => {});
      this.setState({ status: 'paused' });
      return;
    }
    if (isWebSpeechSupported()) {
      try {
        window.speechSynthesis.pause();
        this.setState({ status: 'paused' });
      } catch {
        // fallback: stop if pause fails
        this.stop();
      }
    }
  }

  resume() {
    if (this.state.status !== 'paused') return;
    const native = getNativeTTSPlugin();
    if (native?.resume) {
      void native.resume().catch(() => {});
      this.setState({ status: 'playing' });
      return;
    }
    if (isWebSpeechSupported()) {
      try {
        window.speechSynthesis.resume();
        this.setState({ status: 'playing' });
      } catch {
        this.stop();
      }
    }
  }

  async speak(
    id: string,
    text: string,
    preferredLanguage: PreferredSpeechLanguage = 'AUTO',
    uiLanguage: AppLanguage = AppLanguage.EN
  ): Promise<SpeakResult> {
    const cleaned = text.trim();
    const targetLang = resolveSpeechLanguage(cleaned, preferredLanguage, uiLanguage);
    if (!cleaned) {
      return { ok: false, reason: 'empty', language: targetLang };
    }

    // Toggle off if same item is already active
    if (this.state.activeId === id && this.state.status !== 'idle') {
      this.stop();
      return { ok: true, language: targetLang, engine: getActiveSpeechEngine() };
    }

    // Single-active-speaker exclusivity
    this.stop();
    const token = ++this.sessionToken;
    const locale = SPEECH_LOCALE_MAP[targetLang];
    const chunks = splitTextForSpeech(cleaned, 220);

    // 1. Prefer native Capacitor Android bridge if available
    const native = getNativeTTSPlugin();
    if (native) {
      if (native.isLanguageAvailable) {
        try {
          const availability = await native.isLanguageAvailable({ language: locale });
          if (token !== this.sessionToken) {
            return { ok: true, language: targetLang, engine: 'native' };
          }
          if (!availability?.available) {
            this.setState({
              activeId: null,
              status: 'idle',
              language: targetLang,
              error: { kind: 'missing_voice', language: targetLang },
            });
            return { ok: false, reason: 'missing_voice', language: targetLang };
          }
        } catch {
          // continue and handle speak error below
        }
      }

      this.setState({
        activeId: id,
        status: 'playing',
        language: targetLang,
        canPause: typeof native.pause === 'function' && typeof native.resume === 'function',
        error: null,
      });

      try {
        for (let i = 0; i < chunks.length; i++) {
          if (token !== this.sessionToken) break;
          await native.speak({
            text: chunks[i],
            language: locale,
            utteranceId: `${id}_${token}_${i}`,
          });
        }
        if (token === this.sessionToken) {
          this.setState({ activeId: null, status: 'idle', language: null, canPause: false });
        }
        return { ok: true, language: targetLang, engine: 'native' };
      } catch (err) {
        if (token === this.sessionToken) {
          this.setState({
            activeId: null,
            status: 'idle',
            language: null,
            canPause: false,
            error: {
              kind: 'playback_error',
              language: targetLang,
              detail: err instanceof Error ? err.message : undefined,
            },
          });
        }
        return { ok: false, reason: 'playback_error', language: targetLang };
      }
    }

    // 2. Fallback to browser Web Speech API
    if (!isWebSpeechSupported()) {
      this.setState({
        activeId: null,
        status: 'idle',
        language: targetLang,
        canPause: false,
        error: { kind: 'unsupported', language: targetLang },
      });
      return { ok: false, reason: 'unsupported', language: targetLang };
    }

    const voices = await getVoicesWithWait(180);
    if (token !== this.sessionToken) {
      return { ok: true, language: targetLang, engine: 'web' };
    }

    const matchedVoice = findBestWebVoice(voices, targetLang);

    // NEVER silently read Telugu or Hindi using an English voice.
    if ((targetLang === AppLanguage.TE || targetLang === AppLanguage.HI) && !matchedVoice) {
      this.setState({
        activeId: null,
        status: 'idle',
        language: targetLang,
        canPause: false,
        error: { kind: 'missing_voice', language: targetLang },
      });
      return { ok: false, reason: 'missing_voice', language: targetLang };
    }

    this.setState({
      activeId: id,
      status: 'playing',
      language: targetLang,
      canPause: true,
      error: null,
    });

    const playChunk = (index: number) => {
      if (token !== this.sessionToken) return;
      if (index >= chunks.length) {
        this.setState({ activeId: null, status: 'idle', language: null, canPause: false });
        return;
      }

      const utterance = new SpeechSynthesisUtterance(chunks[index]);
      utterance.lang = locale;
      utterance.rate = targetLang === AppLanguage.EN ? 0.96 : 0.92;
      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }

      utterance.onend = () => {
        if (token !== this.sessionToken) return;
        playChunk(index + 1);
      };

      utterance.onerror = (event) => {
        if (token !== this.sessionToken) return;
        // 'canceled' and 'interrupted' are expected when user stops playback.
        if (event.error === 'canceled' || event.error === 'interrupted') {
          return;
        }
        this.setState({
          activeId: null,
          status: 'idle',
          language: null,
          canPause: false,
          error: { kind: 'playback_error', language: targetLang, detail: event.error },
        });
      };

      try {
        window.speechSynthesis.speak(utterance);
      } catch (err) {
        this.setState({
          activeId: null,
          status: 'idle',
          language: null,
          canPause: false,
          error: {
            kind: 'playback_error',
            language: targetLang,
            detail: err instanceof Error ? err.message : undefined,
          },
        });
      }
    };

    playChunk(0);
    return { ok: true, language: targetLang, engine: 'web' };
  }
}

export const speechController = new SpeechController();

export function stopSpeaking(): void {
  speechController.stop();
}

export function useSpeechPlayback() {
  const [snapshot, setSnapshot] = useState<SpeechPlaybackSnapshot>(() =>
    speechController.getSnapshot()
  );

  useEffect(() => {
    setSnapshot(speechController.getSnapshot());
    return speechController.subscribe(() => {
      setSnapshot(speechController.getSnapshot());
    });
  }, []);

  return {
    ...snapshot,
    speak: (
      id: string,
      text: string,
      preferredLanguage?: PreferredSpeechLanguage,
      uiLanguage?: AppLanguage
    ) => speechController.speak(id, text, preferredLanguage, uiLanguage),
    pause: () => speechController.pause(),
    resume: () => speechController.resume(),
    stop: () => speechController.stop(),
    clearError: () => speechController.clearError(),
  };
}
