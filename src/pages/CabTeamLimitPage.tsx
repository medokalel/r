/** The plan allows fewer team members than are active: the CAB chooses who stays. Nobody is deleted. */
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Card, PlainShell } from '@/components/subscription/SubscriptionParts'
import { Button } from '@/components/ui/Button'
import { Checkbox } from '@/components/ui/Checkbox'
import { ErrorState } from '@/components/ui/ErrorState'
import { getTeam, saveActiveTeam, type TeamMember } from '@/lib/api/subscriptionApi'
import { getUserErrorMessage } from '@/lib/errorMessages'
import { refreshCabAccess, setCabAccess, useCabAccess } from '@/lib/subscription/store'
import { toast } from '@/lib/toast'

export function CabTeamLimitPage() {
  const { t } = useTranslation()
  const { access } = useCabAccess()
  const [team, setTeam] = useState<TeamMember[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [chosen, setChosen] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const limit = access?.limits.teamMembers ?? 0

  const load = () =>
    getTeam().then(
      (members) => {
        setTeam(members)
        setFailed(false)
      },
      () => setFailed(true),
    )
  useEffect(() => {
    void load()
  }, [])

  const save = async () => {
    setBusy(true)
    try {
      setCabAccess(await saveActiveTeam(chosen))
      toast.success(t('subscription.teamSaved'))
    } catch (error) {
      toast.error(getUserErrorMessage(error, t))
      void refreshCabAccess()
    } finally {
      setBusy(false)
    }
  }

  return (
    <PlainShell>
      <div>
        <h1 className="text-h2 text-neutral-900">{t('subscription.teamTitle')}</h1>
        <p className="mt-2 text-body-2 text-neutral-500">{t('subscription.teamBody', { limit, used: access?.usage.teamMembers ?? 0 })}</p>
      </div>
      {failed ? (
        <ErrorState onRetry={() => void load()} />
      ) : !team ? (
        <Card>{t('common.loading')}</Card>
      ) : (
        <Card title={t('subscription.usage', { used: chosen.length, limit })}>
          <ul className="flex flex-col divide-y divide-neutral-100">
            {team.map((member) => {
              const checked = chosen.includes(member.id)
              const name = member.fullName || member.email
              return (
                <li key={member.id}>
                  <label className="flex cursor-pointer items-center gap-3 py-3">
                    <Checkbox
                      aria-label={name}
                      checked={checked}
                      disabled={!checked && chosen.length >= limit}
                      onChange={() => setChosen((ids) => (checked ? ids.filter((id) => id !== member.id) : [...ids, member.id]))}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-body-3-medium text-neutral-900">{name}</span>
                      <span className="block truncate text-[12px] text-neutral-500">
                        {[member.employeeCode, member.email, member.status === 'INACTIVE' ? t('subscription.inactive') : ''].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
          <Button className="mt-5" disabled={busy || chosen.length > limit || (limit > 0 && !chosen.length)} onClick={() => void save()}>
            {busy ? t('common.saving') : t('subscription.teamSave')}
          </Button>
        </Card>
      )}
    </PlainShell>
  )
}
