import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { toEnglishDigits } from '@/lib/englishDigits'

export function getBrowserLanguage(): 'en' | 'ar' {
  if (typeof navigator === 'undefined') return 'en'
  return navigator.language.toLowerCase().startsWith('ar') ? 'ar' : 'en'
}

const englishDigitsPostProcessor = {
  type: 'postProcessor' as const,
  name: 'englishDigits',
  process(value: unknown, _key: string, _options: unknown, translator: { language?: string }) {
    if (!translator.language?.startsWith('ar')) return value
    if (typeof value !== 'string') return value
    return toEnglishDigits(value)
  },
}

type Language = 'en' | 'ar'
const languageOf = (value: string | undefined): Language => (value?.toLowerCase().startsWith('ar') ? 'ar' : 'en')
const files = { en: () => import('./en'), ar: () => import('./ar') }

/** Reads a language's texts, once. */
async function loadLanguage(language: Language): Promise<void> {
  if (i18n.hasResourceBundle(language, 'translation')) return
  for (const texts of (await files[language]()).default) i18n.addResourceBundle(language, 'translation', texts, true, true)
}

/** Both languages: for a PDF or a text in the language the page is not in. */
export const loadBothLanguages = () => Promise.all([loadLanguage('en'), loadLanguage('ar')])

/** Switches the site's language once its texts are there. */
export async function changeLanguage(language: Language): Promise<void> {
  await loadLanguage(language)
  await i18n.changeLanguage(language)
}

/** The page is drawn after this: English, which fills any gap, and Arabic only for someone who reads it. */
export const i18nReady = i18n
  .use(LanguageDetector)
  .use(englishDigitsPostProcessor)
  .use(initReactI18next)
  .init({
    resources: {},
    // Always fall back to English, never to the browser-derived language: a user whose
    // browser is Arabic but whose UI language is English must not see Arabic text for
    // a key that is missing from en.json. Missing keys fall back to the component default.
    fallbackLng: 'en',
    supportedLngs: ['en', 'ar'],
    nonExplicitSupportedLngs: true,
    interpolation: { escapeValue: false },
    postProcess: ['englishDigits'],
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
      lookupLocalStorage: 'icasco-lang',
    },
  })
  .then(() => Promise.all([loadLanguage('en'), loadLanguage(languageOf(i18n.language))]))

export default i18n
