import type { ApiResponse } from '@/src/lib/api'
import type { ExperimentOverridesResponse } from '@/src/types/statsig'

import { withApiError } from '@/src/lib/api'
import { api, poster } from '@/src/lib/fetcher'

interface UpdateExperimentOverridesArgs {
  experimentId: string
  overrides: ExperimentOverridesResponse
}

interface DeleteExperimentOverridesArgs {
  experimentId: string
  overrides: Partial<ExperimentOverridesResponse>
}

export const updateExperimentOverrides = async ({
  experimentId,
  overrides,
}: UpdateExperimentOverridesArgs): Promise<ExperimentOverridesResponse> => {
  const result = await withApiError(() =>
    poster<ApiResponse<ExperimentOverridesResponse>>(`/experiments/${experimentId}/overrides`, overrides),
  )
  return result.data
}

export const deleteExperimentOverrides = async ({
  experimentId,
  overrides,
}: DeleteExperimentOverridesArgs): Promise<ExperimentOverridesResponse> => {
  const result = await withApiError(() =>
    api
      .url(`/experiments/${experimentId}/overrides`)
      .json(overrides)
      .delete()
      .json<ApiResponse<ExperimentOverridesResponse>>(),
  )
  return result.data
}
