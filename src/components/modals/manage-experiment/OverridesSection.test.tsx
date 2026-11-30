import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { READ_ONLY_KEY_REASON } from '@/src/hooks/use-write-access'
import {
  makeExperiment,
  makeExperimentOverride,
  makeExperimentOverridesResponse,
  makeUserIDOverride,
} from '@/src/tests/fixtures/statsig'
import { renderWithProviders } from '@/src/tests/utils/TestUtils'

import { OverridesSection } from './OverridesSection'

const { experimentState, stableIdState, writeAccess } = vi.hoisted(() => ({
  experimentState: { idType: 'userID' },
  stableIdState: { isError: false, isLoading: false, isMissing: false, stableId: undefined as string | undefined },
  writeAccess: { canWrite: true, reason: null as string | null },
}))

vi.mock(import('@/src/hooks/use-write-access'), async (importOriginal) => ({
  ...(await importOriginal()),
  useWriteAccess: () => writeAccess,
}))

vi.mock('@/src/hooks/use-experiment', () => ({
  useExperiment: () => ({
    data: makeExperiment({
      groups: [{ id: 'Control', name: 'Control', parameterValues: {}, size: 100 }],
      idType: experimentState.idType,
    }),
  }),
}))

vi.mock('@/src/hooks/use-overrides', () => ({
  useOverrides: () => ({
    data: makeExperimentOverridesResponse({
      overrides: [makeExperimentOverride()],
      userIDOverrides: [makeUserIDOverride({ ids: ['u_current'] })],
    }),
  }),
}))

vi.mock('@/src/hooks/use-user-details', () => ({
  useUserDetails: () => ({ data: { userID: 'u_current' } }),
}))

vi.mock('@/src/hooks/use-stable-id', () => ({
  useStableId: () => ({ ...stableIdState, clearManualStableId: vi.fn(), saveManualStableId: vi.fn() }),
}))

vi.mock('@/src/hooks/use-experiment-mutations', () => ({
  useExperimentMutations: () => ({ deleteMutation: vi.fn(), isPending: false, updateMutation: vi.fn() }),
}))

const deleteButtons = () => screen.getAllByRole('button', { name: 'Delete override' })

describe('experiment overridesSection write access', () => {
  beforeEach(() => {
    writeAccess.canWrite = true
    writeAccess.reason = null
    experimentState.idType = 'userID'
    stableIdState.isMissing = false
    stableIdState.stableId = undefined
  })

  it('enables every write control and shows no reason with a write key', () => {
    renderWithProviders(<OverridesSection />)

    expect(screen.queryByText(READ_ONLY_KEY_REASON)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Add Manual/iu })).toBeEnabled()
    expect(screen.getByRole('combobox', { name: 'Select group for detected user' })).toBeEnabled()
    expect(deleteButtons()).toHaveLength(2)

    for (const button of deleteButtons()) {
      expect(button).toBeEnabled()
    }
  })

  it('shows the reason once and disables every write control with a read-only key', () => {
    writeAccess.canWrite = false
    writeAccess.reason = READ_ONLY_KEY_REASON

    renderWithProviders(<OverridesSection />)

    expect(screen.getAllByText(READ_ONLY_KEY_REASON)).toHaveLength(1)
    expect(screen.getByRole('button', { name: /Add Manual/iu })).toBeDisabled()
    expect(screen.getByRole('combobox', { name: 'Select group for detected user' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Override/u })).toBeDisabled()
    expect(deleteButtons()).toHaveLength(2)

    for (const button of deleteButtons()) {
      expect(button).toBeDisabled()
    }
  })

  it('asks for a Stable ID when a stableID experiment finds none on the page', () => {
    experimentState.idType = 'stableID'
    stableIdState.isMissing = true

    renderWithProviders(<OverridesSection />)

    expect(screen.getByText('No Stable ID found on this page. Enter one to use it here.')).toBeInTheDocument()
  })

  it('offers the override controls for a typed Stable ID', () => {
    experimentState.idType = 'stableID'
    stableIdState.stableId = 'typed_stable'

    renderWithProviders(<OverridesSection />)

    expect(screen.getAllByText('typed_stable').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByRole('combobox', { name: 'Select group for detected user' })).toBeEnabled()
  })
})
