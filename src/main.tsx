import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './i18n'
import './index.css'
import '@/lib/api/langHeader'
import App from './App.tsx'
import { getClientTimeZone } from '@/lib/authStorage'
import { currentCabAccess } from '@/lib/subscription/store'
import { followTimeZone } from '@/lib/timeZone'

followTimeZone(() => currentCabAccess()?.timeZone ?? getClientTimeZone())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
