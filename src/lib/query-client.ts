import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'

import { describeError, devLog, redactConsoleKeys } from '@/src/lib/debug'

const ONE_SECOND_IN_MS = 1000
const ONE_MINUTE_IN_SECONDS = 60
const ONE_MINUTE_IN_MS = ONE_SECOND_IN_MS * ONE_MINUTE_IN_SECONDS

const GC_TIME_MINUTES = 10
const STALE_TIME_MINUTES = 5

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      gcTime: GC_TIME_MINUTES * ONE_MINUTE_IN_MS,
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: STALE_TIME_MINUTES * ONE_MINUTE_IN_MS,
    },
  },
  // Every error the UI shows passes here; in development log its full cause chain.
  mutationCache: new MutationCache({
    onError: (error) => {
      devLog('mutation', `failed: ${redactConsoleKeys(error.message)}`, describeError(error))
    },
  }),
  queryCache: new QueryCache({
    onError: (error, query) => {
      devLog('query', `failed: ${redactConsoleKeys(error.message)}`, {
        errors: describeError(error),
        key: query.queryKey,
      })
    },
  }),
})
