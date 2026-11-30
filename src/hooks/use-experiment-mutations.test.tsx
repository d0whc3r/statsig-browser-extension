import { act, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderHookWithProviders } from '@/src/tests/utils/TestUtils'

import { useExperimentMutations } from './use-experiment-mutations'

const { deleteMock, saveMock } = vi.hoisted(() => ({
  deleteMock: vi.fn(),
  saveMock: vi.fn(),
}))

vi.mock('@/src/handlers/override-engine', () => ({
  deleteExperimentOverride: deleteMock,
  saveExperimentOverride: saveMock,
}))

const experiment = { id: 'exp_1', layerID: null }
const override = { environment: 'production', groupID: 'Test', ids: ['user_1'], unitType: 'userID' }

const renderUseMutations = (props: Parameters<typeof useExperimentMutations>[0]) => {
  const rendered = renderHookWithProviders(() => useExperimentMutations(props))

  return { ...rendered, invalidateSpy: vi.spyOn(rendered.queryClient, 'invalidateQueries') }
}

describe('useExperimentMutations', () => {
  beforeEach(() => {
    deleteMock.mockReset()
    saveMock.mockReset()
  })

  it('saves through the override engine, refreshes the overrides, and calls onAddSuccess', async () => {
    saveMock.mockResolvedValue(null)
    const onAddSuccess = vi.fn()
    const { invalidateSpy, result } = renderUseMutations({ onAddSuccess })

    act(() => {
      result.current.updateMutation({ experiment, override })
    })

    await waitFor(() => {
      expect(onAddSuccess).toHaveBeenCalled()
    })

    expect(saveMock).toHaveBeenCalledWith(experiment, override)
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['overrides', 'exp_1'] })
  })

  it('deletes through the override engine, refreshes the overrides, and calls onDeleteSuccess', async () => {
    deleteMock.mockResolvedValue(null)
    const onDeleteSuccess = vi.fn()
    const { invalidateSpy, result } = renderUseMutations({ onDeleteSuccess })

    act(() => {
      result.current.deleteMutation({ experiment, override })
    })

    await waitFor(() => {
      expect(onDeleteSuccess).toHaveBeenCalled()
    })

    expect(deleteMock).toHaveBeenCalledWith(experiment, override)
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['overrides', 'exp_1'] })
  })

  it('refreshes the overrides and returns the error when a write fails', async () => {
    saveMock.mockRejectedValue(new Error('Statsig did not confirm the override. Try again.'))
    const onAddSuccess = vi.fn()
    const { invalidateSpy, result } = renderUseMutations({ onAddSuccess })

    act(() => {
      result.current.updateMutation({ experiment, override })
    })

    await waitFor(() => {
      expect(result.current.error).toBeInstanceOf(Error)
    })

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['overrides', 'exp_1'] })
    expect(onAddSuccess).not.toHaveBeenCalled()
  })
})
