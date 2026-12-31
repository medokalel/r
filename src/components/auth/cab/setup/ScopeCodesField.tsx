import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { FormLabel, Textarea } from '@/components/ui'
import { IafCodeSelect } from '@/components/ui/IafCodeSelect'
import { MultiSelect } from '@/components/ui/MultiSelect'
import { SetupHelp } from '@/components/auth/cab/setup/SetupHelp'
import { SCOPE_CODE_SOURCE, scopeCodeList, scopeCodeSystem } from '@/lib/scopeCodeLists'

const LABELS = {
  IAF: 'cab.setup.scope.codes',
  FOOD: 'cab.setup.scope.foodCodes',
  ENMS: 'cab.setup.scope.enmsCodes',
  MD9: 'cab.setup.scope.md9Codes',
  NONE: 'cab.setup.scope.description',
}

/** What a scheme is accredited for: its own code list, or a short text for a standard that has none. */
export function ScopeCodesField({ id, schemeName, codes, onChange }: {
  id: string
  schemeName: string
  codes: string[]
  onChange: (codes: string[]) => void
}) {
  const { t, i18n } = useTranslation()
  const system = scopeCodeSystem(schemeName)
  const list = useMemo(
    () => (system === 'IAF' || system === 'NONE' ? null : scopeCodeList(system, i18n.language)),
    [system, i18n.language]
  )
  const textId = `cab-setup-scope-description-${id}`

  return (
    <div className="space-y-2">
      <FormLabel htmlFor={system === 'NONE' ? textId : undefined} labelExtra={<SetupHelp field="scope.codes" />}>
        {t(LABELS[system])}
        {list && (
          <span className="ms-2 text-[12px] font-normal text-neutral-500"><bdi>{SCOPE_CODE_SOURCE[system]}</bdi></span>
        )}
      </FormLabel>
      {system === 'NONE' ? (
        <>
          <p className="text-[12px] text-[var(--cab-muted)]">{t('cab.setup.scope.noCodeList')}</p>
          {/* saved as the one entry of the scheme's codes; IAF codes are from before each scheme had its own list */}
          <Textarea
            id={textId}
            value={codes.filter((code) => !/^IAF_\d+$/.test(code)).join(', ')}
            maxLength={500}
            onChange={(event) => onChange(event.target.value.trim() ? [event.target.value] : [])}
          />
        </>
      ) : list ? (
        <MultiSelect
          tags={codes}
          options={list.options}
          groups={list.groups}
          onChange={onChange}
          layout="stacked"
          selectAll
          placeholder={t('cab.setup.scope.codesPlaceholder')}
          searchPlaceholder={t('cab.setup.scope.searchCodes')}
        />
      ) : (
        <IafCodeSelect tags={codes} onChange={onChange} layout="stacked" placeholder={t('cab.setup.scope.codesPlaceholder')} />
      )}
    </div>
  )
}
