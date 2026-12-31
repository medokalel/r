import type { TFunction } from 'i18next'
import i18n, { loadBothLanguages } from '@/i18n'

/** The language picked for one PDF, with its texts. The page itself stays in the site's language. */
export interface PdfLanguage {
  lang: 'en' | 'ar'
  t: TFunction
}

let answer: ((lang: PdfLanguage['lang'] | null) => void) | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())

/** Asks "Arabic or English?" (see PdfLanguageDialog); null when the person closes the question. */
export async function askPdfLanguage(): Promise<PdfLanguage | null> {
  answer?.(null)
  const lang = await new Promise<PdfLanguage['lang'] | null>((resolve) => {
    answer = resolve
    notify()
  })
  // the question must be off the screen before a page is printed
  await new Promise((resolve) => setTimeout(resolve, 50))
  if (lang) await loadBothLanguages()
  return lang && { lang, t: i18n.getFixedT(lang) }
}

export function answerPdfLanguage(lang: PdfLanguage['lang'] | null): void {
  const resolve = answer
  answer = null
  notify()
  resolve?.(lang)
}

export const isAskingPdfLanguage = () => answer !== null

export function subscribePdfLanguage(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
