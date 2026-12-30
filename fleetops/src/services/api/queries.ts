import { QueryClient, queryOptions, type QueryKey } from '@tanstack/react-query'
import { ApiError } from './client'
// One client per authenticated session. Dispose of it on identity or scope change.
export function createServerState() {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30000,
        retry: (count, error) =>
          count < 1 && error instanceof ApiError && (error.code === 'network' || error.status >= 500),
      },
      mutations: { retry: false },
    },
  })
  function read<T>(queryKey: QueryKey, load: (signal: AbortSignal) => Promise<T>) {
    return queryOptions({ queryKey, queryFn: ({ signal }) => load(signal) })
  }
  function write<T, R>(queryKey: QueryKey, mutationFn: (data: T) => Promise<R>) {
    return { mutationFn, retry: false as const, onSuccess: () => client.invalidateQueries({ queryKey }) }
  }
  return { client, read, write }
}
