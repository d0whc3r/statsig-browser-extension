import { useInfiniteQuery } from '@tanstack/react-query'

import { useSettingsStorage } from '@/src/hooks/use-settings-storage'
import { fetchPage, getNextPageParam } from '@/src/lib/pagination'

import type { AuditLog } from '../types/statsig'

const PAGE_LIMIT = 50

/**
 * React Query hook to fetch audit logs using infinite scrolling.
 * Uses the stored API key.
 *
 * @returns The Infinite React Query result containing the audit logs pages
 */
export const useAuditLogs = () => {
  const { apiKey } = useSettingsStorage()

  return useInfiniteQuery({
    enabled: Boolean(apiKey),
    getNextPageParam,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => fetchPage<AuditLog>('/audit_logs', PAGE_LIMIT, pageParam),
    queryKey: ['audit-logs'],
  })
}
