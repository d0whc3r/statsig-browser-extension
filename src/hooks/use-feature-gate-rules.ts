import { fetchData } from '@/src/lib/api'

import type { FeatureGateRule } from '../types/statsig'

import { useEntityQuery } from './use-entity-query'

export const useFeatureGateRules = (gateId: string) =>
  useEntityQuery('feature-gate-rules', gateId, async (id) => {
    const data = await fetchData<{ rules: FeatureGateRule[] }[] | undefined>(`/gates/${id}/rules`)
    return data?.[0]?.rules ?? []
  })
