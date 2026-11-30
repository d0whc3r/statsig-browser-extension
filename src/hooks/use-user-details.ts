import { queryOptions, useQuery } from '@tanstack/react-query'

import { getActiveTab } from '@/src/lib/tabs'

import type { UserDetails } from '../handlers/get-user-details'

import { getUserDetails } from '../handlers/get-user-details'

interface PageRead {
  details?: UserDetails
  /** Origin of the tab that was read. Undefined when the tab has no usable origin. */
  origin?: string
}

/** One read of the active tab, shared by the user details and the Stable ID. */
export const pageReadQuery = queryOptions({
  queryFn: async (): Promise<PageRead> => {
    const tab = await getActiveTab()
    if (!tab?.id) {
      throw new Error('No active tab found')
    }
    const details = await getUserDetails(tab.id)
    const origin = URL.parse(tab.url ?? '')?.origin
    return { details, origin: origin && origin !== 'null' ? origin : undefined }
  },
  queryKey: ['user-details'],
  refetchOnWindowFocus: false,
  retry: false,
})

const selectUser = (page: PageRead) => page.details?.user ?? {}

export const useUserDetails = () => useQuery({ ...pageReadQuery, select: selectUser })
