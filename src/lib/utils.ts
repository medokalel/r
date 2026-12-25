import { type ClassValue, clsx } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

/**
 * The app's own text sizes (caption, body-sm, body, body-lg) are not part of
 * tailwind-merge's defaults, so it read `text-body-sm` as a text *colour* and
 * dropped it whenever a real colour class followed. Registering them keeps
 * `cn('text-body-sm text-neutral-700')` intact.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{ text: ['caption', 'body-sm', 'body', 'body-lg'] }],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
