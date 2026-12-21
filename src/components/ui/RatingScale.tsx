import { WesternDigits } from '@/components/WesternDigits'
import { cn } from '@/lib/utils'

interface RatingScaleProps {
  value: number | null
  onChange: (value: number) => void
  className?: string
}

export function RatingScale({ value, onChange, className }: RatingScaleProps) {
  return (
    <div className={cn('grid grid-cols-5 gap-2 sm:flex', className)}>
      {Array.from({ length: 10 }, (_, index) => {
        const rating = index + 1
        const selected = value === rating
        return (
          <button
            key={rating}
            type="button"
            onClick={() => onChange(rating)}
            className={cn(
              'flex h-11 min-w-0 items-center justify-center rounded-[var(--radius-sm)] border text-center text-body-2 font-medium transition-colors sm:h-12 sm:flex-1',
              selected
                ? 'border-primary bg-primary text-white sm:bg-primary-subtle sm:text-primary'
                : 'border-neutral-200 bg-white text-neutral-600 hover:border-primary hover:bg-primary-subtle hover:text-primary'
            )}
          >
            <WesternDigits>{rating}</WesternDigits>
          </button>
        )
      })}
    </div>
  )
}
