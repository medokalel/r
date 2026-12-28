import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AuthFeedbackScreen } from '@/components/auth/AuthFeedbackScreen'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { AppIcon, EyeIcon, EyeSlashIcon, LockIcon } from '@/components/icons'
import { Button } from '@/components/ui/Button'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { TextField } from '@/components/ui/TextField'
import { ApiError } from '@/lib/api/client'
import { acceptMemberInvite, readMemberInvite, type MemberInvite } from '@/lib/api/memberApi'
import { AUTH_FIELD_LABELS } from '@/lib/authErrors'
import { clearAuthSession } from '@/lib/authStorage'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { ROUTES } from '@/lib/routes'
import { roleNames } from '@/lib/subscription/access'
import { toast } from '@/lib/toast'

const MIN_PASSWORD = 8

/** A team member opens the invitation email and chooses a password. The link's key stays after the #, so no server log keeps it. */
export function AcceptInvitePage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [token] = useState(() => window.location.hash.slice(1))
  const [invite, setInvite] = useState<MemberInvite | null>(null)
  const [step, setStep] = useState<'loading' | 'form' | 'done' | 'invalid' | 'failed'>(token ? 'loading' : 'invalid')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (step !== 'loading') return
    let active = true
    readMemberInvite(token).then(
      (found) => {
        if (!active) return
        setInvite(found)
        setStep('form')
      },
      (error) => active && setStep(error instanceof ApiError && error.status === 404 ? 'invalid' : 'failed'),
    )
    return () => {
      active = false
    }
  }, [step, token])

  const tooShort = password.length > 0 && password.length < MIN_PASSWORD
  const mismatch = confirm.length > 0 && confirm !== password
  const canSave = password.length >= MIN_PASSWORD && confirm === password && !saving

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!canSave) return
    setSaving(true)
    try {
      await acceptMemberInvite(token, password, confirm)
      clearAuthSession() // someone else may still be signed in on this computer
      setStep('done')
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) setStep('invalid')
      else toast.error(getUserErrorMessage(error, t, { fieldLabels: AUTH_FIELD_LABELS }))
    } finally {
      setSaving(false)
    }
  }

  const toLogin = { label: t('memberAccess.invite.toLogin'), onClick: () => navigate(ROUTES.login) }
  const eye = (
    <button type="button" onClick={() => setShow(!show)} aria-label={t(show ? 'memberAccess.invite.hidePassword' : 'memberAccess.invite.showPassword')} className="text-neutral-400 hover:text-neutral-600">
      <AppIcon icon={show ? EyeIcon : EyeSlashIcon} size={20} />
    </button>
  )

  return (
    <AuthLayout>
      <LanguageToggle variant="icon" className="mb-8" />
      {step === 'loading' && <p role="status" className="text-body-1 text-neutral-500">{t('common.loading')}</p>}
      {step === 'done' && (
        <AuthFeedbackScreen variant="success" imageSrc="/password-reset-success.svg" title={t('memberAccess.invite.doneTitle')} description={t('memberAccess.invite.doneBody', { email: invite?.email })} primaryAction={toLogin} />
      )}
      {step === 'invalid' && (
        <AuthFeedbackScreen variant="error" imageSrc="/password-reset-failure.svg" title={t('memberAccess.invite.invalidTitle')} description={t('memberAccess.invite.invalidBody')} primaryAction={toLogin} />
      )}
      {step === 'failed' && (
        <AuthFeedbackScreen variant="error" imageSrc="/password-reset-failure.svg" title={t('errors.title')} description={t('errors.generic')} primaryAction={{ label: t('errors.retry'), onClick: () => setStep('loading') }} />
      )}
      {step === 'form' && invite && (
        <>
          <h1 className="mb-2 text-h1 text-neutral-900">{t('memberAccess.invite.title', { name: invite.fullName ?? '' })}</h1>
          <p className="mb-6 text-body-1 text-neutral-500">{t('memberAccess.invite.body', { cab: invite.cabName })}</p>
          <dl className="mb-6 grid gap-3 rounded-[12px] border border-[#dbe6ff] bg-[#f8faff] p-4 text-[14px] sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-neutral-500">{t('memberAccess.invite.role')}</dt>
              <dd className="font-semibold text-neutral-900">{roleNames(t, invite.roles)}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-neutral-500">{t('memberAccess.invite.signInWith')}</dt>
              <dd className="font-semibold text-neutral-900 [overflow-wrap:anywhere]"><bdi dir="ltr">{invite.email}</bdi></dd>
            </div>
          </dl>
          <form onSubmit={submit} className="space-y-6">
            {/* lets the browser save the password with the right name */}
            <input type="text" autoComplete="username" value={invite.email} readOnly hidden />
            <TextField id="invite-password" label={t('auth.password')} icon={LockIcon} type={show ? 'text' : 'password'} autoComplete="new-password" maxLength={72} placeholder={t('auth.password')} value={password} onChange={(e) => setPassword(e.target.value)} error={tooShort ? t('memberAccess.invite.tooShort', { count: MIN_PASSWORD }) : undefined} trailing={eye} />
            <TextField id="invite-confirm" label={t('register.confirmPassword')} icon={LockIcon} type={show ? 'text' : 'password'} autoComplete="new-password" maxLength={72} placeholder={t('register.confirmPasswordPlaceholder')} value={confirm} onChange={(e) => setConfirm(e.target.value)} error={mismatch ? t('register.passwordMismatch') : undefined} trailing={eye} />
            <Button type="submit" variant="primary" disabled={!canSave} className="h-12 w-full rounded-[var(--radius-sm)] text-[16px] font-medium text-white">
              {t(saving ? 'common.saving' : 'memberAccess.invite.save')}
            </Button>
          </form>
        </>
      )}
    </AuthLayout>
  )
}
