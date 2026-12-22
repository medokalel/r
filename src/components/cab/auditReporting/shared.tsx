export const CARD = 'rounded-card border border-hairline bg-white'
export const INPUT =
  'h-11 w-full rounded-sm border border-[#d9dde6] bg-white px-3.5 text-[14px] font-normal text-neutral-900 placeholder:text-neutral-400 transition-[border-color,box-shadow] focus:border-primary focus:outline-none focus:shadow-[0_0_0_3px_var(--color-primary-subtle)] disabled:bg-[#f4f5f7] disabled:text-neutral-400'
export const PRIMARY_BTN =
  'inline-flex h-11 items-center justify-center gap-2 rounded-sm bg-primary px-4 text-[14px] font-semibold text-white transition-colors hover:bg-primary-hover disabled:bg-neutral-100 disabled:text-neutral-400'
export const GHOST_BTN =
  'inline-flex h-11 items-center justify-center gap-2 rounded-sm border border-[#c8d3f3] bg-white px-4 text-[14px] font-semibold text-primary transition-colors hover:bg-primary-subtle disabled:bg-neutral-100 disabled:text-neutral-400'

export function Toast({ message }: { message: string }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-5 z-[999] flex justify-center px-4" role="status" aria-live="polite">
      <div className="pointer-events-auto flex w-full max-w-[420px] items-center gap-3 rounded-card border border-hairline bg-white py-3 ps-3.5 pe-3 shadow-pop">
        <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-success-50 text-success-700">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="9" />
            <path d="M8 12.5l2.8 2.8L16 9.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span className="text-[14px] font-bold text-neutral-900">{message}</span>
      </div>
    </div>
  )
}
