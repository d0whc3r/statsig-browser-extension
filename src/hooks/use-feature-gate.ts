import { fetchData } from '@/src/lib/api'

import type { FeatureGate } from '../types/statsig'

import { useEntityQuery } from './use-entity-query'

export const useFeatureGate = (gateId?: string) =>
  useEntityQuery('feature-gate', gateId, (id) => fetchData<FeatureGate>(`/gates/${id}`))
