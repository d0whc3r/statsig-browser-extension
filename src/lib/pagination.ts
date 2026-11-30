import { withApiError } from '@/src/lib/api'
import { fetcher } from '@/src/lib/fetcher'

/** Pagination metadata returned by the Statsig Console API list endpoints. */
export interface PaginatedResponse<Item> {
  data: Item[]
  pagination: {
    itemsPerPage: number
    nextPage: string | null
    pageNumber: number
    previousPage: string | null
    totalItems?: number
  }
}

/** The API's nextPage marker is authoritative; totalItems may be omitted. */
export const getNextPageParam = <Item>(lastPage: PaginatedResponse<Item>): number | null =>
  lastPage.pagination?.nextPage ? lastPage.pagination.pageNumber + 1 : null

/** Fetches one page of a Statsig Console API list endpoint. */
export const fetchPage = <Item>(path: string, limit: number, page: number): Promise<PaginatedResponse<Item>> =>
  withApiError(() => fetcher<PaginatedResponse<Item>>(`${path}?limit=${limit}&page=${page}`))
