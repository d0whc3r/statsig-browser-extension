import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { featureGateColumns, featureGateFacets } from '@/src/components/tables/data'
import { DEFAULT_UI_PREFERENCES, useUiPreferencesStore } from '@/src/store/use-ui-preferences-store'
import { useUIStore } from '@/src/store/use-ui-store'
import { makeFeatureGate, mockFeatureGates, paginated } from '@/src/tests/fixtures/statsig'

import { useEntityTableLogic } from './use-entity-table-logic'

describe('useEntityTableLogic', () => {
  beforeEach(() => {
    useUiPreferencesStore.setState({
      tables: structuredClone(DEFAULT_UI_PREFERENCES.tables),
    })
    useUIStore.getState().reset()
  })

  it('flattens pages, falls back to entity count, and opens the entity sheet', () => {
    const refetch = vi.fn()
    const { result } = renderHook(() =>
      useEntityTableLogic({
        columns: featureGateColumns,
        data: { pages: [paginated(mockFeatureGates)] },
        entityType: 'feature_gate',
        facets: featureGateFacets,
        fetchNextPage: vi.fn(),
        fusedKeys: ['name', 'id'],
        hasNextPage: false,
        isFetchingNextPage: false,
        isLoading: false,
        refetch,
      }),
    )

    expect(result.current.entities).toHaveLength(2)
    expect(result.current.totalItems).toBe(2)
    expect(result.current.items.map((item) => item.name)).toContain('new_checkout_flow')

    act(() => {
      result.current.setCurrentEntity('gate-checkout')
      result.current.handleRefetch()
    })

    expect(useUIStore.getState().currentItemId).toBe('gate-checkout')
    expect(useUIStore.getState().currentItemType).toBe('feature_gate')
    expect(useUIStore.getState().isItemSheetOpen).toBeTruthy()
    expect(refetch).toHaveBeenCalled()
  })

  it('treats missing pages as an empty list', () => {
    const { result } = renderHook(() =>
      useEntityTableLogic({
        columns: featureGateColumns,
        data: undefined,
        entityType: 'feature_gate',
        fetchNextPage: vi.fn(),
        fusedKeys: ['name'],
        hasNextPage: false,
        isFetchingNextPage: false,
        isLoading: false,
      }),
    )

    expect(result.current.entities).toStrictEqual([])
    expect(result.current.totalItems).toBe(0)
  })

  it('applies page updates to the visible page after persisted pagination exceeds the loaded list', () => {
    const gates = Array.from({ length: 25 }, (_value, index) => makeFeatureGate({ id: `gate-${index}` }))
    useUiPreferencesStore.getState().updateTable('featureGates', { page: 10, rowsPerPage: 5 })

    const { result } = renderHook(() =>
      useEntityTableLogic({
        columns: featureGateColumns,
        data: { pages: [paginated(gates)] },
        entityType: 'feature_gate',
        fetchNextPage: vi.fn(),
        fusedKeys: ['name'],
        hasNextPage: false,
        isFetchingNextPage: false,
        isLoading: false,
      }),
    )

    expect(result.current.page).toBe(5)

    act(() => {
      result.current.setPage((current) => current - 1)
    })

    expect(result.current.page).toBe(4)
    expect(useUiPreferencesStore.getState().tables.featureGates.page).toBe(4)

    act(() => {
      result.current.setPage((current) => current - 1)
      result.current.setPage((current) => current - 1)
    })

    expect(result.current.page).toBe(2)
    expect(useUiPreferencesStore.getState().tables.featureGates.page).toBe(2)
  })

  it('reports the server total and jumps to a page number', () => {
    const gates = Array.from({ length: 12 }, (_value, index) => makeFeatureGate({ id: `gate-${index}` }))
    useUiPreferencesStore.getState().updateTable('featureGates', { rowsPerPage: 5 })
    const firstPage = { ...paginated(gates), pagination: { ...paginated(gates).pagination, totalItems: 40 } }

    const { result } = renderHook(() =>
      useEntityTableLogic({
        columns: featureGateColumns,
        data: { pages: [firstPage, { data: undefined }] },
        entityType: 'feature_gate',
        fetchNextPage: vi.fn(),
        fusedKeys: ['name'],
        hasNextPage: true,
        isFetchingNextPage: false,
        isLoading: false,
      }),
    )

    expect(result.current.entities).toHaveLength(12)
    expect(result.current.totalItems).toBe(40)

    act(() => {
      result.current.setPage(3)
    })

    expect(result.current.page).toBe(3)
    expect(result.current.items.map((item) => item.id)).toStrictEqual(['gate-10', 'gate-11'])
  })
})
