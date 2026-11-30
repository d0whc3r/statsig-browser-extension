import { useCallback, useMemo, useState } from 'react'

import type { AnyOverride, ExperimentOverride, Group, UserIDOverride } from '@/src/types/statsig'

import { useExperiment } from '@/src/hooks/use-experiment'
import { useExperimentMutations } from '@/src/hooks/use-experiment-mutations'
import { useOverrides } from '@/src/hooks/use-overrides'
import { useUserDetails } from '@/src/hooks/use-user-details'
import { useWxtStorage } from '@/src/hooks/use-wxt-storage'
import { apiKeyTypeStorage } from '@/src/lib/storage'
import { getDetectedUserId } from '@/src/lib/user-utils'
import { useUIStore } from '@/src/store/use-ui-store'

import type { OverridesData } from './use-overrides-section-logic.utils'

import {
  buildAddOverridesPayload,
  buildDeleteOverridesPayload,
  flagCurrentUserOverrides,
  getDetectedUserOverrides,
} from './use-overrides-section-logic.utils'

type View = 'form' | 'table'

const EMPTY_GROUPS: Group[] = []

const useOverridesFormState = (
  onSuccess: () => void,
  currentItemId: string | undefined,
  currentData: OverridesData | undefined,
) => {
  const { deleteMutation, isPending, updateMutation } = useExperimentMutations({
    currentItemId: currentItemId ?? '',
    onAddSuccess: onSuccess,
    onDeleteSuccess: onSuccess,
  })

  const addOverride = useCallback(
    (newOverride: UserIDOverride | ExperimentOverride) => {
      if (!currentItemId || !currentData) {
        return
      }

      updateMutation({
        experimentId: currentItemId,
        overrides: buildAddOverridesPayload(currentData, newOverride),
      })
    },
    [currentItemId, currentData, updateMutation],
  )

  const deleteOverride = useCallback(
    (toRemove: AnyOverride) => {
      if (!currentItemId || !currentData) {
        return
      }

      deleteMutation({
        experimentId: currentItemId,
        overrides: buildDeleteOverridesPayload(toRemove),
      })
    },
    [currentItemId, currentData, deleteMutation],
  )

  return {
    addOverride,
    deleteOverride,
    isPending,
  }
}

const useDetectedUserOverrides = (rawUserIDOverrides: UserIDOverride[] | undefined, idType: string | undefined) => {
  const { data: detectedUser } = useUserDetails()
  const detectedUserId = useMemo(() => getDetectedUserId(detectedUser, idType), [detectedUser, idType])

  const userIDOverrides = useMemo(
    () => flagCurrentUserOverrides(rawUserIDOverrides, detectedUser),
    [rawUserIDOverrides, detectedUser],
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
    rawOverrides: overridesData,
  }
}

export const useOverridesSectionLogic = () => {
  const [typeApiKey] = useWxtStorage(apiKeyTypeStorage)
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
    rawOverrides,
  } = useOverrideData(currentItemId)

  const { addOverride, deleteOverride, isPending } = useOverridesFormState(
    () => {
      setView('table')
    },
    currentItemId,
    rawOverrides,
  )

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
    experiment,
    groups,
    handleBackClick,
    handleCreateOverrideClick,
    isDetectedUserOverridden,
    isPending,
    overridesData,
    typeApiKey,
    view,
  }
}
