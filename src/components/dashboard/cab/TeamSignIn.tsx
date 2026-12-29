import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { AppIcon, ErrorCircleIcon, MailIcon } from '@/components/icons'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { StatusBadge, type StatusBadgeTone } from '@/components/ui/StatusBadge'
import type { CompetencePerson } from '@/lib/api/cabCompetenceApi'
import { inviteCabEmployee, removeCabEmployeeSignIn, signInRoles, type SignInState } from '@/lib/api/cabEmployeesApi'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { useMay } from '@/lib/subscription/store'
import { toast } from '@/lib/toast'

const TONES: Record<SignInState, StatusBadgeTone> = { NONE: 'neutral', INVITED: 'warning', ACTIVE: 'success' }

const hasSignInRole = (person: CompetencePerson) => signInRoles(person).length > 0

/** The sign-in of the people in the register: their badge, the entries of their menu, and the question before a sign-in is removed. */
export function useTeamSignIn(onChange: (id: string, signIn: SignInState) => void) {
  const { t } = useTranslation()
  const mayManage = useMay()('grantRoles')
  const [removing, setRemoving] = useState<CompetencePerson | null>(null)

  const run = async (person: CompetencePerson, action: typeof inviteCabEmployee, done: string) => {
    try {
      onChange(person.id, (await action(person.id)).signIn)
      toast.success(t(done, { name: person.name, email: person.email }))
    } catch (error) {
      toast.error(getUserErrorMessage(error, t))
    }
  }

  /** Whether this person signs in. A job title without a role of its own never does. */
  const badge = (person: CompetencePerson) => {
    const state = person.signIn ?? 'NONE'
    if (state === 'NONE' && !hasSignInRole(person)) return <span className="text-[13px] text-neutral-400">{t('memberAccess.signIn.noRole')}</span>
    return <StatusBadge tone={TONES[state]}>{t(`memberAccess.signIn.${state}`)}</StatusBadge>
  }

  const itemClass = 'flex cursor-pointer select-none items-center gap-2 rounded-[6px] px-3 py-2.5 text-start text-[13px] font-medium outline-none'
  const menuItems = (person: CompetencePerson) => {
    if (!mayManage) return null
    const state = person.signIn ?? 'NONE'
    return (
      <>
        {state !== 'ACTIVE' && hasSignInRole(person) && person.statusDot !== 'Inactive' && (
          <DropdownMenu.Item onSelect={() => void run(person, inviteCabEmployee, 'memberAccess.signIn.sent')} className={`${itemClass} text-neutral-800 data-[highlighted]:bg-neutral-50`}>
            <AppIcon icon={MailIcon} size={16} />
            {t(state === 'INVITED' ? 'memberAccess.signIn.sendAgain' : 'memberAccess.signIn.send')}
          </DropdownMenu.Item>
        )}
        {state !== 'NONE' && (
          <DropdownMenu.Item onSelect={() => setRemoving(person)} className={`${itemClass} text-error-600 data-[highlighted]:bg-error-50`}>
            <AppIcon icon={ErrorCircleIcon} size={16} />
            {t('memberAccess.signIn.remove')}
          </DropdownMenu.Item>
        )}
      </>
    )
  }

  const dialog = (
    <ConfirmDialog
      open={Boolean(removing)}
      destructive
      title={t('memberAccess.signIn.removeTitle', { name: removing?.name })}
      description={t('memberAccess.signIn.removeBody')}
      confirmLabel={t('memberAccess.signIn.remove')}
      onConfirm={async () => {
        if (removing) await run(removing, removeCabEmployeeSignIn, 'memberAccess.signIn.removed')
        setRemoving(null)
      }}
      onClose={() => setRemoving(null)}
    />
  )
  return { badge, menuItems, dialog }
}
