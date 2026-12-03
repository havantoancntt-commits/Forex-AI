import { Language } from './languages';
import { TranslationDict } from './types';
import { vi } from './locales/vi';

export * from './languages';
export * from './types';

export const defaultTranslations: TranslationDict = vi;

const localeCache: Partial<Record<Language, TranslationDict>> = {
  vi,
};

const inFlightLocaleLoads: Partial<Record<Language, Promise<TranslationDict>>> = {};

export function getCachedLocaleDict(lang: Language): TranslationDict | undefined {
  return localeCache[lang];
}

export async function loadLocaleDict(lang: Language): Promise<TranslationDict> {
  const cached = localeCache[lang];
  if (cached) return cached;

  const existingPromise = inFlightLocaleLoads[lang];
  if (existingPromise) return existingPromise;

  const loaderPromise = (async (): Promise<TranslationDict> => {
    try {
      let dict: TranslationDict;
      switch (lang) {
        case 'en': {
          const mod = await import('./locales/en');
          dict = mod.en;
          break;
        }
        case 'zh': {
          const mod = await import('./locales/zh');
          dict = mod.zh;
          break;
        }
        case 'ja': {
          const mod = await import('./locales/ja');
          dict = mod.ja;
          break;
        }
        case 'ko': {
          const mod = await import('./locales/ko');
          dict = mod.ko;
          break;
        }
        case 'es': {
          const mod = await import('./locales/es');
          dict = mod.es;
          break;
        }
        case 'vi':
        default:
          dict = vi;
          break;
      }
      localeCache[lang] = dict;
      return dict;
    } finally {
      delete inFlightLocaleLoads[lang];
    }
  })();

  inFlightLocaleLoads[lang] = loaderPromise;
  return loaderPromise;
}
