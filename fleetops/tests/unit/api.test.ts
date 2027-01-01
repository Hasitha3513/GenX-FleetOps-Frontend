// @vitest-environment node
import { test, expect, vi } from 'vitest'
import { z } from 'zod'
import { apiClient, ApiError } from '../../src/services/api/client'
import { createServerState } from '../../src/services/api/queries'
import { environment } from '../../src/app/config/environment'
const base = 'https://example.invalid/v1'
const result = z.object({ id: z.string() })
test('live never silently falls back to sample records', () => {
  expect(environment({}).mode).toBe('preview')
  expect(environment({ VITE_FLEETOPS_MODE: 'preview' }).mode).toBe('preview')
  for (const mode of [undefined, 'preview']) {
    expect(() => environment({ VITE_FLEETOPS_MODE: mode, VITE_FLEETOPS_API_URL: base })).toThrow()
  }
  for (const mode of ['live', 'unknown'])
    expect(() => environment({ VITE_FLEETOPS_MODE: mode })).toThrow()
  expect(() => apiClient({ base: 'http://insecure.invalid' })).toThrow()
  expect(environment({ VITE_FLEETOPS_MODE: 'live', VITE_FLEETOPS_API_URL: base }).mode).toBe('live')
})
test('cancelable, scoped, schema checked requests', async () => {
  const controller = new AbortController()
  const transport = vi.fn(async (_url: RequestInfo | URL, _options?: RequestInit) =>
    Response.json({ id: 'ok' }),
  )
  const api = apiClient({ base, transport, token: () => 'test-only' })
  await expect(api.get('../escape', result)).rejects.toThrow(ApiError)
  expect(transport).not.toHaveBeenCalled()
  await expect(api.get('projects/1', result, controller.signal)).resolves.toEqual({ id: 'ok' })
  const [url, options] = transport.mock.calls[0]
  expect(String(url)).toBe(base + '/projects/1')
  expect(options?.cache).toBe('no-store')
  expect(options?.signal).toBe(controller.signal)
  expect(new Headers(options?.headers).get('authorization')).toBe('Bearer test-only')
  await api.post('projects', result, { id: 'p' }, result)
  expect(transport.mock.calls[1][1]).toMatchObject({ method: 'POST', body: '{"id":"p"}' })
  expect(() => api.post('projects', z.number().positive(), -1, result)).toThrow(ApiError)
  await expect(api.get('projects', z.number())).rejects.toMatchObject({ code: 'contract' })
})
test('401 invokes expiration hook and never exposes response bodies', async () => {
  const onExpired = vi.fn()
  const api = apiClient({
    base,
    onExpired,
    transport: async () => new Response('private', { status: 401 }),
  })
  await expect(api.get('projects', result)).rejects.toMatchObject({ message: 'Request failed (401)' })
  expect(onExpired).toHaveBeenCalledOnce()
})
test('abort propagates, no write retries, invalidation refreshes stale reads', async () => {
  const c = new AbortController()
  c.abort()
  const api = apiClient({
    base,
    transport: async (_, init) => {
      init!.signal!.throwIfAborted()
      return Response.json({})
    },
  })
  await expect(api.get('projects', result, c.signal)).rejects.toMatchObject({ name: 'AbortError' })
  const { client, read, write } = createServerState()
  const fn = vi.fn(async () => 1)
  const query = read(['scope', 'projects'], fn)
  await client.fetchQuery(query)
  await client.fetchQuery(query)
  expect(fn).toHaveBeenCalledOnce()
  const update = write(['scope'], async () => true)
  expect(update.retry).toBe(false)
  await update.onSuccess()
  await client.fetchQuery(query)
  expect(fn).toHaveBeenCalledTimes(2)
  client.clear()
})
