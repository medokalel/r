import { authorizedRequest } from '@/lib/api/authorizedClient'

/** One message in the CAB ↔ client thread of an application. `fields` is set when the CAB marked fields as wrong. */
export interface FeedbackMessage {
  id: string
  text: string
  fields: string[] | null
  by: string
  at: string
  /** written by the CAB side of the thread (false: the client) */
  fromCab: boolean
}

// The marked fields ride in the message text as "[[fields:legalInfo.city,branches]]…" (same trick as the section status prefix).
const FIELDS = /^\[\[fields:([^\]]*)\]\]/
export const encodeFeedback = (text: string, fields?: string[]) => (fields ? `[[fields:${fields.join(',')}]]${text}` : text)

interface RawComment {
  id: string
  content: string
  createdBy?: { fullName?: string }
  fromCab?: boolean
  createdAt: string
}
const toMessage = (c: RawComment): FeedbackMessage => {
  const match = FIELDS.exec(c.content)
  return {
    id: c.id,
    text: match ? c.content.slice(match[0].length) : c.content,
    fields: match ? match[1].split(',').filter(Boolean) : null,
    by: c.createdBy?.fullName ?? '',
    fromCab: Boolean(c.fromCab),
    at: c.createdAt,
  }
}

export type FeedbackSide = 'cab' | 'client'

/** The client thread, with whether it is closed (the certificate was issued). */
/** A step the CAB took on the application (approved, rejected, quotation issued…), shown in the chat. */
export interface FeedbackEvent {
  id: string
  status: string
  note: string | null
  at: string
}

export async function getFeedbackThread(applicationId: string, side: FeedbackSide = 'client'): Promise<{ messages: FeedbackMessage[]; closed: boolean; events: FeedbackEvent[] }> {
  const base = side === 'cab' ? '/cab' : ''
  const data = await authorizedRequest<{ messages: RawComment[]; closed: boolean; events: FeedbackEvent[] }>(`${base}/certification-applications/${encodeURIComponent(applicationId)}/feedback`)
  return { messages: data.messages.map(toMessage), closed: data.closed, events: data.events ?? [] }
}

export async function listFeedback(applicationId: string, side: FeedbackSide): Promise<FeedbackMessage[]> {
  return (await getFeedbackThread(applicationId, side)).messages
}

export async function sendFeedback(applicationId: string, side: FeedbackSide, text: string, fields?: string[]): Promise<void> {
  const content = encodeFeedback(text.trim(), fields)
  const path = `/certification-applications/${encodeURIComponent(applicationId)}/${side === 'cab' ? 'comments' : 'feedback'}`
  await authorizedRequest(path, { method: 'POST', body: JSON.stringify(side === 'cab' ? { content, isInternal: false } : { content }) })
}

/** Client: copy a rejected application into a new DRAFT to correct and submit again; the rejected one stays as the record. Resolves to the new application. */
export const reopenApplication = (applicationId: string) =>
  authorizedRequest<{ data: { id: string } }>(`/certification-applications/${encodeURIComponent(applicationId)}/reopen`, { method: 'POST' })
