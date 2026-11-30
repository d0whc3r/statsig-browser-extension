import { useCallback, useEffect } from 'react'

import { getUserDetails } from '@/src/handlers/get-user-details'
import { getActiveTab } from '@/src/lib/tabs'
import { useContextStore } from '@/src/store/use-context-store'

/**
 * Reads the Statsig user of the inspected page on popup open and on every retry, so a re-login in
 * the page shows up without a reload.
 */
export function useDetectedUser() {
  const setDetectedUser = useContextStore((state) => state.setDetectedUser)
  const setDetectedContext = useContextStore((state) => state.setDetectedContext)

  const retryDetection = useCallback(async () => {
    const tab = await getActiveTab()
    if (!tab?.id) {
      return
    }
    const details = await getUserDetails(tab.id)
    setDetectedUser(details?.user ?? null)
    setDetectedContext(details?.context ?? null)
  }, [setDetectedUser, setDetectedContext])

  useEffect(() => {
    void retryDetection()
  }, [retryDetection])

  return { retryDetection }
}
