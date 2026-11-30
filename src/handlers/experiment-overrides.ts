import type { ApiResponse } from '@/src/lib/api'
import type { ExperimentOverridesResponse } from '@/src/types/statsig'

import { withApiError } from '@/src/lib/api'
import { api, poster } from '@/src/lib/fetcher'

interface UpdateExperimentOverridesArgs {
  experimentId: string
  overrides: ExperimentOverridesResponse
}

interface DeleteExperimentOverridesArgs {
  experimentId: string
  overrides: Partial<ExperimentOverridesResponse>
}

/** One ID in one group of one experiment, for one unit type and one environment (`null` is every environment). */
export interface IdOverrideTarget {
  experimentId: string
  groupName: string
  id: string
  unitType: string
  environment: string | null
}

/**
 * Builds `?key=value&...` in the given order, with every value encoded. A `null` value is left out: no environment
 * means every environment.
 */
export const toQuery = (params: [string, string | null][]): string =>
  `?${params
    .filter((entry): entry is [string, string] => entry[1] !== null)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&')}`

/** Replaces the full override set. Only gate and segment overrides use it. */
export const updateExperimentOverrides = async ({
  experimentId,
  overrides,
}: UpdateExperimentOverridesArgs): Promise<ExperimentOverridesResponse> => {
  const result = await withApiError(() =>
    poster<ApiResponse<ExperimentOverridesResponse>>(
      `/experiments/${encodeURIComponent(experimentId)}/overrides`,
      overrides,
    ),
  )
  return result.data
}

/** Removes the overrides in the body. Only gate and segment overrides use it. */
export const deleteExperimentOverrides = async ({
  experimentId,
  overrides,
}: DeleteExperimentOverridesArgs): Promise<ExperimentOverridesResponse> => {
  const result = await withApiError(() =>
    api
      .url(`/experiments/${encodeURIComponent(experimentId)}/overrides`)
      .json(overrides)
      .delete()
      .json<ApiResponse<ExperimentOverridesResponse>>(),
  )
  return result.data
}

/** Adds one ID to one group with a PATCH. The response is the full override set. */
export const addIdToExperimentGroup = async (target: IdOverrideTarget): Promise<ExperimentOverridesResponse> => {
  const { environment, experimentId, groupName, id, unitType } = target
  const result = await withApiError(() =>
    api
      .url(`/experiments/${encodeURIComponent(experimentId)}/overrides`)
      .patch({ overrides: [], userIDOverrides: [{ environment, groupID: groupName, ids: [id], unitType }] })
      .json<ApiResponse<ExperimentOverridesResponse>>(),
  )
  return result.data
}

/** Removes one ID from one group with the single-ID DELETE. The response is the full override set. */
export const removeIdFromExperimentGroup = async (target: IdOverrideTarget): Promise<ExperimentOverridesResponse> => {
  const { environment, experimentId, groupName, id, unitType } = target
  const query = toQuery([
    ['groupID', groupName],
    ['unitType', unitType],
    ['environment', environment],
  ])
  const path = `/experiments/${encodeURIComponent(experimentId)}/overrides/userID/${encodeURIComponent(id)}${query}`
  const result = await withApiError(() => api.url(path).delete().json<ApiResponse<ExperimentOverridesResponse>>())
  return result.data
}

/** The groups that hold the ID for the unit type and environment of the target, once each. */
export const experimentGroupsHoldingId = (
  response: Partial<ExperimentOverridesResponse> | undefined,
  { environment, id, unitType }: IdOverrideTarget,
): string[] => {
  const entries = Array.isArray(response?.userIDOverrides) ? response.userIDOverrides : []
  return [
    ...new Set(
      entries
        .filter(
          (entry) =>
            (entry.environment ?? null) === environment &&
            (entry.unitType ?? 'userID') === unitType &&
            Array.isArray(entry.ids) &&
            entry.ids.includes(id),
        )
        .map((entry) => entry.groupID),
    ),
  ]
}
