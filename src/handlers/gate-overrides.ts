import type { ApiResponse } from '@/src/lib/api'
import type { GateOverride } from '@/src/types/statsig'

import { withApiError } from '@/src/lib/api'
import { api, poster } from '@/src/lib/fetcher'

interface UpdateGateOverridesArgs {
  gateId: string
  overrides: GateOverride
}

interface DeleteGateOverridesArgs {
  gateId: string
  overrides: Partial<GateOverride>
}

export const updateGateOverrides = async ({ gateId, overrides }: UpdateGateOverridesArgs): Promise<GateOverride> => {
  const result = await withApiError(() => poster<ApiResponse<GateOverride>>(`/gates/${gateId}/overrides`, overrides))
  return result.data
}

export const deleteGateOverrides = async ({ gateId, overrides }: DeleteGateOverridesArgs): Promise<GateOverride> => {
  const result = await withApiError(() =>
    api.url(`/gates/${gateId}/overrides`).json(overrides).delete().json<ApiResponse<GateOverride>>(),
  )
  return result.data
}
