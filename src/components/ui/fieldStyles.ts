import { cn } from '@/lib/utils'

/**
 * Shared field styling tokens used across every form in the app (auth,
 * dashboard, company profile, entity data). Keep visual field definitions here
 * so components — not scattered call sites — are the single source of truth.
 */

export const fieldTextClassName = 'field-text text-[16px] leading-[1.6]'
export const fieldBodyTextClassName = 'text-body-compact leading-[1.6]'
export const fieldTitleClassName = 'field-card-title'
export const fieldLabelClassName = 'field-label text-[13px] font-semibold text-neutral-800'
export const questionLabelClassName = fieldLabelClassName
export const fieldCompactLabelClassName = 'text-[12px] font-medium leading-normal text-neutral-500'
export const fieldHeightClassName = 'h-11'

// Placeholder + inner text styling shared by the plain input and the
// icon/adornment variant (where the border lives on the wrapper, not the input).
export const fieldPlaceholderClassName =
  'placeholder:text-[15px] placeholder:font-normal placeholder:leading-[1.6] placeholder:text-neutral-400'
export const fieldInputTextClassName = cn(
  fieldTextClassName,
  'font-normal text-neutral-900',
  fieldPlaceholderClassName
)

export const fieldInputClassName = cn(
  fieldInputTextClassName,
  'w-full rounded-sm border border-[#d9dde6] bg-white px-3.5 transition-[border-color,box-shadow]',
  'focus:outline-none focus:border-primary focus:shadow-[0_0_0_3px_var(--color-primary-subtle)]',
  'disabled:cursor-not-allowed disabled:bg-[#f4f5f7] disabled:text-neutral-400'
)
export const fieldTextareaClassName = cn(fieldInputClassName, 'min-h-[134px] resize-none py-2.5')

// Native <select> styling (auth selects, country pickers). Native selects have
// no placeholder pseudo-element, so the empty state is expressed by text color.
export const nativeSelectBaseClassName = cn(
  fieldTextClassName,
  'w-full rounded-sm border border-[#d9dde6] bg-white',
  fieldHeightClassName,
  'px-3.5 appearance-none cursor-pointer font-sans font-normal',
  'focus:outline-none focus:border-primary focus:shadow-[0_0_0_3px_var(--color-primary-subtle)]',
  'transition-[border-color,box-shadow,color] disabled:cursor-not-allowed disabled:bg-[#f4f5f7] disabled:text-neutral-400'
)
export function nativeSelectClassName(hasValue: boolean) {
  return cn(nativeSelectBaseClassName, hasValue ? 'text-neutral-900' : 'text-neutral-400')
}

export const formSectionClassName =
  'space-y-5 rounded-md border border-hairline bg-[rgba(102,102,102,0.04)] p-5'
export const fieldActionButtonClassName =
  'min-w-[200px] rounded-sm'
export const fieldStandardTabClassName =
  'field-standard-tab rounded-sm px-4 py-2 transition-colors'
export const fieldStandardTabActiveClassName = 'bg-white text-primary shadow-sm'
export const fieldStandardTabInactiveClassName = 'text-neutral-600'
