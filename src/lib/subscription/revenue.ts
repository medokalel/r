import type { SubscriptionInvoice } from '@/lib/api/subscriptionApi'

const cents = (rows: SubscriptionInvoice[], key: 'revenue' | 'tax' | 'total') => Math.round(rows.reduce((sum, row) => sum + row[key], 0) * 100) / 100

/** Rows of one currency added up: `total` is the money received, `revenue` the same before tax. */
export const totalsOf = (rows: SubscriptionInvoice[]) => ({ revenue: cents(rows, 'revenue'), tax: cents(rows, 'tax'), total: cents(rows, 'total'), count: rows.length })

/** The twelve months up to `last` (YYYY-MM), the empty ones too. */
export const byMonth = (rows: SubscriptionInvoice[], last: string) => {
  const [year, month] = last.split('-').map(Number)
  return Array.from({ length: 12 }, (_, i) => {
    const key = new Date(Date.UTC(year, month - 12 + i, 1)).toISOString().slice(0, 7)
    return { month: key, ...totalsOf(rows.filter((row) => row.date.startsWith(key))) }
  })
}

/** Revenue per `keyOf`, the highest first; what does not fit in `size` is one last group without a row. */
export const ranking = (rows: SubscriptionInvoice[], keyOf: (row: SubscriptionInvoice) => string, size = 5) => {
  const found = new Map<string, SubscriptionInvoice[]>()
  for (const row of rows) found.set(keyOf(row), [...(found.get(keyOf(row)) ?? []), row])
  const groups = [...found].map(([key, all]) => ({ key, row: all[0] as SubscriptionInvoice | null, ...totalsOf(all) })).sort((a, b) => b.revenue - a.revenue)
  if (groups.length <= size) return groups
  const rest = new Set(groups.slice(size - 1).map((g) => g.key))
  return [...groups.slice(0, size - 1), { key: 'OTHER', row: null, ...totalsOf(rows.filter((row) => rest.has(keyOf(row)))) }]
}
