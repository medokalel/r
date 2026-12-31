import { apiRequest } from '@/lib/api/client'
import { getAuthToken } from '@/lib/authStorage'

export function authorizedRequest<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers)
  const token = getAuthToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  return apiRequest<T>(path, { ...init, headers })
}

const PART = 100 // the most the server gives at once

/** Every row of a long list, read a part at a time: the server never sends a whole register in one answer. */
export async function everyItem<T extends { id: string }>(path: string): Promise<T[]> {
  const rows = new Map<string, T>()
  for (let page = 1; ; page += 1) {
    const answer = await authorizedRequest<T[] | object>(`${path}${path.includes('?') ? '&' : '?'}limit=${PART}&page=${page}`)
    const items: T[] = Array.isArray(answer) ? answer : (Object.values(answer).find(Array.isArray) ?? []) // some send { items, total }, some the rows alone
    const before = rows.size
    for (const item of items) rows.set(item.id, item) // a row saved meanwhile moves the others: none is shown twice
    if (items.length < PART || rows.size === before) return [...rows.values()]
  }
}
