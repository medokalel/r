import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useApplicationForm } from '@/components/dashboard/entityData/ApplicationFormContext'
import { FIELD_LABELS } from '@/components/dashboard/entityData/applicationFieldErrors'
import { listFeedback } from '@/lib/api/applicationFeedbackApi'

const clean = (text: string | null) => (text ?? '').replace(/[\s*]+$/, '').replace(/\s+/g, ' ').trim()

/**
 * After a rejection the CAB marks the fields that are wrong. While the client corrects the reopened application,
 * this paints those fields red wherever their label is on screen and scrolls to the first one.
 */
export function FlaggedFields() {
  const { t } = useTranslation()
  const { applicationId, status } = useApplicationForm()
  const [marked, setMarked] = useState<string[]>([])
  const [fixed, setFixed] = useState<string[]>([])
  const labels = marked.filter((l) => !fixed.includes(l))
  const fixedRef = useRef(new Set<string>())

  useEffect(() => {
    if (!applicationId || status !== 'DRAFT') return
    listFeedback(applicationId, 'client').then(
      (messages) => {
        const marked = [...messages].reverse().find((m) => m.fields !== null)
        setMarked((marked?.fields ?? []).map((key) => (FIELD_LABELS[key] ? t(FIELD_LABELS[key]) : '')).filter(Boolean))
      },
      () => undefined,
    )
  }, [applicationId, status, t])

  useEffect(() => {
    if (marked.length === 0) return
    const wanted = new Set(marked.map(clean))
    let scrolled = false
    const cleanups: (() => void)[] = []
    const paint = () => {
      document.querySelectorAll<HTMLElement>('label, .field-label').forEach((el) => {
        if (!wanted.has(clean(el.textContent)) || fixedRef.current.has(clean(el.textContent))) return
        const box = el.parentElement
        if (!box || box.dataset.flagged) return
        box.dataset.flagged = '1'
        // the field is corrected as soon as what it shows differs from what it showed when flagged
        const snap = () => [...box.querySelectorAll<HTMLInputElement>('input,textarea,select')].map((i) => i.value).join('|') + box.textContent
        const before = snap()
        const label = clean(el.textContent)
        const check = () => setTimeout(() => {
          if (snap() === before) return
          delete box.dataset.flagged
          fixedRef.current.add(label)
          setFixed((f) => [...f, ...marked.filter((m) => clean(m) === label)])
        })
        const events = ['input', 'change', 'click']
        events.forEach((e) => box.addEventListener(e, check))
        cleanups.push(() => events.forEach((e) => box.removeEventListener(e, check)))
        if (!scrolled) {
          scrolled = true
          box.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }
      })
    }
    paint()
    const observer = new MutationObserver(paint)
    observer.observe(document.body, { childList: true, subtree: true })
    return () => {
      observer.disconnect()
      cleanups.forEach((c) => c())
    }
  }, [marked])

  if (labels.length === 0) return null
  return (
    <div role="alert" className="mb-4 rounded-[12px] border border-error-500 bg-[rgba(252,234,232,0.5)] p-4 text-[14px]">
      <p className="font-semibold text-error-500">{t('applicationFeedback.fixBanner', 'Your certification body marked these fields for correction:')}</p>
      <p className="mt-1 text-neutral-900">{labels.join(' · ')}</p>
    </div>
  )
}
