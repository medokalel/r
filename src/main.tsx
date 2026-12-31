import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { i18nReady } from './i18n'
import './index.css'
import '@/lib/api/langHeader'
import App from './App.tsx'
import { getClientTimeZone } from '@/lib/authStorage'
import { currentCabAccess } from '@/lib/subscription/store'
import { followTimeZone } from '@/lib/timeZone'

followTimeZone(() => currentCabAccess()?.timeZone ?? getClientTimeZone())

// without its texts the page still opens, with the English written in the code
void i18nReady.catch(() => undefined).then(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
)
