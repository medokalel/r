const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)
const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)

/** What a colleague saved (`theirs`), with what this page changed since it last read the server (`base` → `mine`). */
export function keepMine<T>(base: T, mine: T, theirs: T): T {
  if (same(mine, base)) return theirs
  if (!isObject(mine) || !isObject(theirs)) return mine
  const was: Record<string, unknown> = isObject(base) ? base : {}
  return Object.fromEntries([...new Set([...Object.keys(theirs), ...Object.keys(mine)])].map((key) => [key, keepMine(was[key], mine[key], theirs[key])])) as T
}
