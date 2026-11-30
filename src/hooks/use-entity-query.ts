import { useQuery } from '@tanstack/react-query'

import { useSettingsStore } from '@/src/store/use-settings-store'

/**
 * Fetches one entity by id. The query stays idle without an id, and also while the
 * project credential is held during a project switch.
 */
export const useEntityQuery = <Data>(
  entity: string,
  id: string | undefined,
  fetchEntity: (id: string) => Promise<Data>,
) => {
  const apiKey = useSettingsStore((state) => state.apiKey)

  return useQuery({
    enabled: Boolean(id && apiKey),
    queryFn: () => {
      if (!id) {
        throw new Error(`${entity} id is required`)
      }
      return fetchEntity(id)
    },
    queryKey: [entity, id],
  })
}
