import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useUIStore } from '@/src/store/use-ui-store'
import {
  makeExperiment,
  makeExperimentOverride,
  makeExperimentOverridesResponse,
  makeUserIDOverride,
} from '@/src/tests/fixtures/statsig'

import { useOverridesSectionLogic } from './use-overrides-section-logic'

const state = vi.hoisted(() => ({
  deleteMutation: vi.fn(),
  experiment: undefined as unknown,
  onAddSuccess: undefined as undefined | (() => void),
  overrides: undefined as unknown,
  updateMutation: vi.fn(),
}))

vi.mock('@/src/hooks/use-experiment', () => ({ useExperiment: () => ({ data: state.experiment }) }))
vi.mock('@/src/hooks/use-overrides', () => ({ useOverrides: () => ({ data: state.overrides }) }))
vi.mock('@/src/hooks/use-user-details', () => ({ useUserDetails: () => ({ data: { userID: 'user_me' } }) }))
vi.mock('@/src/hooks/use-wxt-storage', () => ({ useWxtStorage: () => ['write-key', vi.fn(), false] }))
vi.mock('@/src/hooks/use-experiment-mutations', () => ({
  useExperimentMutations: ({ onAddSuccess }: { onAddSuccess: () => void }) => {
    state.onAddSuccess = onAddSuccess
    return { deleteMutation: state.deleteMutation, isPending: false, updateMutation: state.updateMutation }
  },
}))

const userOverride = makeUserIDOverride({ environment: 'production', groupID: 'group_a', ids: ['user_me'] })
const gateOverride = makeExperimentOverride({ groupID: 'group_a', name: 'gate_1', type: 'gate' })

describe('useOverridesSectionLogic', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.experiment = undefined
    state.overrides = undefined
    useUIStore.setState({ currentItemId: 'exp_1' })
  })

  it('returns empty data and sends nothing before the overrides load', () => {
    const { result } = renderHook(() => useOverridesSectionLogic())

    expect(result.current.groups).toStrictEqual([])
    expect(result.current.overridesData).toBeUndefined()
    expect(result.current.isDetectedUserOverridden).toBeFalsy()

    act(() => {
      result.current.addOverride(gateOverride)
      result.current.deleteOverride(gateOverride)
    })

    expect(state.updateMutation).not.toHaveBeenCalled()
    expect(state.deleteMutation).not.toHaveBeenCalled()
  })

  it('flags the detected user and sends add and delete requests for the current experiment', () => {
    state.experiment = makeExperiment({ id: 'exp_1', idType: 'userID' })
    state.overrides = makeExperimentOverridesResponse({ overrides: [gateOverride], userIDOverrides: [userOverride] })

    const { result } = renderHook(() => useOverridesSectionLogic())

    expect(result.current.overridesData?.userIDOverrides).toStrictEqual([{ ...userOverride, isCurrentUser: true }])
    expect(result.current.detectedUserOverrides).toStrictEqual([{ environment: 'production', groupID: 'group_a' }])
    expect(result.current.isDetectedUserOverridden).toBeTruthy()

    act(() => {
      result.current.addOverride({ ...gateOverride, groupID: 'group_b' })
    })
    expect(state.updateMutation).toHaveBeenCalledWith({
      experimentId: 'exp_1',
      overrides: { overrides: [{ ...gateOverride, groupID: 'group_b' }], userIDOverrides: [userOverride] },
    })

    act(() => {
      result.current.deleteOverride(gateOverride)
    })
    expect(state.deleteMutation).toHaveBeenCalledWith({
      experimentId: 'exp_1',
      overrides: { overrides: [gateOverride], userIDOverrides: [] },
    })
  })

  it('opens the form and returns to the table after a successful add', () => {
    const { result } = renderHook(() => useOverridesSectionLogic())

    act(() => {
      result.current.handleCreateOverrideClick()
    })
    expect(result.current.view).toBe('form')

    act(() => {
      state.onAddSuccess?.()
    })
    expect(result.current.view).toBe('table')
  })
})
