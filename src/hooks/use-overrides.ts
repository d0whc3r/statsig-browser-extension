import type { ExperimentOverridesResponse } from '@/src/types/statsig'

import { fetchData } from '@/src/lib/api'

import { useEntityQuery } from './use-entity-query'
import { transformOverridesResponse } from './use-overrides.utils'

export const useOverrides = (experimentId?: string) =>
  useEntityQuery('overrides', experimentId, async (id) =>
    transformOverridesResponse(await fetchData<ExperimentOverridesResponse>(`/experiments/${id}/overrides`)),
  )
