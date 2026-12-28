import { getAuthSession } from '@/lib/authStorage'
import { getStoredPersonnel } from '@/lib/api/cabCompetenceApi'
import { currentCabAccess } from '@/lib/subscription/store'

type SessionUserLike = {
  id?: string
  email?: string
  fullName?: string
  name?: string
}

const norm = (value?: string | null): string => String(value ?? '').trim().toLowerCase()

/**
 * #38: Verifies whether a target CAB employee (technical reviewer or decision maker)
 * is the currently signed-in user, preventing a CAB Admin from approving technical
 * reviews or recording certification decisions in another employee's name.
 *
 * When no browser auth session is present (e.g. headless unit tests), returns true.
 */
export function isSignedInEmployee(target: {
  personId?: string | null
  personName?: string | null
  personEmail?: string | null
}): boolean {
  const session = getAuthSession()
  const user = session?.user as SessionUserLike | undefined
  if (!user) return true

  const userId = norm(user.id)
  const userEmail = norm(user.email)
  const userName = norm(user.fullName || user.name)

  const targetId = norm(target.personId)
  const targetName = norm(target.personName)
  let targetEmail = norm(target.personEmail)

  if (!targetId && !targetName && !targetEmail) return false
  // a team member who signs in is known by their place in the team, not by the account
  const member = currentCabAccess?.()?.member
  if (member) return targetId ? targetId === norm(member.id) : targetName === norm(member.name)
  if (userId && targetId && userId === targetId) return true

  if (!targetEmail) {
    try {
      const personnel = getStoredPersonnel()
      const matched = personnel.find(
        (p) => (targetId && norm(p.id) === targetId) || (targetName && norm(p.name) === targetName),
      )
      if (matched?.email) targetEmail = norm(matched.email)
    } catch {
      // Ignore storage access errors in non-browser environments
    }
  }

  if (userEmail && targetEmail) {
    return userEmail === targetEmail
  }

  if (userName && targetName) {
    return userName === targetName
  }

  return false
}

export function findSignedInOption<T extends { id: string; name: string }>(options: T[]): T | undefined {
  const session = getAuthSession()
  if (!session?.user) return undefined
  return options.find((opt) => isSignedInEmployee({ personId: opt.id, personName: opt.name }))
}
