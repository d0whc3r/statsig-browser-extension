import { useInfiniteQuery } from '@tanstack/react-query'

import { useSettingsStorage } from '@/src/hooks/use-settings-storage'
import { fetchPage, getNextPageParam } from '@/src/lib/pagination'

import type { FeatureGate } from '../types/statsig'

const PAGE_LIMIT = 100

/**
 * React Query hook to fetch feature gates using infinite scrolling.
 * Uses the stored API key.
 *
 * @returns The Infinite React Query result containing the feature gates pages
 */
export const useFeatureGates = (enabled = true) => {
  const { apiKey } = useSettingsStorage()

  return useInfiniteQuery({
    enabled: enabled && Boolean(apiKey),
    getNextPageParam,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => fetchPage<FeatureGate>('/gates', PAGE_LIMIT, pageParam),
    queryKey: ['feature-gates'],
  })
}
