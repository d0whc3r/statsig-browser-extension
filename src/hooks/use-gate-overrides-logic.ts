import { useMemo, useState } from 'react'

import type { FeatureGate, GateOverride, StatsigUser } from '@/src/types/statsig'

import { useGateOverrideHandlers } from '@/src/hooks/use-gate-override-handlers'
import { useUserDetails } from '@/src/hooks/use-user-details'
import { useWxtStorage } from '@/src/hooks/use-wxt-storage'
import { apiKeyTypeStorage } from '@/src/lib/storage'
import { getDetectedUserId } from '@/src/lib/user-utils'

type View = 'form' | 'table'

interface FlatGateOverride {
  id: string
  type: 'pass' | 'fail'
  environment: string | null
  idType: string | null
  isCurrentUser: boolean
}

interface OverrideScope {
  environment: string | null
  /** Unit type as stored by Statsig; kept as-is because writes match groups by it. */
  idType: string | null
  /** Unit type the IDs belong to: an override without one applies to the gate's own unit type. */
  gateIdType: string
  detectedUser: StatsigUser | undefined
}

const effectiveIdType = (override: { idType: string | null }, gateIdType: string) => override.idType ?? gateIdType

const toFlatOverrides = (
  scope: OverrideScope,
  passingIDs: string[] | undefined,
  failingIDs: string[] | undefined,
): FlatGateOverride[] => {
  const detectedId = getDetectedUserId(scope.detectedUser, effectiveIdType(scope, scope.gateIdType))
  const toOverride =
    (type: FlatGateOverride['type']) =>
    (id: string): FlatGateOverride => ({
      environment: scope.environment,
      id,
      idType: scope.idType,
      isCurrentUser: id === detectedId,
      type,
    })

  return [...(passingIDs ?? []).map(toOverride('pass')), ...(failingIDs ?? []).map(toOverride('fail'))]
}

/** Lists root overrides (default environment, gate unit type) first, then environment overrides. */
const flattenGateOverrides = (
  overrides: GateOverride | undefined,
  gateIdType: string,
  detectedUser: StatsigUser | undefined,
): FlatGateOverride[] => [
  ...toFlatOverrides(
    { detectedUser, environment: null, gateIdType, idType: gateIdType },
    overrides?.passingUserIDs,
    overrides?.failingUserIDs,
  ),
  ...(overrides?.environmentOverrides ?? []).flatMap((group) =>
    toFlatOverrides(
      { detectedUser, environment: group.environment, gateIdType, idType: group.unitID },
      group.passingIDs,
      group.failingIDs,
    ),
  ),
]

export const useGateOverridesLogic = (
  currentItemId: string | undefined,
  overrides: GateOverride,
  featureGate?: FeatureGate,
) => {
  const [typeApiKey] = useWxtStorage(apiKeyTypeStorage)
  const [view, setView] = useState<View>('table')
  const { data: detectedUser } = useUserDetails()
  const currentIdType = featureGate?.idType ?? 'userID'

  const { handleAddOverride, handleDeleteOverride, handleSwitchToForm, handleSwitchToTable, isPending } =
    useGateOverrideHandlers(currentItemId, setView, overrides)

  const allOverrides = useMemo(
    () => flattenGateOverrides(overrides, currentIdType, detectedUser),
    [overrides, currentIdType, detectedUser],
  )

  const detectedUserId = useMemo(() => getDetectedUserId(detectedUser, currentIdType), [detectedUser, currentIdType])

  const detectedUserOverrides = useMemo(
    () =>
      detectedUserId
        ? allOverrides.filter(
            (override) => override.id === detectedUserId && effectiveIdType(override, currentIdType) === currentIdType,
          )
        : [],
    [detectedUserId, allOverrides, currentIdType],
  )

  return {
    allOverrides,
    canEdit: typeApiKey === 'write-key',
    detectedUser,
    detectedUserId,
    detectedUserOverrides,
    handleAddOverride,
    handleDeleteOverride,
    handleSwitchToForm,
    handleSwitchToTable,
    isDetectedUserOverridden: detectedUserOverrides.length > 0,
    isPending,
    view,
  }
}
