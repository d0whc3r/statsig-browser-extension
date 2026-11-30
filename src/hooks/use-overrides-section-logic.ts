import { useCallback, useMemo, useState } from 'react'

import type { AnyOverride, Experiment, Group, UserIDOverride } from '@/src/types/statsig'

import { useExperiment } from '@/src/hooks/use-experiment'
import { useExperimentMutations } from '@/src/hooks/use-experiment-mutations'
import { useOverrides } from '@/src/hooks/use-overrides'
import { useStableId } from '@/src/hooks/use-stable-id'
import { useUserDetails } from '@/src/hooks/use-user-details'
import { useUIStore } from '@/src/store/use-ui-store'

import {
  flagCurrentUserOverrides,
  getDetectedUserOverrides,
  resolveDetectedId,
} from './use-overrides-section-logic.utils'

type View = 'form' | 'table'

const EMPTY_GROUPS: Group[] = []

const useOverridesFormState = (onSuccess: () => void, experiment: Experiment | undefined) => {
  const { deleteMutation, error, isPending, updateMutation } = useExperimentMutations({
    onAddSuccess: onSuccess,
    onDeleteSuccess: onSuccess,
  })

  const addOverride = useCallback(
    (override: AnyOverride) => {
      if (experiment) {
        updateMutation({ experiment, override })
      }
    },
    [experiment, updateMutation],
  )

  const deleteOverride = useCallback(
    (override: AnyOverride) => {
      if (experiment) {
        deleteMutation({ experiment, override })
      }
    },
    [experiment, deleteMutation],
  )

  return { addOverride, deleteOverride, error, isPending }
}

const useDetectedUserOverrides = (rawUserIDOverrides: UserIDOverride[] | undefined, idType: string | undefined) => {
  const { data: detectedUser } = useUserDetails()
  const { stableId } = useStableId()
  const detectedUserId = useMemo(
    () => resolveDetectedId(detectedUser, idType ?? 'userID', stableId),
    [detectedUser, idType, stableId],
  )

  const userIDOverrides = useMemo(
    () => flagCurrentUserOverrides(rawUserIDOverrides, detectedUser, stableId),
    [rawUserIDOverrides, detectedUser, stableId],
  )

  const detectedUserOverrides = useMemo(
    () => getDetectedUserOverrides(rawUserIDOverrides, detectedUserId, idType),
    [rawUserIDOverrides, detectedUserId, idType],
  )

  return { detectedUser, detectedUserId, detectedUserOverrides, userIDOverrides }
}

const useOverrideData = (currentItemId: string | undefined) => {
  const { data: experiment } = useExperiment(currentItemId)

  const { data: overridesData } = useOverrides(currentItemId)
  const { detectedUser, detectedUserId, detectedUserOverrides, userIDOverrides } = useDetectedUserOverrides(
    overridesData?.userIDOverrides,
    experiment?.idType,
  )

  return {
    detectedUser,
    detectedUserId,
    detectedUserOverrides,
    experiment,
    groups: experiment?.groups ?? EMPTY_GROUPS,
    isDetectedUserOverridden: detectedUserOverrides.length > 0,
    overridesData: overridesData ? { ...overridesData, userIDOverrides } : undefined,
  }
}

export const useOverridesSectionLogic = () => {
  const [view, setView] = useState<View>('table')
  const { currentItemId } = useUIStore((state) => state)

  const {
    detectedUser,
    detectedUserId,
    detectedUserOverrides,
    experiment,
    groups,
    isDetectedUserOverridden,
    overridesData,
  } = useOverrideData(currentItemId)

  const { addOverride, deleteOverride, error, isPending } = useOverridesFormState(() => {
    setView('table')
  }, experiment)

  const handleCreateOverrideClick = useCallback(() => {
    setView('form')
  }, [])
  const handleBackClick = useCallback(() => {
    setView('table')
  }, [])

  return {
    addOverride,
    currentItemId,
    deleteOverride,
    detectedUser,
    detectedUserId,
    detectedUserOverrides,
    error,
    experiment,
    groups,
    handleBackClick,
    handleCreateOverrideClick,
    isDetectedUserOverridden,
    isPending,
    overridesData,
    view,
  }
}
