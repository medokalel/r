import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import {
  AppIcon,
  CalendarIcon,
  DocumentReceivedIcon,
  ErrorCircleIcon,
  InfoIcon,
  NotificationIcon,
  ReceiptIcon,
  SuccessCircleIcon,
  type AppIconComponent,
} from '@/components/icons'
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type AppNotification,
  type NotificationKind,
} from '@/lib/api/notificationsApi'
import { useLive } from '@/lib/live'
import { cn } from '@/lib/utils'
import { canOpenPage } from '@/lib/subscription/access'
import { currentCabAccess } from '@/lib/subscription/store'

const GATHER_MS = 3000

/** Icon and tint by what the notification is about. */
function kindStyle(kind: NotificationKind): { icon: AppIconComponent; bg: string } {
  if (kind.startsWith('quotation') && kind !== 'quotationAccepted' && kind !== 'quotationRejected') return { icon: ReceiptIcon, bg: 'bg-[#dbeafe]' }
  if (kind.startsWith('agreement')) return { icon: DocumentReceivedIcon, bg: 'bg-[#d0fae5]' }
  if (kind.startsWith('plan')) return { icon: CalendarIcon, bg: 'bg-[#fef3c6]' }
  if (kind === 'applicationApproved' || kind === 'quotationAccepted') return { icon: SuccessCircleIcon, bg: 'bg-[#d0fae5]' }
  if (kind === 'applicationRejected' || kind === 'quotationRejected') return { icon: ErrorCircleIcon, bg: 'bg-[#fde8e8]' }
  return { icon: InfoIcon, bg: 'bg-[#fef3c6]' }
}

/**
 * The bell in the CAB and audit client headers: everything approved, pending or sent to the signed-in
 * user, with an unread badge. Tapping a notification marks it read and opens the page it is about.
 */
export function NotificationsBell() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [all, setNotifications] = useState<AppNotification[]>([])
  // "Now" for the relative times, taken when the list is loaded (not during render).
  const [now, setNow] = useState(() => Date.now())

  const refresh = useCallback(() => {
    listNotifications()
      .then((list) => {
        setNotifications(list)
        setNow(Date.now())
      })
      .catch(() => {
        // Keep the last known list if the read fails.
      })
  }, [])

  useEffect(() => {
    refresh()
    window.addEventListener('focus', refresh)
    return () => {
      window.clearTimeout(due.current)
      window.removeEventListener('focus', refresh)
    }
  }, [refresh])
  // colleagues who type in a shared draft save often: the list is read once for all of it
  const due = useRef<number | undefined>(undefined)
  useLive(() => {
    due.current ??= window.setTimeout(() => {
      due.current = undefined
      refresh()
    }, GATHER_MS)
  }, true)

  // nothing about modules the CAB's plan does not have
  const access = currentCabAccess()
  const notifications = access ? all.filter((n) => canOpenPage(access, n.targetPath)) : all
  const unreadCount = notifications.filter((n) => !n.readAt).length

  const relative = (iso: string) => {
    const minutes = Math.round((new Date(iso).getTime() - now) / 60000)
    const rtf = new Intl.RelativeTimeFormat(i18n.language, { numeric: 'auto' })
    if (Math.abs(minutes) < 60) return rtf.format(Math.min(minutes, -1), 'minute')
    if (Math.abs(minutes) < 1440) return rtf.format(Math.round(minutes / 60), 'hour')
    return rtf.format(Math.round(minutes / 1440), 'day')
  }

  const openNotification = (n: AppNotification) => {
    markNotificationRead(n.id)
    setOpen(false)
    navigate(n.targetPath)
  }

  const markAll = () => {
    markAllNotificationsRead(notifications)
    refresh()
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          if (!open) refresh()
          setOpen((prev) => !prev)
        }}
        className="relative flex size-10 items-center justify-center text-neutral-600 hover:text-primary"
        aria-label={t('notifications.title', 'Notifications')}
        aria-expanded={open}
      >
        <AppIcon icon={NotificationIcon} size={26} />
        {unreadCount > 0 && (
          <span className="absolute end-1 top-0.5 flex size-[18px] items-center justify-center rounded-full bg-[#1236a3] text-[11px] font-semibold leading-none text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} aria-hidden />
          <div
            role="dialog"
            aria-label={t('notifications.title', 'Notifications')}
            className="fixed inset-x-3 top-20 z-40 mt-2 flex flex-col rounded-[var(--radius-md)] border border-[#ececec] bg-white shadow-[0_10px_30px_rgba(0,0,0,0.12)] sm:absolute sm:inset-x-auto sm:end-0 sm:top-full sm:w-[360px] sm:max-w-[calc(100vw-24px)]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#ececec] px-4 py-3">
              <p className="text-body-2-medium text-neutral-900">{t('notifications.title', 'Notifications')}</p>
              {unreadCount > 0 && (
                <button type="button" onClick={markAll} className="text-body-3 text-primary hover:underline">
                  {t('notifications.markAllRead', 'Mark all as read')}
                </button>
              )}
            </div>

            <div className="max-h-[360px] overflow-y-auto">
              {notifications.length === 0 ? (
                <p className="px-4 py-6 text-center text-body-3 text-neutral-500">{t('notifications.empty', 'No notifications yet')}</p>
              ) : (
                notifications.map((n) => {
                  const { icon, bg } = kindStyle(n.kind)
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => openNotification(n)}
                      className={cn(
                        'flex w-full items-start gap-3 px-4 py-3 text-start transition-colors hover:bg-[#f3f6fd]',
                        !n.readAt && 'bg-[#f8faff]',
                      )}
                    >
                      <span className={cn('mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[8px]', bg)}>
                        <AppIcon icon={icon} size={20} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-body-3-medium leading-[1.5] text-neutral-900">
                          {t([`notifications.items.${n.kind}`, `memberAccess.tasks.${n.kind}`], { reference: n.reference })}
                        </span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-neutral-500">
                          <span>{relative(n.occurredAt)}</span>
                          {n.pending && (
                            <span className="rounded-[4px] bg-[#fff7e6] px-1.5 py-0.5 text-[11px] font-medium text-[#92400e]">
                              {t('notifications.pending', 'Pending')}
                            </span>
                          )}
                        </span>
                      </span>
                      {!n.readAt && <span className="mt-2 size-2 shrink-0 rounded-full bg-[#1236a3]" aria-hidden />}
                    </button>
                  )
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
