import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { StableIdState } from '@/src/hooks/use-stable-id'

import { renderWithProviders } from '@/src/tests/utils/TestUtils'

import { StableIdFallback } from './StableIdFallback'

const { stableIdMock } = vi.hoisted(() => ({ stableIdMock: vi.fn<() => StableIdState>() }))

vi.mock('@/src/hooks/use-stable-id', () => ({ useStableId: stableIdMock }))

const state = (overrides: Partial<StableIdState> = {}): StableIdState => ({
  clearManualStableId: vi.fn(() => Promise.resolve()),
  isError: false,
  isLoading: false,
  isMissing: true,
  saveManualStableId: vi.fn(() => Promise.resolve()),
  ...overrides,
})

describe('stableIdFallback', () => {
  beforeEach(() => {
    stableIdMock.mockReturnValue(state())
  })

  it('renders nothing when the page has a Stable ID', () => {
    stableIdMock.mockReturnValue(state({ isMissing: false, source: 'sdk', stableId: 's1' }))

    const { container } = renderWithProviders(<StableIdFallback />)

    expect(container).toBeEmptyDOMElement()
  })

  it('shows an error when the page read fails', () => {
    stableIdMock.mockReturnValue(state({ isError: true, isMissing: false }))

    renderWithProviders(<StableIdFallback />)

    expect(screen.getByRole('alert')).toHaveTextContent(/could not read the Stable ID/iu)
  })

  it('validates the typed ID and saves it trimmed', async () => {
    const current = state()
    stableIdMock.mockReturnValue(current)
    const { user } = renderWithProviders(<StableIdFallback />)
    const input = screen.getByLabelText('Stable ID')
    const submit = screen.getByRole('button', { name: 'Use this ID' })

    await user.click(submit)

    expect(screen.getByText('Enter a Stable ID.')).toBeInTheDocument()
    expect(input).toHaveAttribute('aria-invalid', 'true')

    await user.type(input, 'a b')
    await user.click(submit)

    expect(screen.getByText('A Stable ID cannot contain spaces.')).toBeInTheDocument()

    await user.clear(input)
    await user.type(input, '  typed-id ')
    await user.click(submit)

    expect(current.saveManualStableId).toHaveBeenCalledWith('typed-id')
  })

  it('shows the typed ID in use with its source and clears it', async () => {
    const current = state({ manualStableId: 'typed-id', source: 'manual', stableId: 'typed-id' })
    stableIdMock.mockReturnValue(current)
    const { user } = renderWithProviders(<StableIdFallback />)

    expect(screen.getByText('typed-id')).toBeInTheDocument()
    expect(screen.getByText(/entered manually/u)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear' }))

    expect(current.clearManualStableId).toHaveBeenCalled()
  })
})
