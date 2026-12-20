import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../locales/en.json';
import te from '../locales/te.json';
import hi from '../locales/hi.json';
import { AppLanguage } from '../types/entities';

export const LANGUAGE_OPTIONS: Array<{
  code: AppLanguage;
  nativeName: string;
  locale: string;
}> = [
  { code: AppLanguage.EN, nativeName: 'English', locale: 'en-IN' },
  { code: AppLanguage.TE, nativeName: 'తెలుగు', locale: 'te-IN' },
  { code: AppLanguage.HI, nativeName: 'हिन्दी', locale: 'hi-IN' },
];

export const i18nReady = i18n.use(initReactI18next).init({
  resources: {
    [AppLanguage.EN]: { translation: en },
    [AppLanguage.TE]: { translation: te },
    [AppLanguage.HI]: { translation: hi },
  },
  lng: AppLanguage.EN,
  fallbackLng: AppLanguage.EN,
  interpolation: {
    escapeValue: false,
  },
  returnNull: false,
});

export default i18n;
