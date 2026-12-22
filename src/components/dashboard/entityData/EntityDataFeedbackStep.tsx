import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { AppIcon, AttachIcon, BoldIcon, ExternalLinkIcon, LinkIcon, UserIcon } from '@/components/icons'
import { ErrorState, SelectField, fieldTitleClassName } from '@/components/ui'
import { UploadErrorBanner, UploadingStatus } from '@/components/ui/UploadFeedback'
import { Button } from '@/components/ui/Button'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { useApplicationForm } from '@/components/dashboard/entityData/ApplicationFormContext'
import { ApiError } from '@/lib/api/client'
import {
  listInformationRequired,
  submitInformationRequiredResponse,
  uploadApplicationDocument,
  type InformationRequiredItem,
} from '@/lib/api/certificationApplicationApi'
import { getAuthSession } from '@/lib/authStorage'
import { getFeedbackThread, reopenApplication, sendFeedback, type FeedbackMessage as ChatComment } from '@/lib/api/applicationFeedbackApi'
import { ROUTES } from '@/lib/routes'
import {
  DOCUMENT_UPLOAD_LIMITS,
  documentUploadRejection,
} from '@/components/dashboard/entityData/applicationTypes'
import { useUploadRejectionMessage } from '@/hooks/useUploadState'
import { cn } from '@/lib/utils'

type MessageAuthor = 'reviewer' | 'applicant'

export interface FeedbackMessage {
  id: string
  author: MessageAuthor
  name: string
  role: string
  timestamp: string
  text: string
  attachments?: string[]
  showCommentLink?: boolean
  /** ms since epoch, to order the thread */
  at?: number
  /** a step the CAB took (approved, rejected…), drawn as a system line instead of a bubble */
  event?: boolean
}

const prettyStatus = (s: string) => s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())
/** A CAB status change as a chat message. */
export const eventMessage = (e: { id: string; status: string; note: string | null; at: string }, label: string, timestamp: string): FeedbackMessage => ({
  id: `ev-${e.id}`,
  author: 'reviewer',
  name: '',
  role: '',
  timestamp,
  text: `${label}: ${prettyStatus(e.status)}${e.note ? ` — ${e.note}` : ''}`,
  at: Date.parse(e.at),
  event: true,
})

const LINK_RE = /\[([^\]]+)\]\(([^)]+)\)/
const BOLD_RE = /\*\*([^*]+)\*\*/

/** Renders **bold** and [text](url) markdown inline for message bodies. */
function renderRichText(text: string): ReactNode[] {
  const nodes: ReactNode[] = []
  let rest = text
  let key = 0
  while (rest.length > 0) {
    const link = rest.match(LINK_RE)
    const bold = rest.match(BOLD_RE)
    const linkAt = link ? link.index! : Infinity
    const boldAt = bold ? bold.index! : Infinity
    if (linkAt === Infinity && boldAt === Infinity) {
      nodes.push(rest)
      break
    }
    if (linkAt < boldAt) {
      if (linkAt > 0) nodes.push(rest.slice(0, linkAt))
      // Message text now comes from the server, so only http(s) links become anchors
      nodes.push(
        /^https?:\/\//i.test(link![2]) ? (
          <a
            key={key++}
            href={link![2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline"
          >
            {link![1]}
          </a>
        ) : (
          link![0]
        )
      )
      rest = rest.slice(linkAt + link![0].length)
    } else {
      if (boldAt > 0) nodes.push(rest.slice(0, boldAt))
      nodes.push(
        <strong key={key++} className="font-semibold">
          {bold![1]}
        </strong>
      )
      rest = rest.slice(boldAt + bold![0].length)
    }
  }
  return nodes
}

function TimelineDot({ variant }: { variant: 'primary' | 'muted' }) {
  return (
    <span
      className={cn(
        'mt-1 size-6 shrink-0 rounded-full border-4 border-white shadow-[0_1px_3px_rgba(0,0,0,0.1),0_1px_2px_-1px_rgba(0,0,0,0.1)]',
        variant === 'primary' ? 'bg-primary' : 'bg-[#7c7c7c]'
      )}
      aria-hidden
    />
  )
}

function ComposerToolbarButton({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-[var(--radius-sm)] p-2 text-neutral-600 hover:bg-white"
      aria-label={label}
    >
      {children}
    </button>
  )
}

function AttachmentChips({ names }: { names: string[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {names.map((name, index) => (
        <span
          key={`${name}-${index}`}
          className="flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[#d1dbfa] bg-[#f3f6fd] px-2.5 py-1 text-[13px] text-neutral-700"
        >
          <AppIcon icon={AttachIcon} size={14} className="text-primary" />
          {name}
        </span>
      ))}
    </div>
  )
}

export function MessageBubble({ message }: { message: FeedbackMessage }) {
  const { t } = useTranslation()
  const isReviewer = message.author === 'reviewer'

  if (message.event) {
    return (
      <div className="flex items-center gap-3 text-[13px] text-neutral-500">
        <span className="h-px flex-1 bg-[#e2e8f0]" />
        <span className="rounded-[4px] bg-[#e8edfc] px-3 py-1 font-medium text-primary">{message.text}</span>
        <time>{message.timestamp}</time>
        <span className="h-px flex-1 bg-[#e2e8f0]" />
      </div>
    )
  }

  return (
    <div className={cn('flex items-start gap-5', !isReviewer && 'justify-end')}>
      {isReviewer && <TimelineDot variant="primary" />}
      <div
        className={cn(
          'flex min-w-0 flex-1 flex-col gap-[15px] rounded-[var(--radius-md)] p-[25px]',
          isReviewer
            ? 'border border-[#a3b8f5] bg-[rgba(232,237,252,0.5)]'
            : 'border border-[#989898] bg-[#f4f4f4]'
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {isReviewer ? (
              <UserAvatar
                alt={message.name}
                className="size-10 rounded-[12px] shadow-[0_1px_3px_rgba(0,0,0,0.1),0_1px_2px_-1px_rgba(0,0,0,0.1)]"
              />
            ) : (
              <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-[#7c7c7c]">
                <AppIcon icon={UserIcon} size={24} className="text-white" />
              </span>
            )}
            <div>
              <p className={cn(fieldTitleClassName, 'text-neutral-900')}>{message.name}</p>
              <p className={cn('text-[12px] leading-normal', isReviewer ? 'text-neutral-600' : 'text-[#7c7c7c]')}>
                {message.role}
              </p>
            </div>
          </div>
          <time className={cn('text-[14px] leading-[1.6]', isReviewer ? 'text-neutral-600' : 'text-[#7c7c7c]')}>
            {message.timestamp}
          </time>
        </div>

        {message.text && (
          <p className="whitespace-pre-wrap text-[16px] leading-[1.6] text-neutral-900">
            {renderRichText(message.text)}
          </p>
        )}

        {message.attachments && message.attachments.length > 0 && (
          <AttachmentChips names={message.attachments} />
        )}

        {message.showCommentLink && (
          <Button
            type="button"
            variant="primary"
            className="h-12 w-fit gap-2 rounded-[var(--radius-sm)] px-6 text-[14px] font-semibold"
          >
            {t('accreditation.entityData.feedback.goToCommentReview')}
            <AppIcon icon={ExternalLinkIcon} size={14} className="text-white" />
          </Button>
        )}
      </div>
      {!isReviewer && <TimelineDot variant="muted" />}
    </div>
  )
}

export function EntityDataFeedbackStep({ hideEdit = false }: { hideEdit?: boolean } = {}) {
  const { t, i18n } = useTranslation()
  const { applicationId, handleApiError, status } = useApplicationForm()
  // Finding 8: once the application is decided the thread is closed for the client.
  // the chat stays open for the whole application and closes once the certificate is issued
  const [decided, setDecided] = useState(false)
  const session = getAuthSession()
  const applicantName =
    session?.user?.email ?? t('accreditation.entityData.feedback.applicantName')
  const applicantRole = session?.role?.name ?? t('accreditation.entityData.feedback.applicantRole')
  const reviewerRole = t('accreditation.entityData.feedback.reviewerRole')

  const [reply, setReply] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [uploadError, setUploadError] = useState<string | null>(null)
  const rejectionMessage = useUploadRejectionMessage()
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [requests, setRequests] = useState<InformationRequiredItem[]>([])
  const [comments, setComments] = useState<ChatComment[]>([])
  const [events, setEvents] = useState<{ id: string; status: string; note: string | null; at: string }[]>([])
  const [reopening, setReopening] = useState(false)
  const [loading, setLoading] = useState(Boolean(applicationId))
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [targetId, setTargetId] = useState('')
  const [sending, setSending] = useState(false)

  useEffect(() => {
    if (!applicationId) return
    let cancelled = false
    // the same thread the CAB sees: its feedback messages and the client's, next to the information requests
    getFeedbackThread(applicationId).then((r) => { if (cancelled) return; setComments(r.messages); setEvents(r.events); setDecided(r.closed) }, () => undefined)
    listInformationRequired(applicationId)
      .then((items) => {
        if (cancelled) return
        setRequests([...items].sort((a, b) => Date.parse(a.requestedOn) - Date.parse(b.requestedOn)))
      })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) handleApiError(error)
        else setLoadError(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [applicationId, reloadKey, handleApiError])

  // Replies go to the chosen request, else the oldest one still unanswered, else the latest
  const replyTo = requests.some((request) => request.id === targetId)
    ? targetId
    : (requests.find((request) => request.responses.length === 0) ?? requests[requests.length - 1])?.id ?? ''

  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat(i18n.language, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))

  const commentMessages: FeedbackMessage[] = comments.map((c) => ({
    id: `c-${c.id}`,
    author: c.fromCab ? ('reviewer' as const) : ('applicant' as const),
    name: c.by || (c.fromCab ? reviewerRole : applicantName),
    role: c.fromCab ? reviewerRole : applicantRole,
    timestamp: formatDate(c.at),
    text: c.text,
    at: Date.parse(c.at),
  }))
  const eventMessages = events.map((e) => eventMessage(e, t('applicationFeedback.statusChanged', 'Status'), formatDate(e.at)))
  const messages: FeedbackMessage[] = requests.flatMap((request) => [
    {
      id: request.id,
      author: 'reviewer' as const,
      name: request.requestedBy?.fullName ?? reviewerRole,
      role: reviewerRole,
      timestamp: formatDate(request.requestedOn),
      text: [
        request.informationItem,
        request.referenceClause &&
          t('accreditation.entityData.feedback.reference', { value: request.referenceClause }),
        request.dueDate &&
          t('accreditation.entityData.feedback.dueDate', {
            value: new Date(request.dueDate).toLocaleDateString(i18n.language, { timeZone: 'UTC' }),
          }),
      ]
        .filter(Boolean)
        .join('\n'),
    },
    ...[...request.responses]
      .sort((a, b) => Date.parse(a.submittedOn) - Date.parse(b.submittedOn))
      .map((response) => ({
        id: response.id,
        author: 'applicant' as const,
        name: response.submittedBy?.fullName ?? applicantName,
        role: applicantRole,
        timestamp: formatDate(response.submittedOn),
        at: Date.parse(response.submittedOn),
        text: response.response ?? '',
        attachments: response.attachments.length
          ? response.attachments.map((file) => file.originalName || file.fileName || file.fileUrl)
          : undefined,
      })),
  ])

  /** Wraps the current selection (or inserts a placeholder) with markers. */
  const surroundSelection = (before: string, after: string, placeholder: string) => {
    const el = textareaRef.current
    if (!el) return
    const start = el.selectionStart
    const end = el.selectionEnd
    const selected = reply.slice(start, end) || placeholder
    const next = reply.slice(0, start) + before + selected + after + reply.slice(end)
    setReply(next)
    requestAnimationFrame(() => {
      el.focus()
      const caret = start + before.length + selected.length
      el.setSelectionRange(caret, caret)
    })
  }

  const applyBold = () => surroundSelection('**', '**', t('accreditation.entityData.feedback.boldPlaceholder'))

  const insertLink = () => {
    const url = window.prompt(t('accreditation.entityData.feedback.linkPrompt'))
    if (!url) return
    const el = textareaRef.current
    const selected =
      el && el.selectionStart !== el.selectionEnd
        ? reply.slice(el.selectionStart, el.selectionEnd)
        : t('accreditation.entityData.feedback.linkText')
    surroundSelection(`[${selected}](`, ')', url)
  }

  const onSelectFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (!selected.length) return

    // Same limits as the documents step, checked before the send uploads them
    const accepted: File[] = []
    let rejectionText: string | null = null
    for (const file of selected) {
      const rejection = documentUploadRejection(file)
      if (rejection) {
        rejectionText =
          rejectionText ?? rejectionMessage(rejection, file, DOCUMENT_UPLOAD_LIMITS)
        continue
      }
      accepted.push(file)
    }
    setUploadError(rejectionText)
    if (accepted.length) setFiles((prev) => [...prev, ...accepted])
  }

  // an unanswered information request (or the one picked) takes the reply; otherwise it is a plain chat message
  const toRequest = requests.length > 0 && (requests.some((r) => r.responses.length === 0) || requests.some((r) => r.id === targetId))
  const canSend = !sending && Boolean(applicationId) && (toRequest ? reply.trim().length > 0 || files.length > 0 : reply.trim().length > 0)

  const sendReply = async () => {
    if (!canSend || !applicationId) return
    setSending(true)
    try {
      if (!toRequest) {
        await sendFeedback(applicationId, 'client', reply)
        setReply('')
        setReloadKey((key) => key + 1)
        return
      }
      const attachments = await Promise.all(
        files.map(async (file) => {
          const uploaded = await uploadApplicationDocument(file)
          return {
            fileUrl: uploaded.fileUrl,
            fileName: uploaded.fileName,
            originalName: file.name,
            mimeType: uploaded.mimeType,
            fileSize: uploaded.sizeBytes,
          }
        })
      )
      await submitInformationRequiredResponse(applicationId, replyTo, {
        response: reply.trim() || null,
        attachments: attachments.length ? attachments : undefined,
      })
      setReply('')
      setFiles([])
      setReloadKey((key) => key + 1)
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) setDecided(true)
      else handleApiError(error)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-5">
      <div className="rounded-[var(--radius-md)] border border-[#ececec] bg-white p-6">
      {loading ? (
        <p className="text-center text-[14px] text-neutral-500">
          {t('accreditation.entityData.feedback.loading')}
        </p>
      ) : loadError ? (
        <ErrorState
          onRetry={() => {
            setLoadError(false)
            setLoading(true)
            setReloadKey((key) => key + 1)
          }}
        />
      ) : requests.length === 0 && comments.length === 0 && events.length === 0 ? (
        <p className="text-center text-[14px] text-neutral-500">
          {t('accreditation.entityData.feedback.noFeedback')}
        </p>
      ) : (
        <div className="flex flex-col gap-5">
          {requests.length > 0 && <div>
            <h3 className="mb-3 text-[16px] font-semibold text-neutral-900">
              {t('accreditation.entityData.feedback.requestedTitle')}
            </h3>
            <ul className="flex flex-col gap-3">
              {requests.map((request) => (
                <li
                  key={`request-${request.id}`}
                  className="rounded-[12px] border border-[#a3b8f5] bg-[rgba(232,237,252,0.5)] p-4"
                >
                  <p className="whitespace-pre-wrap text-[16px] leading-[1.6] text-neutral-900">
                    {request.informationItem}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-neutral-600">
                    {request.referenceClause ? (
                      <span>{t('accreditation.entityData.feedback.reference', { value: request.referenceClause })}</span>
                    ) : null}
                    {request.dueDate ? (
                      <span>
                        {t('accreditation.entityData.feedback.dueDate', {
                          value: new Date(request.dueDate).toLocaleDateString(i18n.language, { timeZone: 'UTC' }),
                        })}
                      </span>
                    ) : null}
                    {request.priority ? <span>{request.priority}</span> : null}
                  </div>
                </li>
              ))}
            </ul>
          </div>}
          {[...messages.filter((message) => message.author === 'applicant'), ...commentMessages, ...eventMessages]
            .sort((a, b) => (a.at ?? 0) - (b.at ?? 0))
            .map((message) => (
              <MessageBubble key={message.id} message={message} />
            ))}
        </div>
      )}
    </div>

      {status === 'REJECTED' && applicationId && !hideEdit && (
        <div className="flex items-center justify-between gap-4 rounded-[var(--radius-md)] border border-[#f3c9c4] bg-[rgba(252,234,232,0.5)] px-4 py-3">
          <p className="text-[14px] text-neutral-700">{t('applicationFeedback.rejectedHint', 'This request was rejected. You can answer here, or correct the marked fields and submit it again.')}</p>
          <Button type="button" variant="primary" disabled={reopening} onClick={async () => {
            setReopening(true)
            try {
              const copy = await reopenApplication(applicationId)
              window.location.assign(`${ROUTES.certificationRequestNew}?id=${copy.data.id}`)
            } catch {
              setReopening(false)
            }
          }}>
            {t('applicationFeedback.editAndResubmit', 'Edit and resubmit')}
          </Button>
        </div>
      )}

      {decided && (requests.length > 0 || comments.length > 0) && (
        <p className="rounded-[var(--radius-md)] border border-[#ececec] bg-[#fafafa] px-4 py-3 text-[14px] leading-relaxed text-neutral-600">
          {t('accreditation.entityData.feedback.closed')}
        </p>
      )}

      <div
        className={cn(
          'rounded-[var(--radius-md)] border border-[#e2e8f0] bg-white p-[17px] shadow-[0_6px_20px_rgba(153,155,168,0.1)]',
          decided && 'hidden'
        )}
      >
        {requests.length > 1 && (
          <div className="mb-3">
            <SelectField
              label={t('accreditation.entityData.feedback.replyTo')}
              value={replyTo}
              onChange={setTargetId}
              options={requests.map((request, index) => ({
                value: request.id,
                label: `${index + 1}. ${request.informationItem.slice(0, 80)}`,
              }))}
            />
          </div>
        )}
        <div className="rounded-[var(--radius-md)] bg-[#f4f4f4] p-2">
          <textarea
            ref={textareaRef}
            value={reply}
            disabled={sending}
            onChange={(event) => setReply(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                event.preventDefault()
                sendReply()
              }
            }}
            className="min-h-24 w-full resize-none rounded-[var(--radius-md)] border-0 bg-transparent p-4 text-[16px] leading-[1.6] text-neutral-900 placeholder:text-[#989898] focus:outline-none focus:ring-0 disabled:cursor-not-allowed"
          />

          {files.length > 0 && (
            <div className="px-4 pb-2">
              <div className="flex flex-wrap gap-2">
                {files.map((file, index) => (
                  <span
                    key={`${file.name}-${index}`}
                    className="flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[#d1dbfa] bg-white px-2.5 py-1 text-[13px] text-neutral-700"
                  >
                    <AppIcon icon={AttachIcon} size={14} className="text-primary" />
                    {file.name}
                    <button
                      type="button"
                      onClick={() => setFiles((prev) => prev.filter((_, i) => i !== index))}
                      className="text-neutral-400 hover:text-error-500"
                      aria-label={t('accreditation.entityData.feedback.removeAttachment')}
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          {sending && files.length > 0 && (
            <div className="px-4 pb-2">
              <UploadingStatus />
            </div>
          )}

          {uploadError && (
            <div className="px-4 pb-2">
              <UploadErrorBanner
                message={uploadError}
                onDismiss={() => setUploadError(null)}
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#bdbdbd] px-4 pb-4 pt-[17px]">
            <div className="flex items-center gap-4">
              <ComposerToolbarButton label={t('accreditation.entityData.feedback.bold')} onClick={applyBold}>
                <AppIcon icon={BoldIcon} size={20} />
              </ComposerToolbarButton>
              <span className="h-6 w-px bg-[#bdbdbd]" aria-hidden />
              <ComposerToolbarButton label={t('accreditation.entityData.feedback.insertLink')} onClick={insertLink}>
                <AppIcon icon={LinkIcon} size={20} />
              </ComposerToolbarButton>
              <span className="h-6 w-px bg-[#bdbdbd]" aria-hidden />
              <ComposerToolbarButton
                label={t('accreditation.entityData.feedback.attach')}
                onClick={() => fileInputRef.current?.click()}
              >
                <AppIcon icon={AttachIcon} size={20} />
              </ComposerToolbarButton>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={onSelectFiles}
              />
            </div>
            <Button
              type="button"
              variant="primary"
              onClick={sendReply}
              disabled={!canSend}
              className="h-12 rounded-[var(--radius-sm)] px-6 text-[16px] font-semibold"
            >
              {sending ? t('accreditation.entityData.feedback.sending') : t('accreditation.entityData.feedback.sendReply')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
