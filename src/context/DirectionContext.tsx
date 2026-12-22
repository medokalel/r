import { createContext, useContext, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import i18nInstance, { getBrowserLanguage } from '@/i18n'

type Direction = 'ltr' | 'rtl'

type AppLanguage = 'ar' | 'en'

interface DirectionContextValue {
  dir: Direction
  lang: string
  setLanguage: (lang: AppLanguage) => void
  toggleLanguage: () => void
}

function resolveCurrentLang(lang?: string): AppLanguage {
  const active = lang || i18nInstance.resolvedLanguage || i18nInstance.language || getBrowserLanguage()
  return active.toLowerCase().startsWith('ar') ? 'ar' : 'en'
}

const initialResolvedLang = resolveCurrentLang()

const DirectionContext = createContext<DirectionContextValue>({
  dir: initialResolvedLang === 'ar' ? 'rtl' : 'ltr',
  lang: initialResolvedLang,
  setLanguage: (next) => {
    void i18nInstance.changeLanguage(next)
  },
  toggleLanguage: () => {
    const next = resolveCurrentLang() === 'ar' ? 'en' : 'ar'
    void i18nInstance.changeLanguage(next)
  },
})

export function DirectionProvider({ children }: { children: React.ReactNode }) {
  const { i18n } = useTranslation()
  const activeLang = resolveCurrentLang(i18n.resolvedLanguage || i18n.language)
  const dir: Direction = activeLang === 'ar' ? 'rtl' : 'ltr'

  useEffect(() => {
    document.documentElement.dir = dir
    document.documentElement.lang = activeLang
  }, [dir, activeLang])

  const setLanguage = (next: AppLanguage) => {
    if (activeLang !== next) {
      document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr'
      document.documentElement.lang = next
      void i18n.changeLanguage(next)
    }
  }

  const toggleLanguage = () => {
    setLanguage(activeLang === 'ar' ? 'en' : 'ar')
  }

  return (
    <DirectionContext.Provider value={{ dir, lang: activeLang, setLanguage, toggleLanguage }}>
      {children}
    </DirectionContext.Provider>
  )
}

export const useDirection = () => useContext(DirectionContext)
