import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui'
import { getCabProfile } from '@/lib/api/cabApi'
import {
  addQuotationComment,
  getClientQuotation,
  listQuotationComments,
  type QuotationComment,
} from '@/lib/api/clientQuotationsApi'
import { getAuthSession } from '@/lib/authStorage'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

interface QuotationCommentsProps {
  /** Which side is reading: it picks the API and which messages count as "mine". */
  scope: 'cab' | 'client'
  quotationId: string
  /** False once the thread is closed for this side (the quotation was decided). */
  canPost: boolean
  /** CAB company display name so CAB messages show the company name rather than an individual employee name. */
  cabName?: string | null
  /** Client organization display name. */
  clientName?: string | null
}

const REFRESH_MS = 20000

/** The conversation between the CAB and the client about one quotation. */
export function QuotationComments({
  scope,
  quotationId,
  canPost,
  cabName,
  clientName,
}: QuotationCommentsProps) {
  const { t, i18n } = useTranslation()
  const [comments, setComments] = useState<QuotationComment[] | null>(null)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [resolvedCabName, setResolvedCabName] = useState<string>(cabName?.trim() || '')

  useEffect(() => {
    if (cabName?.trim()) {
      setResolvedCabName(cabName.trim())
      return
    }
    let cancelled = false
    if (scope === 'cab') {
      const sessionOrg = getAuthSession()?.organization?.name?.trim() || ''
      if (sessionOrg) setResolvedCabName(sessionOrg)
      getCabProfile()
        .then(({ cab }) => {
          if (cancelled) return
          const name = cab?.tradingBrandName?.trim() || cab?.legalEntityName?.trim() || sessionOrg
          if (name) setResolvedCabName(name)
        })
        .catch(() => undefined)
    } else {
      getClientQuotation(quotationId)
        .then((record) => {
          if (cancelled) return
          const name = record?.quotation.cabName?.trim() || ''
          if (name) setResolvedCabName(name)
        })
        .catch(() => undefined)
    }
    return () => {
      cancelled = true
    }
  }, [cabName, quotationId, scope])

  const titleId = useId()
  const viewport = useRef<HTMLDivElement>(null)
  const followLatest = useRef(true)
  const postedComments = useRef(new Map<string, QuotationComment>())
  const orderedComments = useMemo(
    () => [...(comments ?? [])].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)),
    [comments],
  )
  const newestId = orderedComments.at(-1)?.id

  useLayoutEffect(() => {
    const scrollArea = viewport.current
    if (scrollArea && followLatest.current) scrollArea.scrollTop = scrollArea.scrollHeight
  }, [newestId, orderedComments.length])

  // The other side writes from their own session, so re-read now and then and when the tab regains focus.
  useEffect(() => {
    let active = true
    let requestSequence = 0
    const load = () => {
      const sequence = ++requestSequence
      listQuotationComments(scope, quotationId).then((incoming) => {
        if (!active || sequence !== requestSequence) return
        for (const comment of incoming) postedComments.current.delete(comment.id)
        setComments([...incoming, ...postedComments.current.values()])
      }).catch(() => undefined)
    }
    load()
    const timer = setInterval(load, REFRESH_MS)
    window.addEventListener('focus', load)
    return () => {
      active = false
      clearInterval(timer)
      window.removeEventListener('focus', load)
    }
  }, [scope, quotationId])

  const send = async () => {
    if (!draft.trim() || sending) return
    setSending(true)
    try {
      const created = await addQuotationComment(scope, quotationId, draft)
      followLatest.current = true
      postedComments.current.set(created.id, created)
      setComments((prev) => [...(prev ?? []).filter((comment) => comment.id !== created.id), created])
      setDraft('')
    } catch (error) {
      toast.error(getUserErrorMessage(error, t))
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-[16px] border border-[#ececec] bg-white p-5">
      <div>
        <h2 id={titleId} className="text-[16px] font-semibold text-neutral-900">{t('quotationComments.title', 'Comments')}</h2>
        <p className="mt-0.5 text-[13px] text-neutral-500">
          {scope === 'client'
            ? t('quotationComments.subtitleClient', 'Questions or changes for your certification body? Write them here.')
            : t('quotationComments.subtitleCab', 'Reply to the client or add a note. The client sees every comment.')}
        </p>
      </div>

      {comments && comments.length === 0 && (
        <p className="text-[13px] text-neutral-500">{t('quotationComments.empty', 'No comments yet.')}</p>
      )}

      {comments && comments.length > 0 && (
        <div
          ref={viewport}
          role="region"
          aria-labelledby={titleId}
          tabIndex={0}
          className="max-h-[22.5rem] overflow-y-auto overscroll-y-contain rounded-[10px] p-1 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary [scrollbar-gutter:stable]"
          onScroll={(event) => {
            const { scrollHeight, clientHeight, scrollTop } = event.currentTarget
            followLatest.current = scrollHeight - clientHeight - scrollTop <= 24
          }}
        >
          <ul className="flex flex-col gap-2.5">
            {orderedComments.map((comment) => {
              const mine = comment.author === scope
              return (
                <li
                  key={comment.id}
                  className={cn(
                    'max-w-[85%] rounded-[12px] border px-3.5 py-2 text-[13px]',
                    mine
                      ? 'self-end rounded-ee-[4px] border-[#1236a3] bg-[#1236a3] text-white'
                      : 'self-start rounded-es-[4px] border-[#e2e5ec] bg-[#f3f4f6] text-neutral-900',
                  )}
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]">
                    <bdi className="font-semibold [overflow-wrap:anywhere]">{comment.author === 'cab' ? resolvedCabName || t('quotationComments.cab', 'Certification body') : clientName?.trim() || comment.authorName}</bdi>
                    <span className={cn('rounded-[4px] px-1.5 py-0.5 text-[11px] font-medium', mine ? 'bg-white/15 text-white' : 'bg-white text-neutral-700')}>
                      {comment.author === 'cab'
                        ? t('quotationComments.cab', 'Certification body')
                        : t('quotationComments.client', 'Client')}
                    </span>
                    <time dateTime={comment.createdAt} className={mine ? 'text-[#e0e7ff]' : 'text-neutral-600'}>
                      <bdi>{new Date(comment.createdAt).toLocaleString(i18n.language)}</bdi>
                    </time>
                  </div>
                  <p className="mt-0.5 whitespace-pre-wrap leading-[1.6] [overflow-wrap:anywhere]" dir="auto">{comment.body}</p>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {canPost ? (
        <div className="flex flex-col gap-2.5">
          <Textarea
            rows={3}
            maxLength={2000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t('quotationComments.placeholder', 'Write a comment…')}
            aria-label={t('quotationComments.placeholder', 'Write a comment…')}
          />
          <div className="flex justify-end">
            <Button type="button" variant="primary" size="sm" disabled={!draft.trim() || sending} onClick={() => void send()}>
              {sending ? t('quotationComments.sending', 'Sending…') : t('quotationComments.send', 'Send')}
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-[12px] text-neutral-500">
          {t('quotationComments.closed', 'Comments are closed because this offer has been decided.')}
        </p>
      )}
    </section>
  )
}