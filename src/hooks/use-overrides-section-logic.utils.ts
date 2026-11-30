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
 * Pure logic for updating User ID overrides.
 * This can be unit tested without React or mocks.
 */
export const getUpdatedUserIDOverrides = (
  existing: UserIDOverride[],
  newOverride: UserIDOverride,
): UserIDOverride[] => {
  const [userId] = newOverride.ids
  // The user can be in one group per environment and unit type, so it leaves its old group first.
  const filtered = removeIdFromScope(existing, newOverride)

  const existingEntry = filtered.find((item) => item.groupID === newOverride.groupID && isSameScope(item, newOverride))

  if (!existingEntry) {
    return [...filtered, newOverride]
  }

  // `removeIdFromScope` copied the entry and removed the user from it, so the push cannot duplicate.
  if (userId !== undefined) {
    existingEntry.ids.push(userId)
  }
  return filtered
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

/** Builds the full override list to send when the user adds `newOverride`. */
export const buildAddOverridesPayload = (current: OverridesData, newOverride: AnyOverride): OverridesData => {
  const overrides = [...(current.overrides ?? [])]
  const userIDOverrides = [...(current.userIDOverrides ?? [])]

  if ('ids' in newOverride) {
    return { overrides, userIDOverrides: getUpdatedUserIDOverrides(userIDOverrides, newOverride) }
  }

  // A gate or segment override replaces the one with the same name and type, whatever its group.
  return {
    overrides: [
      ...overrides.filter((override) => override.name !== newOverride.name || override.type !== newOverride.type),
      newOverride,
    ],
    userIDOverrides,
  }
}

/** Builds the delete request body for one override, without UI-only fields such as `isCurrentUser`. */
export const buildDeleteOverridesPayload = (toRemove: AnyOverride): OverridesData => {
  if ('ids' in toRemove) {
    return {
      overrides: [],
      userIDOverrides: [
        {
          environment: environmentOf(toRemove),
          groupID: toRemove.groupID,
          ids: toRemove.ids,
          unitType: unitTypeOf(toRemove),
        },
      ],
    }
  }

  return {
    overrides: [{ groupID: toRemove.groupID, name: toRemove.name, type: toRemove.type }],
    userIDOverrides: [],
  }
}

/** Flags each override that holds the ID of the detected user for the unit type of that override. */
export const flagCurrentUserOverrides = (userIDOverrides: UserIDOverride[] = [], detectedUser?: StatsigUser) =>
  userIDOverrides.map((override) => {
    const detectedId = getDetectedUserId(detectedUser, unitTypeOf(override))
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
