import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { AccountRegisterFlow } from '@/components/auth/AccountRegisterFlow'
import { AuditeeRegisterFlow } from '@/components/auth/auditee/AuditeeRegisterFlow'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { getInviteInfo } from '@/lib/api/authApi'
import { clearInviteToken, rememberInviteToken } from '@/lib/inviteToken'

export function RegisterPage() {
  const { t } = useTranslation()
  const [submitted, setSubmitted] = useState(false)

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

  const registrationFlow =
    invite === 'checking' ? (
      <p className="text-body-2 text-neutral-500">{t('register.invite.checking')}</p>
    ) : invite === 'invalid' ? (
      <div className="w-full space-y-3 text-center" role="alert">
        <p className="text-[64px] font-bold leading-none text-primary">404</p>
        <h1 className="text-h1 text-neutral-900">{t('register.invite.notFoundTitle')}</h1>
        <p className="text-body-2 text-neutral-500">{t('register.invite.notFoundBody')}</p>
      </div>
    ) : inviteToken ? (
      // Audit clients register only with their CAB's invite link; everyone else here is an organization.
      <AuditeeRegisterFlow onSubmittedChange={setSubmitted} />
    ) : (
      <AccountRegisterFlow onSubmittedChange={setSubmitted} />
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
