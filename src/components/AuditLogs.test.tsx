import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { DEFAULT_UI_PREFERENCES, useUiPreferencesStore } from '@/src/store/use-ui-preferences-store'
import { useUIStore } from '@/src/store/use-ui-store'
import { mockAuditLogs } from '@/src/tests/fixtures/statsig'
import { renderWithProviders } from '@/src/tests/utils/TestUtils'

import { AuditLogs } from './AuditLogs'

const useAuditLogs = vi.fn()

vi.mock('@/src/hooks/use-audit-logs', () => ({
  useAuditLogs: () => useAuditLogs(),
}))

describe('auditLogs', () => {
  beforeEach(() => {
    useAuditLogs.mockReset()
    useUiPreferencesStore.setState({
      auditLogs: structuredClone(DEFAULT_UI_PREFERENCES.auditLogs),
    })
    useUIStore.getState().reset()
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords() {
          return []
        }
      },
    )
  })

  it('renders filtered logs and opens the detail sheet on row click', async () => {
    const refetch = vi.fn().mockResolvedValue(null)
    const fetchNextPage = vi.fn().mockResolvedValue(null)
    useAuditLogs.mockReturnValue({
      data: { pages: [{ data: mockAuditLogs }] },
      fetchNextPage,
      hasNextPage: true,
      isFetching: false,
      isFetchingNextPage: false,
      isLoading: false,
      refetch,
    })

    const user = userEvent.setup({ pointerEventsCheck: 0 })
    renderWithProviders(<AuditLogs />)

    expect(screen.getByText('new_checkout_flow')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /new_checkout_flow/u }))

    expect(useUIStore.getState().currentAuditLogId).toBe(mockAuditLogs[0]?.id)
    expect(useUIStore.getState().isAuditLogDetailSheetOpen).toBeTruthy()
    expect(useUIStore.getState().isAuditLogSheetOpen).toBeFalsy()
  })

  it('updates the stored search filter as the user types', async () => {
    useAuditLogs.mockReturnValue({
      data: { pages: [{ data: mockAuditLogs }] },
      fetchNextPage: vi.fn(),
      hasNextPage: false,
      isFetching: false,
      isFetchingNextPage: false,
      isLoading: false,
      refetch: vi.fn(),
    })

    const user = userEvent.setup({ pointerEventsCheck: 0 })
    renderWithProviders(<AuditLogs />)

    await user.type(screen.getByPlaceholderText(/search/iu), 'checkout')

    expect(useUiPreferencesStore.getState().auditLogs.filterValue).toBe('checkout')
  })

  it('moves back from the visible page when the stored page exceeds the loaded logs', async () => {
    const logs = Array.from({ length: 50 }, (_value, index) => ({
      ...mockAuditLogs[0],
      id: `log-${index}`,
      name: `Gate ${index}`,
    }))
    useUiPreferencesStore.getState().setAuditLogs({ page: 10, rowsPerPage: 10 })
    useAuditLogs.mockReturnValue({
      data: { pages: [{ data: logs }] },
      fetchNextPage: vi.fn(),
      hasNextPage: true,
      isFetching: false,
      isFetchingNextPage: false,
      isLoading: false,
      refetch: vi.fn(),
    })

    const { user } = renderWithProviders(<AuditLogs />)

    expect(screen.getByText('Gate 40')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Previous page' }))

    expect(screen.getByText('Gate 30')).toBeInTheDocument()
    expect(screen.queryByText('Gate 40')).not.toBeInTheDocument()
  })

  it('refreshes, loads more, and changes page, page size, and action filter', async () => {
    const refetch = vi.fn().mockResolvedValue(null)
    const fetchNextPage = vi.fn().mockResolvedValue(null)
    const logs = Array.from({ length: 30 }, (_value, index) => ({
      ...mockAuditLogs[0],
      actionType: 'gate::created',
      id: `log-${index}`,
      name: `Gate ${index}`,
    }))
    useAuditLogs.mockReturnValue({
      data: { pages: [{ data: logs }, { data: undefined }] },
      fetchNextPage,
      hasNextPage: true,
      isFetching: false,
      isFetchingNextPage: false,
      isLoading: false,
      refetch,
    })

    const { user } = renderWithProviders(<AuditLogs />)

    await user.click(screen.getByRole('button', { name: /Refresh/u }))

    expect(refetch).toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Load More' }))

    expect(fetchNextPage).toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: '3' }))

    expect(screen.getByText('Gate 20')).toBeInTheDocument()
    expect(useUiPreferencesStore.getState().auditLogs.page).toBe(3)

    await user.click(screen.getByRole('combobox', { name: 'Rows per page' }))
    await user.click(await screen.findByRole('option', { name: '25' }))

    expect(useUiPreferencesStore.getState().auditLogs).toMatchObject({ page: 1, rowsPerPage: 25 })
    expect(screen.getByText('Gate 24')).toBeInTheDocument()

    await user.click(screen.getByRole('combobox', { name: 'Filter by action' }))
    await user.click(await screen.findByRole('option', { name: /Delete/u }))

    expect(useUiPreferencesStore.getState().auditLogs.actionFilter).toBe('delete')
    expect(screen.queryByText('Gate 0')).not.toBeInTheDocument()
  })
})
