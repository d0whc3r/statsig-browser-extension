import { act } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { makeFeatureGate, makeGateOverride } from '@/src/tests/fixtures/statsig'
import { renderHookWithProviders } from '@/src/tests/utils/TestUtils'

import { useGateOverridesLogic } from './use-gate-overrides-logic'

vi.mock('@/src/hooks/use-wxt-storage', () => ({
  useWxtStorage: () => ['write-key', vi.fn(), false],
}))

const userDetails = vi.hoisted(() => ({
  data: { userID: 'u_current' } as { userID: string; stableID?: string } | undefined,
}))

vi.mock('@/src/hooks/use-user-details', () => ({
  useUserDetails: () => userDetails,
}))

vi.mock('@/src/handlers/gate-overrides', () => ({
  deleteGateOverrides: vi.fn(),
  updateGateOverrides: vi.fn(),
}))

describe('useGateOverridesLogic', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    userDetails.data = { userID: 'u_current' }
  })

  it('flattens root and environment overrides and flags the current user', () => {
    const overrides = makeGateOverride({
      environmentOverrides: [
        { environment: 'Production', failingIDs: ['u_fail'], passingIDs: ['u_pass'], unitID: 'userID' },
      ],
      failingUserIDs: ['u_root_fail'],
      passingUserIDs: ['u_current'],
    })
    const { result } = renderHookWithProviders(() =>
      useGateOverridesLogic('gate-1', overrides, makeFeatureGate({ idType: 'userID' })),
    )

    expect(result.current.canEdit).toBeTruthy()
    expect(result.current.detectedUserId).toBe('u_current')
    expect(result.current.isDetectedUserOverridden).toBeTruthy()
    expect(result.current.allOverrides).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'u_current', isCurrentUser: true, type: 'pass' }),
        expect.objectContaining({ id: 'u_root_fail', type: 'fail' }),
        expect.objectContaining({ environment: 'Production', id: 'u_pass', type: 'pass' }),
        expect.objectContaining({ environment: 'Production', id: 'u_fail', type: 'fail' }),
      ]),
    )
  })

  it('starts on the table view and can switch to the form', () => {
    const { result } = renderHookWithProviders(() => useGateOverridesLogic('gate-1', makeGateOverride()))

    expect(result.current.view).toBe('table')

    act(() => {
      result.current.handleSwitchToForm()
    })

    expect(result.current.view).toBe('form')

    act(() => {
      result.current.handleSwitchToTable()
    })

    expect(result.current.view).toBe('table')
  })

  it.each(['userID', 'stableID'])(
    'treats an environment override without a unit type as an override of the %s of the gate',
    (idType) => {
      userDetails.data = { stableID: 'u_current', userID: 'u_current' }
      const overrides = makeGateOverride({
        environmentOverrides: [{ environment: 'Staging', failingIDs: [], passingIDs: ['u_current'], unitID: null }],
        failingUserIDs: [],
        passingUserIDs: [],
      })
      const { result } = renderHookWithProviders(() =>
        useGateOverridesLogic('gate-1', overrides, makeFeatureGate({ idType })),
      )

      expect(result.current.allOverrides).toStrictEqual([
        { environment: 'Staging', id: 'u_current', idType: null, isCurrentUser: true, type: 'pass' },
      ])
      expect(result.current.isDetectedUserOverridden).toBeTruthy()
    },
  )

  it('reports no override for the detected user when no user is detected', () => {
    userDetails.data = undefined
    const overrides = makeGateOverride({ passingUserIDs: ['u_current'] })
    const { result } = renderHookWithProviders(() => useGateOverridesLogic('gate-1', overrides))

    expect(result.current.detectedUserId).toBeNull()
    expect(result.current.detectedUserOverrides).toStrictEqual([])
    expect(result.current.allOverrides).toStrictEqual([
      expect.objectContaining({ id: 'u_current', idType: 'userID', isCurrentUser: false }),
    ])
  })
})
