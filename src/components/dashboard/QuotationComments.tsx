import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui'
import {
  addQuotationComment,
  listQuotationComments,
  type QuotationComment,
} from '@/lib/api/clientQuotationsApi'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

interface QuotationCommentsProps {
  /** Which side is reading: it picks the API and which messages count as "mine". */
  scope: 'cab' | 'client'
  quotationId: string
  /** False once the thread is closed for this side (the quotation was decided). */
  canPost: boolean
}

const REFRESH_MS = 20000

/** The conversation between the CAB and the client about one quotation. */
export function QuotationComments({ scope, quotationId, canPost }: QuotationCommentsProps) {
  const { t, i18n } = useTranslation()
  const [comments, setComments] = useState<QuotationComment[] | null>(null)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)

  const load = useCallback(() => {
    listQuotationComments(scope, quotationId).then(setComments).catch(() => undefined)
  }, [scope, quotationId])

  // The other side writes from their own session, so re-read now and then and when the tab regains focus.
  useEffect(() => {
    load()
    const timer = setInterval(load, REFRESH_MS)
    window.addEventListener('focus', load)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', load)
    }
  }, [load])

  const send = async () => {
    if (!draft.trim() || sending) return
    setSending(true)
    try {
      const created = await addQuotationComment(scope, quotationId, draft)
      setComments((prev) => [...(prev ?? []), created])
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
        <h2 className="text-[16px] font-semibold text-neutral-900">{t('quotationComments.title', 'Comments')}</h2>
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
        <ul className="flex flex-col gap-3">
          {comments.map((comment) => {
            const mine = comment.author === scope
            return (
              <li
                key={comment.id}
                className={cn(
                  'max-w-[90%] rounded-[12px] border px-4 py-3 text-[13px]',
                  mine ? 'self-end border-[#d6e2ff] bg-[#f4f7ff]' : 'self-start border-[#ececec] bg-[#f9fafc]',
                )}
              >
                <div className="flex flex-wrap items-center gap-2 text-[12px]">
                  <span className="font-semibold text-neutral-900" dir="auto">{comment.authorName}</span>
                  <span className="rounded-[4px] bg-white px-1.5 py-0.5 text-[11px] font-medium text-neutral-600">
                    {comment.author === 'cab'
                      ? t('quotationComments.cab', 'Certification body')
                      : t('quotationComments.client', 'Client')}
                  </span>
                  <bdi className="text-neutral-500">{new Date(comment.createdAt).toLocaleString(i18n.language)}</bdi>
                </div>
                <p className="mt-1.5 whitespace-pre-line leading-[1.6] text-neutral-800" dir="auto">{comment.body}</p>
              </li>
            )
          })}
        </ul>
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
