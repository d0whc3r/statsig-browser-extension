import type { ApiResponse } from '@/src/lib/api'
import type { LayerOverridesResponse } from '@/src/types/statsig'

import { withApiError } from '@/src/lib/api'
import { api } from '@/src/lib/fetcher'

import type { IdOverrideTarget } from './experiment-overrides'

import { toQuery } from './experiment-overrides'

/** An ID override of an experiment in a layer. The experiment id is the `experimentName` of the layer entry. */
export interface LayerIdOverrideTarget extends IdOverrideTarget {
  layerId: string
}

const overridesPath = (layerId: string) => `/layers/${encodeURIComponent(layerId)}/overrides`

/** Adds one ID to one group of the experiment with a PATCH. The response is the full override set of the layer. */
export const addIdToLayerGroup = async (target: LayerIdOverrideTarget): Promise<LayerOverridesResponse> => {
  const { environment, experimentId, groupName, id, layerId, unitType } = target
  const result = await withApiError(() =>
    api
      .url(overridesPath(layerId))
      .patch({
        conditionalOverrides: [],
        idOverrides: [{ environment, experimentName: experimentId, groupName, idType: unitType, ids: [id] }],
        op: 'add',
      })
      .json<ApiResponse<LayerOverridesResponse>>(),
  )
  return result.data
}

/** Removes one ID from one group of the experiment with the single-ID DELETE. The response is the full override set. */
export const removeIdFromLayerGroup = async (target: LayerIdOverrideTarget): Promise<LayerOverridesResponse> => {
  const { environment, experimentId, groupName, id, layerId, unitType } = target
  const query = toQuery([
    ['groupName', groupName],
    ['experimentName', experimentId],
    ['idType', unitType],
    ['environment', environment],
  ])
  const path = `${overridesPath(layerId)}/userID/${encodeURIComponent(id)}${query}`
  const result = await withApiError(() => api.url(path).delete().json<ApiResponse<LayerOverridesResponse>>())
  return result.data
}

/** The groups of the experiment that hold the ID for the unit type and environment of the target, once each. */
export const layerGroupsHoldingId = (
  response: Partial<LayerOverridesResponse> | undefined,
  { environment, experimentId, id, unitType }: IdOverrideTarget,
): string[] => {
  const entries = Array.isArray(response?.idOverrides) ? response.idOverrides : []
  return [
    ...new Set(
      entries
        .filter(
          (entry) =>
            entry.experimentName === experimentId &&
            (entry.environment ?? null) === environment &&
            (entry.idType ?? 'userID') === unitType &&
            Array.isArray(entry.ids) &&
            entry.ids.includes(id),
        )
        .map((entry) => entry.groupName),
    ),
  ]
}
