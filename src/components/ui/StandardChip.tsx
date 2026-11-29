import { cn } from '@/lib/utils'

/** A standard or IAF code in the blue box used for them on every page. */
export function StandardChip({ name, className }: { name: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-[8px] border border-[#c7d7fa] bg-white px-2.5 py-0.5 text-[12px] font-medium text-[#1236a3]',
        className,
      )}
    >
      <bdi>{name}</bdi>
    </span>
  )
}
