import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'

import type { PageStableId } from '@/src/types/statsig'

import { pageReadQuery } from '@/src/hooks/use-user-details'
import { clearManualStableId, getManualStableId, saveManualStableId } from '@/src/lib/manual-stable-id'

export type StableIdSource = PageStableId['source'] | 'manual'

export interface StableIdState {
  /** The Stable ID to use. Undefined when the page has none and the user typed none. */
  stableId?: string
  source?: StableIdSource
  /** SDK environment tier of the page, when the SDK reports one. */
  environmentTier?: string
  /** The ID the user typed for this origin, whether or not it is in use. */
  manualStableId?: string
  /** The page read, or the read of the typed ID, still runs. */
  isLoading: boolean
  /** The page read failed, for example because there is no active tab. */
  isError: boolean
  /** The page read finished and found no Stable ID, so the user can type one. */
  isMissing: boolean
  saveManualStableId: (value: string) => Promise<void>
  clearManualStableId: () => Promise<void>
}

const manualQueryKey = (origin: string | undefined) => ['manual-stable-id', origin] as const

const resolveStableId = (detected: PageStableId | undefined, manual: string | undefined) => {
  if (detected) {
    return { source: detected.source, stableId: detected.value }
  }
  return manual === undefined ? {} : { source: 'manual' as const, stableId: manual }
}

/** The typed ID of one origin, kept in the query cache so every hook instance sees the same value. */
const useManualStableId = (origin: string | undefined) => {
  const queryClient = useQueryClient()
  const { data, isPending } = useQuery({
    enabled: origin !== undefined,
    queryFn: async () => (origin === undefined ? null : ((await getManualStableId(origin)) ?? null)),
    queryKey: manualQueryKey(origin),
  })

  const write = useCallback(
    async (store: (siteOrigin: string) => Promise<string | null>) => {
      if (origin === undefined) {
        throw new Error('No page to save the Stable ID for')
      }
      const value = await store(origin)
      // A read that started before the write would settle later with the old value and overwrite the cache.
      await queryClient.cancelQueries({ queryKey: manualQueryKey(origin) })
      queryClient.setQueryData(manualQueryKey(origin), value)
    },
    [origin, queryClient],
  )

  const save = useCallback((value: string) => write((siteOrigin) => saveManualStableId(siteOrigin, value)), [write])
  const clear = useCallback(
    () =>
      write(async (siteOrigin) => {
        await clearManualStableId(siteOrigin)
        return null
      }),
    [write],
  )

  // A disabled query is pending too, so it counts only once the origin is known.
  return { clear, isReading: origin !== undefined && isPending, manualStableId: data ?? undefined, save }
}

/**
 * The Stable ID of the inspected page. A detected ID always wins; the typed ID is used only while
 * the page read finds none.
 */
export const useStableId = (): StableIdState => {
  const page = useQuery(pageReadQuery)
  const origin = page.data?.origin
  const detected = page.data?.details?.stableId
  const { clear, isReading, manualStableId, save } = useManualStableId(origin)

  return {
    clearManualStableId: clear,
    environmentTier: page.data?.details?.environmentTier,
    isError: page.isError,
    // A detected ID does not wait for the typed ID.
    isLoading: page.isPending || (detected === undefined && isReading),
    isMissing: page.isSuccess && detected === undefined && origin !== undefined,
    manualStableId,
    saveManualStableId: save,
    ...resolveStableId(detected, manualStableId),
  }
}
