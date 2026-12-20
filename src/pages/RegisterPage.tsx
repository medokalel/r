import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { AccountRegisterFlow } from '@/components/auth/AccountRegisterFlow'
import { AuditeeRegisterFlow } from '@/components/auth/auditee/AuditeeRegisterFlow'
import { EntityTypeIcon } from '@/components/auth/EntityTypeIcon'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { getInviteInfo } from '@/lib/api/authApi'
import { clearInviteToken, rememberInviteToken } from '@/lib/inviteToken'

type RegistrationType = 'ORGANIZATION' | 'AUDIT_CLIENT'

export function RegisterPage() {
  const { t } = useTranslation()
  const [submitted, setSubmitted] = useState(false)
  const [registrationType, setRegistrationType] = useState<RegistrationType | null>(null)

  // A CAB invite link (/register?invite=<token>): check it first. Valid -> remember it so the final register call
  // links the client to that CAB. Invalid or expired -> a "page not found" screen asking for a new link.
  const inviteToken = useSearchParams()[0].get('invite')
  const [invite, setInvite] = useState<'checking' | 'valid' | 'invalid' | null>(inviteToken ? 'checking' : null)
  const [cabName, setCabName] = useState('')
  useEffect(() => {
    if (!inviteToken) return
    let alive = true
    getInviteInfo(inviteToken)
      .then((info) => {
        if (!alive) return
        rememberInviteToken(inviteToken)
        setCabName(info.cabName)
        setInvite('valid')
      })
      .catch(() => {
        if (!alive) return
        clearInviteToken()
        setInvite('invalid')
      })
    return () => {
      alive = false
    }
  }, [inviteToken])

  const backToRegistrationType = () => {
    setSubmitted(false)
    setRegistrationType(null)
  }

  // An invite link is only ever for audit clients: skip the "audit client or organization" choice.
  const type: RegistrationType | null = inviteToken ? 'AUDIT_CLIENT' : registrationType

  const registrationFlow =
    invite === 'checking' ? (
      <p className="text-body-2 text-neutral-500">{t('register.invite.checking')}</p>
    ) : invite === 'invalid' ? (
      <div className="w-full space-y-3 text-center" role="alert">
        <p className="text-[64px] font-bold leading-none text-primary">404</p>
        <h1 className="text-h1 text-neutral-900">{t('register.invite.notFoundTitle')}</h1>
        <p className="text-body-2 text-neutral-500">{t('register.invite.notFoundBody')}</p>
      </div>
    ) : type === 'ORGANIZATION' ? (
      <AccountRegisterFlow
        onBackToRegistrationType={backToRegistrationType}
        onSubmittedChange={setSubmitted}
      />
    ) : type === 'AUDIT_CLIENT' ? (
      <AuditeeRegisterFlow
        onBackToEntityType={backToRegistrationType}
        onSubmittedChange={setSubmitted}
      />
    ) : (
      <div className="w-full">
        <div className="mb-8 space-y-2">
          <h1 className="text-h1 text-neutral-900">{t('register.title')}</h1>
          <p className="text-body-2 text-neutral-500">{t('register.chooseRegistrationType')}</p>
        </div>
        <div className="flex w-full flex-col gap-4">
          {([
            { type: 'AUDIT_CLIENT', label: t('register.auditClients') },
            { type: 'ORGANIZATION', label: t('register.organizations') },
          ] as const).map(({ type, label }) => (
            <button
              key={type}
              type="button"
              onClick={() => setRegistrationType(type)}
              className="flex w-full items-center gap-4 rounded-[var(--radius-sm)] border border-neutral-200 bg-white px-4 py-4 text-start transition-colors hover:border-neutral-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-primary-subtle">
                <EntityTypeIcon className="text-primary" />
              </div>
              <span className="text-body-1 text-neutral-900">{label}</span>
            </button>
          ))}
        </div>
      </div>
    )

  return (
    <AuthLayout reverse contentClassName="!max-w-[780px]">
      <LanguageToggle variant="icon" className="mb-10" />
      {invite === 'valid' && !submitted && (
        <p className="mb-6 rounded-[var(--radius-sm)] bg-primary-subtle px-4 py-3 text-body-2 text-neutral-900">
          {t('register.invite.registeringUnder', { cab: cabName })}
        </p>
      )}
      {registrationFlow}
      {!submitted && invite !== 'checking' && (
        <p className="text-center text-body-2-medium text-neutral-500 mt-8">
          {t('auth.hasAccount')}{' '}
          <Link to="/login" className="text-body-2-semibold text-primary underline underline-offset-2">
            {t('auth.signIn')}
          </Link>
        </p>
      )}
    </AuthLayout>
  )
}
