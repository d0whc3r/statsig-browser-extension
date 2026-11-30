import { fetchData } from '@/src/lib/api'

import type { DynamicConfig } from '../types/statsig'

import { useEntityQuery } from './use-entity-query'

export const useDynamicConfig = (configId?: string) =>
  useEntityQuery('dynamic-config', configId, (id) => fetchData<DynamicConfig>(`/dynamic_configs/${id}`))
