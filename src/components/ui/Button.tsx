import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  [
    'inline-flex items-center justify-center gap-2 whitespace-nowrap',
    'rounded-sm text-[14px] font-semibold',
    'transition-[background-color,color,border-color,transform] duration-150',
    'cursor-pointer disabled:cursor-not-allowed',
    // Press feedback: a quick, subtle scale-down on click, skipped when disabled
    'active:scale-[0.98] disabled:active:scale-100',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
  ].join(' '),
  {
    variants: {
      variant: {
        primary: [
          'bg-primary !text-white',
          'hover:bg-primary-hover',
          'active:bg-primary-active',
          'disabled:bg-neutral-100 disabled:!text-neutral-400 disabled:opacity-100',
        ].join(' '),
        secondary: [
          'bg-white text-primary border border-[#c8d3f3]',
          'hover:bg-primary-subtle',
          'active:bg-[#dce4fa]',
          'disabled:bg-neutral-100 disabled:text-neutral-400 disabled:border-transparent',
        ].join(' '),
        tertiary: [
          'bg-transparent text-neutral-700',
          'hover:bg-[#f4f5f7] hover:text-neutral-900',
          'active:bg-neutral-100',
          'disabled:text-neutral-400 disabled:bg-transparent',
        ].join(' '),
        ghost: [
          'bg-transparent text-neutral-700',
          'hover:bg-[#f4f5f7] hover:text-neutral-900',
          'active:bg-neutral-100',
          'disabled:text-neutral-400 disabled:bg-transparent',
        ].join(' '),
        destructive: [
          'bg-error-600 !text-white',
          'hover:bg-[#a5301f]',
          'active:bg-error-700',
          'disabled:bg-neutral-100 disabled:!text-neutral-400 disabled:opacity-100',
        ].join(' '),
        link: 'bg-transparent text-primary underline-offset-4 hover:text-primary-hover hover:underline p-0 h-auto min-h-0',
        outline: [
          'bg-white text-primary border border-[#c8d3f3]',
          'hover:bg-primary-subtle',
          'active:bg-[#dce4fa]',
          'disabled:bg-neutral-100 disabled:text-neutral-400 disabled:border-transparent',
        ].join(' '),
      },
      size: {
        default: 'h-11 px-4 py-2',
        sm: 'h-9 px-3.5 text-[13px]',
        lg: 'h-12 px-6 py-2.5 text-[15px]',
        icon: 'size-11 p-0',
        'icon-sm': 'size-9 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  icon?: React.ReactNode
  iconPosition?: 'start' | 'end'
}

export function Button({
  className,
  variant,
  size,
  asChild = false,
  icon,
  iconPosition = 'start',
  children,
  ...props
}: ButtonProps) {
  const isIconOnly = size === 'icon' || size === 'icon-sm'

  if (asChild) {
    return (
      <Slot className={cn(buttonVariants({ variant, size, className }))} {...props}>
        {children}
      </Slot>
    )
  }

  return (
    <button className={cn(buttonVariants({ variant, size, className }))} {...props}>
      {icon && iconPosition === 'start' && (
        <span className="shrink-0 [&_svg]:rtl-flip">{icon}</span>
      )}
      {!isIconOnly && children}
      {isIconOnly && (icon ?? children)}
      {icon && iconPosition === 'end' && (
        <span className="shrink-0 [&_svg]:rtl-flip">{icon}</span>
      )}
    </button>
  )
}

export { buttonVariants }
