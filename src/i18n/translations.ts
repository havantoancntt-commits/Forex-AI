import { Language } from './languages';
import { TranslationDict } from './types';
import { en } from './locales/en';
import { vi } from './locales/vi';
import { zh } from './locales/zh';
import { ja } from './locales/ja';
import { ko } from './locales/ko';
import { es } from './locales/es';

export * from './languages';
export * from './types';

export const translations: Record<Language, TranslationDict> = {
  vi,
  en,
  zh,
  ja,
  ko,
  es,
};
