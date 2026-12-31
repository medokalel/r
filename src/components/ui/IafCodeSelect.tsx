import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { MultiSelect } from '@/components/ui/MultiSelect'
import { getIafCodeSearchOptions } from '@/lib/iafCodes'

interface IafCodeSelectProps {
  /** Selected IAF codes, e.g. ['IAF_03']. */
  tags: string[]
  onChange: (tags: string[]) => void
  placeholder?: string
  searchPlaceholder?: string
  /** 'wrapped' (default) for inline chips, 'stacked' for one code per row. */
  layout?: 'wrapped' | 'stacked'
  /** Shows the selected codes without allowing edits. */
  readOnly?: boolean
  className?: string
}

/**
 * The one IAF code picker used across the app. Every IAF field goes through
 * here so the list is always searchable (by code, Arabic name or English name),
 * regardless of which screen it sits on.
 */
export function IafCodeSelect({
  tags,
  onChange,
  placeholder,
  searchPlaceholder,
  layout,
  readOnly,
  className,
}: IafCodeSelectProps) {
  const { t, i18n } = useTranslation()
  const options = useMemo(() => getIafCodeSearchOptions(i18n.language), [i18n.language])

  return (
    <MultiSelect
      tags={tags}
      options={options}
      onChange={onChange}
      placeholder={placeholder}
      layout={layout}
      readOnly={readOnly}
      className={className}
      searchable
      selectAll
      searchPlaceholder={searchPlaceholder ?? t('common.searchIafCode')}
    />
  )
}
