import { fetchData } from '@/src/lib/api'

import type { DynamicConfigRule } from '../types/statsig'

import { useEntityQuery } from './use-entity-query'

export const useDynamicConfigRules = (configId: string) =>
  useEntityQuery('dynamic-config-rules', configId, async (id) => {
    const data = await fetchData<{ rules: DynamicConfigRule[] }[] | undefined>(`/dynamic_configs/${id}/rules`)
    return data?.[0]?.rules ?? []
  })
