import { fetchData } from '@/src/lib/api'

import type { GateOverride } from '../types/statsig'

import { useEntityQuery } from './use-entity-query'

export const useGateOverrides = (gateId?: string) =>
  useEntityQuery('gate-overrides', gateId, (id) => fetchData<GateOverride>(`/gates/${id}/overrides`))
