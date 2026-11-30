import type { ExperimentOverridesResponse, LayerOverridesResponse, UserIDOverride } from '@/src/types/statsig'

import { fetchData } from '@/src/lib/api'

import { useEntityQuery } from './use-entity-query'
import { useExperiment } from './use-experiment'
import { transformOverridesResponse } from './use-overrides.utils'

/** The ID overrides of one experiment in a layer, in the shape of experiment ID overrides. */
const fetchLayerIdOverrides = async (layerId: string, experimentId: string): Promise<UserIDOverride[]> => {
  const layer = await fetchData<Partial<LayerOverridesResponse>>(`/layers/${encodeURIComponent(layerId)}/overrides`)
  return (layer.idOverrides ?? [])
    .filter((entry) => entry.experimentName === experimentId)
    .map((entry) => ({
      environment: entry.environment ?? null,
      groupID: entry.groupName,
      ids: entry.ids,
      unitType: entry.idType ?? null,
    }))
}

/**
 * The overrides of an experiment. The query waits for the experiment, because the ID overrides of an experiment in a
 * layer are on the layer. Gate and segment overrides always come from the experiment.
 */
export const useOverrides = (experimentId?: string) => {
  const { data: experiment } = useExperiment(experimentId)
  const layerId = experiment?.layerID

  return useEntityQuery('overrides', experiment ? experimentId : undefined, async (id) => {
    const [response, layerIdOverrides] = await Promise.all([
      fetchData<ExperimentOverridesResponse>(`/experiments/${encodeURIComponent(id)}/overrides`),
      layerId ? fetchLayerIdOverrides(layerId, id) : undefined,
    ])
    return transformOverridesResponse(layerIdOverrides ? { ...response, userIDOverrides: layerIdOverrides } : response)
  })
}
