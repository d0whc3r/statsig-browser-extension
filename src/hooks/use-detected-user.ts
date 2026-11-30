import { useCallback, useEffect, useRef } from 'react'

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
  const isMounted = useRef(false)

  const retryDetection = useCallback(async () => {
    const tab = await getActiveTab()
    if (!tab?.id) {
      return
    }
    const details = await getUserDetails(tab.id)
    // Drop a read that settles after unmount, so a stale page read cannot overwrite a newer one.
    if (!isMounted.current) {
      return
    }
    setDetectedUser(details?.user ?? null)
    setDetectedContext(details?.context ?? null)
  }, [setDetectedUser, setDetectedContext])

  useEffect(() => {
    isMounted.current = true
    void retryDetection()
    return () => {
      isMounted.current = false
    }
  }, [retryDetection])

  return { retryDetection }
}
