import { useInfiniteQuery } from '@tanstack/react-query'

import { useSettingsStorage } from '@/src/hooks/use-settings-storage'
import { fetchPage, getNextPageParam } from '@/src/lib/pagination'

import type { DynamicConfig } from '../types/statsig'

const PAGE_LIMIT = 100

/**
 * React Query hook to fetch dynamic configs using infinite scrolling.
 * Uses the stored API key.
 *
 * @returns The Infinite React Query result containing the dynamic configs pages
 */
export const useDynamicConfigs = () => {
  const { apiKey } = useSettingsStorage()

  return useInfiniteQuery({
    enabled: Boolean(apiKey),
    getNextPageParam,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => fetchPage<DynamicConfig>('/dynamic_configs', PAGE_LIMIT, pageParam),
    queryKey: ['dynamic-configs'],
  })
}
