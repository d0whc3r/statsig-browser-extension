import { fetcher } from '@/src/lib/fetcher'
import { handleApiError } from '@/src/lib/utils'

/** Envelope that the Statsig Console API wraps around a single resource. */
export interface ApiResponse<DataType> {
  data: DataType
  message?: string
}

/** Runs an API request and rethrows a failure with a readable message, keeping the original as cause. */
export const withApiError = async <Result>(request: () => Promise<Result>): Promise<Result> => {
  try {
    return await request()
  } catch (error) {
    throw new Error(handleApiError(error), { cause: error })
  }
}

/** Fetches a resource and unwraps it from the `{ data }` envelope. */
export const fetchData = async <DataType>(path: string): Promise<DataType> => {
  const result = await withApiError(() => fetcher<ApiResponse<DataType>>(path))
  return result.data
}
