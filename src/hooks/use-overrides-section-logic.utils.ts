import type { AnyOverride, ExperimentOverride, StatsigUser, UserIDOverride } from '@/src/types/statsig'

import { getDetectedUserId } from '@/src/lib/user-utils'

export interface OverridesData {
  userIDOverrides: UserIDOverride[]
  overrides: ExperimentOverride[]
}

const environmentOf = (override: UserIDOverride) => override.environment ?? null
const unitTypeOf = (override: UserIDOverride) => override.unitType ?? 'userID'

const isSameScope = (left: UserIDOverride, right: UserIDOverride) =>
  environmentOf(left) === environmentOf(right) && unitTypeOf(left) === unitTypeOf(right)

/** Removes the first ID of `scope` from every override with the same environment and unit type. */
const removeIdFromScope = (existing: UserIDOverride[], scope: UserIDOverride): UserIDOverride[] => {
  const [userId] = scope.ids
  return existing
    .map((item) => (isSameScope(item, scope) ? { ...item, ids: item.ids.filter((id) => id !== userId) } : item))
    .filter((item) => item.ids.length > 0)
}

/**
 * Pure logic for deleting an override.
 *
 * @internal Used by unit tests. Production delete talks to the API directly.
 */
export const getDeletedOverrides = (
  existingUserIDOverrides: UserIDOverride[],
  existingOverrides: ExperimentOverride[],
  overrideToDelete: AnyOverride,
): OverridesData => {
  if ('ids' in overrideToDelete) {
    return {
      overrides: [...existingOverrides],
      userIDOverrides: removeIdFromScope(existingUserIDOverrides, overrideToDelete),
    }
  }

  return {
    overrides: existingOverrides.filter(
      (item) =>
        item.groupID !== overrideToDelete.groupID ||
        item.name !== overrideToDelete.name ||
        item.type !== overrideToDelete.type,
    ),
    userIDOverrides: [...existingUserIDOverrides],
  }
}

/** The ID of the current user for a unit type. For `stableID`, the Stable ID of the page or the typed one wins. */
export const resolveDetectedId = (detectedUser: StatsigUser | undefined, unitType: string, stableId?: string) =>
  unitType === 'stableID' && stableId ? stableId : getDetectedUserId(detectedUser, unitType)

/** Flags each override that holds the ID of the detected user for the unit type of that override. */
export const flagCurrentUserOverrides = (
  userIDOverrides: UserIDOverride[] = [],
  detectedUser?: StatsigUser,
  stableId?: string,
) =>
  userIDOverrides.map((override) => {
    const detectedId = resolveDetectedId(detectedUser, unitTypeOf(override), stableId)
    return { ...override, isCurrentUser: detectedId ? override.ids.includes(detectedId) : false }
  })

/** Lists the groups the detected user is overridden into, for the unit type of the experiment. */
export const getDetectedUserOverrides = (
  userIDOverrides: UserIDOverride[] | undefined,
  detectedUserId: string | null,
  idType?: string | null,
) => {
  if (!detectedUserId) {
    return []
  }

  const wantedIdType = idType ?? 'userID'
  return (userIDOverrides ?? [])
    .filter((override) => override.ids.includes(detectedUserId) && unitTypeOf(override) === wantedIdType)
    .map((override) => ({ environment: environmentOf(override), groupID: override.groupID }))
}
