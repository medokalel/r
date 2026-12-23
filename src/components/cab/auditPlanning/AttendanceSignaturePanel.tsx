import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Checkbox } from '@/components/ui/Checkbox'
import { SelectField } from '@/components/ui/Select'
import { SelectDropdownIcon } from '@/components/ui/SelectDropdownIcon'
import { IcascoFileDropzone } from '@/components/cab/auditPlanning/shared'
import { attendeeKey, carriedSignature, typedSignatureMatches } from '@/lib/api/auditExecutionGates'
import type { AttendeeRecord } from '@/lib/api/cabAuditPlanningApi'
import { cn } from '@/lib/utils'

export interface SuggestedAttendee {
  name: string
  position: string
  organization: AttendeeRecord['organization']
  attendedRemotely?: boolean
  signatureMode?: AttendeeRecord['signatureMode']
  signatureValue?: string
}

interface AttendanceSignaturePanelProps {
  title: string
  attendees: AttendeeRecord[]
  onAddAttendee: (attendee: AttendeeRecord) => void
  onAddAttendees?: (attendees: AttendeeRecord[]) => void
  onRemoveAttendee: (id: string) => void
  suggestedAttendees?: SuggestedAttendee[]
  importAttendees?: SuggestedAttendee[]
  importLabel?: string
}

/** Stored organization values stay English; labels map to locale keys. */
const ORG_LABEL_KEYS: Record<string, string> = {
  Client: 'client',
  'Audit team': 'auditTeam',
  Observer: 'observer',
}

const newAttendeeId = () => `att-${Date.now()}`

/** An uploaded signature as a small image on white, stored with the attendee like a drawn one. Rejects if unreadable. */
async function signatureImageOf(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const scale = Math.min(1, 600 / image.naturalWidth, 240 / image.naturalHeight)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')!
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.9)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function AttendanceSignaturePanel({
  title,
  attendees,
  onAddAttendee,
  onAddAttendees,
  onRemoveAttendee,
  suggestedAttendees = [],
  importAttendees = [],
  importLabel,
}: AttendanceSignaturePanelProps) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [nameMenuOpen, setNameMenuOpen] = useState(false)
  const nameBoxRef = useRef<HTMLDivElement | null>(null)
  const nameInputRef = useRef<HTMLInputElement | null>(null)
  const [position, setPosition] = useState('')
  const [organization, setOrganization] = useState<AttendeeRecord['organization']>('Client')
  const [attendedRemotely, setAttendedRemotely] = useState(false)
  const [signatureMode, setSignatureMode] = useState<'draw' | 'type' | 'upload'>('draw')
  const [typedSignature, setTypedSignature] = useState('')
  const [uploadedFile, setUploadedFile] = useState<File | null>(null)
  const [capturedSignature, setCapturedSignature] = useState('')
  const [hasDrawn, setHasDrawn] = useState(false)
  const [formError, setFormError] = useState('')
  /** Name of the attendee sent to the form to sign. */
  const [askedToSign, setAskedToSign] = useState('')
  const formRef = useRef<HTMLFormElement | null>(null)

  const existingNames = useMemo(
    () => new Set(attendees.map((a) => attendeeKey(a.name))),
    [attendees],
  )
  // Someone still to sign can be picked again, to sign.
  const signedNames = useMemo(
    () => new Set(attendees.filter((a) => a.signatureValue).map((a) => attendeeKey(a.name))),
    [attendees],
  )

  // Signatures kept from another meeting or audit. They are offered on the attendee's row, never applied on their own.
  const storedSignatures = useMemo(() => {
    const stored = new Map<string, SuggestedAttendee>()
    for (const item of [...suggestedAttendees, ...importAttendees]) {
      if (carriedSignature(item.signatureValue)) stored.set(attendeeKey(item.name), item)
    }
    return stored
  }, [suggestedAttendees, importAttendees])

  const remainingSuggestions = useMemo(() => {
    const seen = new Set<string>()
    const result: SuggestedAttendee[] = []
    for (const item of suggestedAttendees) {
      const normalized = attendeeKey(item.name)
      if (!normalized || existingNames.has(normalized) || seen.has(normalized)) continue
      seen.add(normalized)
      result.push(item)
    }
    return result
  }, [existingNames, suggestedAttendees])

  const remainingImports = useMemo(() => {
    const seen = new Set(existingNames)
    return importAttendees.filter((item) => {
      const normalized = attendeeKey(item.name)
      if (!normalized || seen.has(normalized)) return false
      seen.add(normalized)
      return true
    })
  }, [existingNames, importAttendees])

  const filteredNameOptions = useMemo(() => {
    const seen = new Set<string>()
    const cleanList: SuggestedAttendee[] = []
    for (const item of suggestedAttendees) {
      const cleanName = item.name.trim()
      const key = cleanName.toLowerCase()
      if (!cleanName || seen.has(key)) continue
      seen.add(key)
      cleanList.push(item)
    }
    const query = name.trim().toLowerCase()
    if (!query) return cleanList
    // When the input exactly matches a selected option, still show matching options (or all if user re-opens)
    const exactMatch = cleanList.some((item) => item.name.trim().toLowerCase() === query)
    if (exactMatch) return cleanList
    return cleanList.filter(
      (item) =>
        item.name.toLowerCase().includes(query) ||
        item.position.toLowerCase().includes(query),
    )
  }, [name, suggestedAttendees])

  useEffect(() => {
    if (!nameMenuOpen) return
    const handleOutside = (event: MouseEvent) => {
      if (nameBoxRef.current && !nameBoxRef.current.contains(event.target as Node)) {
        setNameMenuOpen(false)
      }
    }
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNameMenuOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [nameMenuOpen])

  const applySuggestionToForm = (item: SuggestedAttendee) => {
    // A signature made for one person is never left on the next one picked.
    if (name.trim() && attendeeKey(name) !== attendeeKey(item.name)) resetSignature()
    setAskedToSign('')
    setName(item.name)
    setFormError('')
    setPosition(item.position || '')
    setOrganization(item.organization)
    setAttendedRemotely(Boolean(item.attendedRemotely))
  }

  /** "Yes" on the row: signs it with the stored signature. */
  const applyStoredSignature = (attendee: AttendeeRecord, stored: SuggestedAttendee) =>
    onAddAttendee({ ...attendee, signatureMode: stored.signatureMode, signatureValue: stored.signatureValue })

  /** "No" on the row: back to the form, filled in, for the person to sign now. */
  const signInForm = (attendee: AttendeeRecord) => {
    applySuggestionToForm(attendee)
    resetSignature()
    setSignatureMode('draw')
    setAskedToSign(attendee.name)
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const quickAddAttendees = (items: SuggestedAttendee[]) => {
    if (items.length === 0) return
    const now = Date.now()
    const records: AttendeeRecord[] = items.map((item, index) => ({
      id: `att-${now}-${index}`,
      name: item.name.trim(),
      position: item.position.trim(),
      organization: item.organization,
      attendedRemotely: Boolean(item.attendedRemotely),
    }))
    if (onAddAttendees) {
      onAddAttendees(records)
    } else {
      records.forEach((record) => onAddAttendee(record))
    }
  }

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const isDrawingRef = useRef(false)

  const getCoords = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0 }
    const rect = canvas.getBoundingClientRect()
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1
    if ('touches' in e && e.touches.length > 0) {
      return {
        x: (e.touches[0].clientX - rect.left) * scaleX,
        y: (e.touches[0].clientY - rect.top) * scaleY,
      }
    }
    const mouseEvent = e as React.MouseEvent<HTMLCanvasElement>
    return {
      x: (mouseEvent.clientX - rect.left) * scaleX,
      y: (mouseEvent.clientY - rect.top) * scaleY,
    }
  }

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    isDrawingRef.current = true
    setHasDrawn(true)
    const { x, y } = getCoords(e)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineWidth = 2.5
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#1236a3'
  }

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const { x, y } = getCoords(e)
    ctx.lineTo(x, y)
    ctx.stroke()
  }

  const stopDrawing = () => {
    if (!isDrawingRef.current) return
    isDrawingRef.current = false
  }

  const clearCanvas = () => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
    }
    setHasDrawn(false)
    setCapturedSignature('')
  }

  const resetSignature = () => {
    clearCanvas()
    setTypedSignature('')
    setUploadedFile(null)
  }

  const handleUseSignature = () => {
    if (signatureMode === 'draw' && canvasRef.current) {
      setCapturedSignature(canvasRef.current.toDataURL('image/png'))
    } else if (signatureMode === 'type' && typedSignature.trim()) {
      if (name.trim() && !typedSignatureMatches(`typed:${typedSignature}`, name)) {
        setFormError(t('execution.attendance.typedMismatch', { name: name.trim() }))
        return
      }
      setFormError('')
      setCapturedSignature(`typed:${typedSignature.trim()}`)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return

    let finalSig = capturedSignature
    if (!finalSig && signatureMode === 'draw' && hasDrawn && canvasRef.current) {
      finalSig = canvasRef.current.toDataURL('image/png')
    }
    if (!finalSig && signatureMode === 'type' && typedSignature.trim()) {
      finalSig = `typed:${typedSignature.trim()}`
    }

    if (!typedSignatureMatches(finalSig, name)) {
      setFormError(t('execution.attendance.typedMismatch', { name: name.trim() }))
      return
    }
    const key = attendeeKey(name)
    if (signedNames.has(key) || (existingNames.has(key) && !finalSig)) {
      setFormError(
        t(signedNames.has(key) ? 'execution.attendance.alreadyAdded' : 'execution.attendance.alreadyAddedUnsigned', { name: name.trim() }),
      )
      return
    }

    onAddAttendee({
      id: newAttendeeId(),
      name: name.trim(),
      position: position.trim(),
      organization,
      attendedRemotely,
      signatureMode: finalSig ? signatureMode : undefined,
      signatureValue: finalSig || undefined,
    })

    setName('')
    setPosition('')
    setAttendedRemotely(false)
    setAskedToSign('')
    resetSignature()
  }

  return (
    <section className="space-y-4 rounded-[12px] border border-[#ececec] bg-white p-5 shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-bold text-neutral-900">{title}</h3>
          <p className="mt-0.5 text-[12px] text-neutral-500">{t('execution.attendance.description')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {remainingImports.length > 0 && (
            <button
              type="button"
              onClick={() => quickAddAttendees(remainingImports)}
              className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[#1236a3] px-3.5 text-[12px] font-semibold text-white transition hover:bg-[#0e2a80]"
            >
              + {importLabel ?? t('execution.attendance.importFromOpening')} ({remainingImports.length})
            </button>
          )}
          {remainingImports.length === 0 && remainingSuggestions.length > 1 && (
            <button
              type="button"
              onClick={() => quickAddAttendees(remainingSuggestions)}
              className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#1236a3] bg-[#f3f6fd] px-3.5 text-[12px] font-semibold text-[#1236a3] transition hover:bg-[#e8edfc]"
            >
              + {t('execution.attendance.addAllKnown')} ({remainingSuggestions.length})
            </button>
          )}
        </div>
      </div>

      {/* Recorded Attendees */}
      {attendees.length === 0 ? (
        <div className="rounded-[8px] border border-dashed border-[#e2e2e2] bg-[#f9fafc] py-4 text-center text-[13px] text-neutral-400">
          {t('execution.attendance.empty')}
        </div>
      ) : (
        <div className="space-y-2">
          {attendees.map((att) => (
            <div
              key={att.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#ececec] bg-[#fcfcfd] px-4 py-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[14px] font-bold text-neutral-900">{att.name}</span>
                  <span className="rounded-[4px] bg-[#eef2ff] px-2 py-0.5 text-[11px] font-semibold text-[#1236a3]">
                    {t(`execution.attendance.parties.${ORG_LABEL_KEYS[att.organization] ?? 'observer'}`)}
                  </span>
                  {att.attendedRemotely && (
                    <span className="rounded-[4px] bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600">
                      {t('execution.attendance.remote')}
                    </span>
                  )}
                </div>
                {att.position && <p className="text-[12px] text-neutral-500">{att.position}</p>}
              </div>

              <div className="flex items-center gap-3">
                {att.signatureValue ? (
                  att.signatureValue.startsWith('data:image') ? (
                    <img
                      src={att.signatureValue}
                      alt={t('execution.attendance.signatureOf', { name: att.name })}
                      className="h-9 rounded border border-[#e2e2e2] bg-white px-1"
                    />
                  ) : (
                    <span className="rounded-[4px] border border-[#bbf7d0] bg-[#f0fdf4] px-2.5 py-1 text-[11px] font-semibold text-[#15803d]">
                      {t('execution.attendance.signedWith', { value: att.signatureValue.replace(/^(typed:|file:)/, '') })}
                    </span>
                  )
                ) : storedSignatures.has(attendeeKey(att.name)) ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-[8px] border border-[#c7d7fa] bg-[#f3f6fd] px-3 py-1.5" data-testid="stored-signature-question">
                    <span className="text-[12px] font-medium text-neutral-800">{t('execution.attendance.useStored')}</span>
                    <button
                      type="button"
                      onClick={() => applyStoredSignature(att, storedSignatures.get(attendeeKey(att.name))!)}
                      className="h-7 rounded-[6px] bg-[#1236a3] px-3 text-[12px] font-semibold text-white hover:bg-[#0e2a80]"
                    >
                      {t('common.yes')}
                    </button>
                    <button
                      type="button"
                      onClick={() => signInForm(att)}
                      className="h-7 rounded-[6px] border border-[#d9dde6] bg-white px-3 text-[12px] font-semibold text-neutral-700 hover:bg-neutral-50"
                    >
                      {t('execution.attendance.storedNo')}
                    </button>
                  </div>
                ) : (
                  <>
                    <span className="rounded-[4px] bg-[#fff7ed] px-2.5 py-1 text-[11px] font-medium text-[#ea580c]">
                      {t('execution.attendance.notSigned')}
                    </span>
                    <button
                      type="button"
                      onClick={() => signInForm(att)}
                      className="h-7 rounded-[6px] border border-[#1236a3] bg-white px-3 text-[12px] font-semibold text-[#1236a3] hover:bg-[#f3f6fd]"
                    >
                      {t('execution.attendance.signNow')}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => onRemoveAttendee(att.id)}
                  className="text-[12px] font-semibold text-neutral-400 hover:text-error-600"
                >
                  ×
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add an attendee inline form */}
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className="space-y-4 rounded-[10px] border border-[#e2e8f5] bg-[#f9fafc] p-4"
      >
        <h4 className="text-[14px] font-bold text-neutral-900">{t('execution.attendance.addTitle')}</h4>

        {askedToSign && (
          <p role="status" className="rounded-[8px] border border-[#fde68a] bg-[#fffbeb] px-3 py-2 text-[13px] font-medium text-[#92400e]">
            {t('execution.attendance.askToSign', { name: askedToSign })}
          </p>
        )}

        {remainingSuggestions.length > 0 && (
          <div className="space-y-2 rounded-[8px] border border-[#dbe4f7] bg-white p-3">
            <p className="text-[11px] font-semibold text-neutral-600">
              {t('execution.attendance.quickPickTitle')}
            </p>
            <div className="flex flex-wrap gap-2">
              {remainingSuggestions.map((person) => (
                <div
                  key={`${person.organization}-${person.name}`}
                  className="inline-flex items-center overflow-hidden rounded-[8px] border border-[#c7d7fa] bg-[#f3f6fd] text-[12px]"
                >
                  <button
                    type="button"
                    onClick={() => applySuggestionToForm(person)}
                    className="px-2.5 py-1 text-start font-medium text-[#1236a3] transition hover:bg-[#e8edfc]"
                    title={t('execution.attendance.fillForm')}
                  >
                    <span className="font-semibold">{person.name}</span>
                    {person.position ? (
                      <span className="ms-1 text-[11px] text-neutral-500">· {person.position}</span>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    onClick={() => quickAddAttendees([person])}
                    className="border-s border-[#c7d7fa] bg-[#1236a3] px-2 py-1 font-bold text-white transition hover:bg-[#0e2a80]"
                    aria-label={`${t('execution.attendance.add')} ${person.name}`}
                    title={t('execution.attendance.add')}
                  >
                    +
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div
            ref={nameBoxRef}
            className="relative"
            onBlur={(e) => {
              if (!nameBoxRef.current?.contains(e.relatedTarget as Node | null)) {
                setNameMenuOpen(false)
              }
            }}
          >
            <label className="mb-1 block text-[12px] font-medium text-neutral-700">
              {t('execution.attendance.name')} <span className="text-error-600">*</span>
            </label>
            <div className="relative flex items-center">
              <input
                ref={nameInputRef}
                type="text"
                autoComplete="off"
                placeholder={t('execution.attendance.namePlaceholder', 'Type or select name')}
                value={name}
                onFocus={() => {
                  if (suggestedAttendees.length > 0) setNameMenuOpen(true)
                }}
                onChange={(e) => {
                  const val = e.target.value
                  setName(val)
                  setFormError('')
                  setAskedToSign('')
                  if (suggestedAttendees.length > 0) setNameMenuOpen(true)
                  const matched = suggestedAttendees.find(
                    (item) => item.name.trim().toLowerCase() === val.trim().toLowerCase(),
                  )
                  if (matched) {
                    if (!position.trim() && matched.position) setPosition(matched.position)
                    setOrganization(matched.organization)
                  }
                }}
                required
                className={cn(
                  'h-11 w-full rounded-sm border border-[#d9dde6] bg-white ps-3.5 text-[13px] text-neutral-900 placeholder:text-[13px] placeholder:font-normal placeholder:text-neutral-400 transition-[border-color,box-shadow] focus:border-primary focus:outline-none focus:shadow-[0_0_0_3px_var(--color-primary-subtle)]',
                  suggestedAttendees.length > 0 ? 'pe-9' : 'pe-3.5',
                )}
              />
              {suggestedAttendees.length > 0 && (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={t('execution.attendance.fillForm')}
                  aria-expanded={nameMenuOpen}
                  onClick={() => {
                    setNameMenuOpen((prev) => {
                      const next = !prev
                      if (next) nameInputRef.current?.focus()
                      return next
                    })
                  }}
                  className="absolute inset-y-0 end-0 flex w-9 items-center justify-center text-neutral-600 hover:text-neutral-900"
                >
                  <SelectDropdownIcon
                    className={cn('shrink-0 transition-transform duration-150', nameMenuOpen && 'rotate-180')}
                  />
                </button>
              )}
            </div>

            {nameMenuOpen &&
              (filteredNameOptions.length > 0 ||
                (Boolean(name.trim()) &&
                  !suggestedAttendees.some(
                    (item) => item.name.trim().toLowerCase() === name.trim().toLowerCase(),
                  ))) && (
                <div
                  role="listbox"
                  className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-sm border border-hairline bg-white p-1 shadow-pop"
                >
                  {filteredNameOptions.map((item) => {
                    const isSelected = item.name.trim().toLowerCase() === name.trim().toLowerCase()
                    const alreadyRecorded = existingNames.has(attendeeKey(item.name))
                    return (
                      <button
                        key={`${item.organization}-${item.name}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        disabled={signedNames.has(attendeeKey(item.name))}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          applySuggestionToForm(item)
                          setNameMenuOpen(false)
                        }}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 rounded-xs px-3 py-2 text-start transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                          isSelected ? 'bg-primary-subtle' : 'hover:bg-neutral-50',
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-semibold text-neutral-900">{item.name}</p>
                          {item.position ? (
                            <p className="truncate text-[11.5px] text-neutral-500">{item.position}</p>
                          ) : null}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {alreadyRecorded && (
                            <span className="text-[11px] font-semibold text-success-700" aria-hidden>
                              ✓
                            </span>
                          )}
                          <span className="rounded-xs bg-primary-subtle px-2 py-0.5 text-[11px] font-semibold text-primary">
                            {t(`execution.attendance.parties.${ORG_LABEL_KEYS[item.organization] ?? 'observer'}`)}
                          </span>
                        </div>
                      </button>
                    )
                  })}
                  {Boolean(name.trim()) &&
                    !suggestedAttendees.some(
                      (item) => item.name.trim().toLowerCase() === name.trim().toLowerCase(),
                    ) && (
                      <button
                        type="button"
                        role="option"
                        aria-selected={false}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => setNameMenuOpen(false)}
                        className="flex w-full items-center gap-2 rounded-xs border-t border-neutral-100 px-3 py-2 text-start text-[12.5px] font-medium text-primary transition-colors hover:bg-primary-subtle"
                      >
                        <span className="truncate">
                          {t('execution.attendance.useManualName', {
                            name: name.trim(),
                            defaultValue: `Use "${name.trim()}"`,
                          })}
                        </span>
                      </button>
                    )}
                </div>
              )}
          </div>

          <div>
            <label className="mb-1 block text-[12px] font-medium text-neutral-700">
              {t('execution.attendance.position')}
            </label>
            <SelectField
              value={organization}
              onChange={(val) => setOrganization(val as AttendeeRecord['organization'])}
              options={(['Client', 'Audit team', 'Observer'] as const).map((org) => ({
                value: org,
                label: t(`execution.attendance.parties.${ORG_LABEL_KEYS[org]}`),
              }))}
            />
          </div>

          <div>
            <label className="mb-1 block text-[12px] font-medium text-neutral-700">
              {t('execution.attendance.organization')}
            </label>
            <input
              type="text"
              autoComplete="off"
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              className="h-11 w-full rounded-sm border border-[#d9dde6] bg-white px-3.5 text-[13px] text-neutral-900 transition-[border-color,box-shadow] focus:border-primary focus:outline-none focus:shadow-[0_0_0_3px_var(--color-primary-subtle)]"
            />
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 text-[13px] font-medium text-neutral-700">
          <Checkbox
            checked={attendedRemotely}
            onChange={() => setAttendedRemotely((prev) => !prev)}
          />
          <span>{t('execution.attendance.remoteLabel')}</span>
        </label>

        {/* Signature Pad */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-neutral-700">{t('execution.attendance.signature')}</span>
            <div className="inline-flex rounded-[8px] border border-[#e2e2e2] bg-white p-0.5 text-[12px]">
              {(['draw', 'type', 'upload'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    if (mode === signatureMode) return
                    resetSignature() // leaving Draw drops the canvas, so nothing half-made is kept
                    setSignatureMode(mode)
                  }}
                  className={cn(
                    'rounded-[6px] px-3 py-1 font-medium capitalize transition',
                    signatureMode === mode
                      ? 'bg-[#1236a3] text-white'
                      : 'text-neutral-600 hover:text-neutral-900',
                  )}
                >
                  {t(`execution.attendance.modes.${mode}`)}
                </button>
              ))}
            </div>
          </div>

          {signatureMode === 'draw' && (
            <div className="space-y-2">
              <div className="relative overflow-hidden rounded-[8px] border border-dashed border-[#c7d7fa] bg-white">
                <canvas
                  ref={canvasRef}
                  width={900}
                  height={140}
                  onMouseDown={startDrawing}
                  onMouseMove={draw}
                  onMouseUp={stopDrawing}
                  onMouseLeave={stopDrawing}
                  onTouchStart={startDrawing}
                  onTouchMove={draw}
                  onTouchEnd={stopDrawing}
                  className="h-[140px] w-full cursor-crosshair touch-none"
                />
                {!hasDrawn && (
                  <span className="pointer-events-none absolute bottom-2 start-3 text-[11px] text-neutral-400">
                    {t('execution.attendance.signHere')}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={clearCanvas}
                  className="h-8 rounded-[6px] border border-[#e2e2e2] bg-white px-3 text-[12px] font-medium text-neutral-700 hover:bg-neutral-50"
                >
                  {t('execution.attendance.clear')}
                </button>
                <button
                  type="button"
                  onClick={handleUseSignature}
                  className="h-8 rounded-[6px] border border-[#1236a3] bg-white px-3 text-[12px] font-semibold text-[#1236a3] hover:bg-[#f3f6fd]"
                >
                  {t('execution.attendance.saveSignature')}
                </button>
                {capturedSignature && (
                  <span className="text-[12px] font-medium text-[#15803d]">{t('execution.attendance.captured')}</span>
                )}
              </div>
            </div>
          )}

          {signatureMode === 'type' && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={typedSignature}
                onChange={(e) => {
                  setTypedSignature(e.target.value)
                  setCapturedSignature('')
                  setFormError('')
                }}
                placeholder={t('execution.attendance.typePlaceholder')}
                className="h-10 flex-1 rounded-[8px] border border-[#e2e2e2] bg-white px-3 font-serif text-[15px] italic text-[#1236a3]"
              />
              <button
                type="button"
                onClick={handleUseSignature}
                className="h-10 rounded-[8px] border border-[#1236a3] bg-white px-3.5 text-[12px] font-semibold text-[#1236a3] hover:bg-[#f3f6fd]"
              >
                {t('execution.attendance.saveSignature')}
              </button>
            </div>
          )}

          {signatureMode === 'upload' && (
            <>
              <IcascoFileDropzone
                fileName={uploadedFile?.name}
                onSelectFile={(file) => {
                  resetSignature()
                  setFormError('')
                  signatureImageOf(file)
                    .then((image) => {
                      setUploadedFile(file)
                      setCapturedSignature(image)
                    })
                    .catch(() => setFormError(t('execution.attendance.imageUnreadable', { name: file.name })))
                }}
                onClear={() => {
                  setUploadedFile(null)
                  setCapturedSignature('')
                }}
                hint={t('execution.dropzone.hintImage')}
              />
              {uploadedFile && capturedSignature && (
                <img
                  src={capturedSignature}
                  alt={t('execution.attendance.signature')}
                  className="h-20 rounded-[8px] border border-[#e2e2e2] bg-white p-1"
                />
              )}
            </>
          )}

          <p className="text-[11px] text-neutral-400">{t('execution.attendance.signatureHint')}</p>
        </div>

        {formError && <p role="alert" className="text-[12px] font-medium text-error-600">{formError}</p>}

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            className="h-10 rounded-[8px] bg-[#1236a3] px-5 text-[13px] font-semibold text-white transition hover:bg-[#0e2a80]"
          >
            {t('execution.attendance.add')}
          </button>
        </div>
      </form>
    </section>
  )
}
