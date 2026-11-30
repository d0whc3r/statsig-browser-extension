import { useMutation, useQueryClient } from '@tanstack/react-query'

import type { OverrideExperiment } from '@/src/handlers/override-engine'
import type { AnyOverride } from '@/src/types/statsig'

import { deleteExperimentOverride, saveExperimentOverride } from '@/src/handlers/override-engine'

interface UseExperimentMutationsProps {
  onAddSuccess?: () => void
  onDeleteSuccess?: () => void
}

export interface OverrideMutationArgs {
  experiment: OverrideExperiment
  override: AnyOverride
}

export const useExperimentMutations = ({ onAddSuccess, onDeleteSuccess }: UseExperimentMutationsProps) => {
  const queryClient = useQueryClient()

  // A write can change Statsig and still fail, for example when the PATCH passed but the check did not, so refresh either way.
  const refresh = (_data: unknown, _error: unknown, { experiment }: OverrideMutationArgs) =>
    queryClient.invalidateQueries({ queryKey: ['overrides', experiment.id] })

  const {
    error: updateError,
    isPending: isUpdating,
    mutate: updateMutation,
  } = useMutation({
    mutationFn: ({ experiment, override }: OverrideMutationArgs) => saveExperimentOverride(experiment, override),
    onSettled: refresh,
    onSuccess: () => onAddSuccess?.(),
  })

  const {
    error: deleteError,
    isPending: isDeleting,
    mutate: deleteMutation,
  } = useMutation({
    mutationFn: ({ experiment, override }: OverrideMutationArgs) => deleteExperimentOverride(experiment, override),
    onSettled: refresh,
    onSuccess: () => onDeleteSuccess?.(),
  })

  return { deleteMutation, error: updateError ?? deleteError, isPending: isUpdating || isDeleting, updateMutation }
}
