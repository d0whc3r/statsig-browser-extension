import { useWxtStorage } from '@/src/hooks/use-wxt-storage'
import { apiKeyTypeStorage } from '@/src/lib/storage'

export const READ_ONLY_KEY_REASON =
  'This project uses a read-only key. Change the key type in Settings to edit overrides.'

/**
 * Whether the Console Key of the active project can change things in Statsig. Every override write
 * control is disabled when `canWrite` is false, and shows `reason` when there is one.
 */
export function useWriteAccess(): { canWrite: boolean; reason: string | null } {
  const [keyType, , isLoading] = useWxtStorage(apiKeyTypeStorage)

  if (isLoading) {
    return { canWrite: false, reason: null }
  }
  if (keyType === 'read-key') {
    return { canWrite: false, reason: READ_ONLY_KEY_REASON }
  }
  return { canWrite: true, reason: null }
}
