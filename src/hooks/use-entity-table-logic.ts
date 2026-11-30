import type { Dispatch, SetStateAction } from 'react'

import { useCallback, useMemo } from 'react'

import type { Column, Facet } from '@/src/components/tables/table-types'
import type { TableId } from '@/src/store/use-ui-preferences-store'

import { useEntityDataTable } from '@/src/hooks/use-entity-data-table'
import {
  applyFacetFilters,
  buildFacetGroups,
  clampPage,
  countActiveFacetValues,
} from '@/src/hooks/use-entity-table-logic.utils'
import { useFusedItems } from '@/src/hooks/use-fused-items'
import { useTableState } from '@/src/hooks/use-table-state'
import { useUIStore } from '@/src/store/use-ui-store'

interface PaginationData<T> {
  pages?: {
    data?: T[]
    pagination?: {
      totalItems?: number
    }
  }[]
}

interface UseEntityTableLogicProps<T> {
  data: unknown
  isLoading: boolean
  isError?: boolean
  error?: unknown
  refetch?: () => void | Promise<unknown>
  fetchNextPage: () => void | Promise<unknown>
  hasNextPage: boolean
  isFetchingNextPage: boolean
  columns: readonly Column[]
  facets?: readonly Facet<T>[]
  fusedKeys: string[]
  entityType: 'experiment' | 'feature_gate' | 'dynamic_config'
}

const TABLE_ID_BY_ENTITY = {
  dynamic_config: 'dynamicConfigs',
  experiment: 'experiments',
  feature_gate: 'featureGates',
} as const satisfies Record<UseEntityTableLogicProps<never>['entityType'], TableId>

const NO_FACETS = [] as const

// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const asPaginationData = <T>(data: unknown) => data as PaginationData<T> | undefined

const getEntities = <T>(data: unknown): T[] =>
  asPaginationData<T>(data)?.pages?.flatMap((page) => page?.data ?? []) ?? []

/** Total item count that the server reports, or 0 when it reports none. */
const getTotalServerItems = (data: unknown): number => asPaginationData(data)?.pages?.[0]?.pagination?.totalItems ?? 0

export function useEntityTableLogic<T extends { id: string }>({
  data,
  isLoading,
  isError = false,
  error = null,
  refetch,
  fetchNextPage,
  hasNextPage,
  isFetchingNextPage,
  columns,
  facets = NO_FACETS,
  fusedKeys,
  entityType,
}: UseEntityTableLogicProps<T>) {
  const entities = useMemo(() => getEntities<T>(data), [data])
  const totalServerItems = getTotalServerItems(data)

  const {
    facetFilters,
    filterValue,
    handleClearAllFilters,
    handleClearFacets,
    handleSetFilterValue,
    handleSetVisibleColumns,
    handleToggleFacet,
    onRowsPerPageChange,
    onSearchChange,
    page,
    rowsPerPage,
    setPage,
    setSorting,
    sorting,
    visibleColumns,
  } = useTableState(TABLE_ID_BY_ENTITY[entityType])

  const { setCurrentItemId, setItemSheetOpen, setCurrentItemType } = useUIStore((state) => state)

  const facetGroups = useMemo(() => buildFacetGroups(entities, facets), [entities, facets])

  const filteredItems = useFusedItems<T>({
    filterValue,
    items: useMemo(() => applyFacetFilters(entities, facets, facetFilters), [entities, facets, facetFilters]),
    keys: fusedKeys,
  })

  const safePage = clampPage(page, Math.ceil(filteredItems.length / rowsPerPage) || 1)

  const { headerColumns, items, pages } = useEntityDataTable({
    columns,
    data: filteredItems,
    onSortingChange: setSorting,
    page: safePage,
    rowsPerPage,
    sorting,
    visibleColumns,
  })

  return {
    entities,
    error,
    facetFilters,
    facetGroups,
    fetchNextPage,
    filterValue,
    filteredCount: filteredItems.length,
    handleClearAllFilters,
    handleClearFacets,
    handleRefetch: useCallback(() => {
      void refetch?.()
    }, [refetch]),
    handleSetFilterValue,
    handleSetVisibleColumns,
    handleToggleFacet,
    hasActiveFilters: filterValue.length > 0 || countActiveFacetValues(facetFilters) > 0,
    hasNextPage,
    headerColumns,
    isError,
    isFetchingNextPage,
    isLoading,
    items,
    onRowsPerPageChange,
    onSearchChange,
    page: safePage,
    pages,
    rowsPerPage,
    setCurrentEntity: useCallback(
      (entityId: string) => {
        setCurrentItemId(entityId)
        setCurrentItemType(entityType)
        setItemSheetOpen(true)
      },
      [setCurrentItemId, setItemSheetOpen, setCurrentItemType, entityType],
    ),
    setPage: useCallback<Dispatch<SetStateAction<number>>>(
      (value) => {
        setPage((current) => (typeof value === 'function' ? value(clampPage(current, pages)) : value))
      },
      [pages, setPage],
    ),
    totalItems: totalServerItems > 0 ? totalServerItems : entities.length,
    visibleColumns,
  }
}
