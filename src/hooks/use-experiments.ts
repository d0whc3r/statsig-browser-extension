import { useInfiniteQuery } from '@tanstack/react-query'

import { useSettingsStorage } from '@/src/hooks/use-settings-storage'
import { fetchPage, getNextPageParam } from '@/src/lib/pagination'

import type { Experiment } from '../types/statsig'

const PAGE_LIMIT = 100

/**
 * React Query hook to fetch experiments using infinite scrolling.
 * Uses the stored API key.
 *
 * @returns The Infinite React Query result containing the experiments pages
 */
export const useExperiments = () => {
  const { apiKey } = useSettingsStorage()

  return useInfiniteQuery({
    enabled: Boolean(apiKey),
    getNextPageParam,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => fetchPage<Experiment>('/experiments', PAGE_LIMIT, pageParam),
    queryKey: ['experiments'],
  })
}
