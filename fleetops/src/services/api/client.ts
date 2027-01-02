import { z } from 'zod'
export class ApiError extends Error {
  constructor(
    public readonly code: 'config' | 'contract' | 'http' | 'network',
    public readonly status = 0,
  ) {
    super(code === 'http' ? 'Request failed (' + status + ')' : 'API ' + code + ' error')
  }
}
type Config = {
  base: string
  tokenHeader?: 'Authorization' | 'X-Session-Token'
  token?: () => string | undefined
  onExpired?: () => void
  transport?: typeof fetch
  month?: string
  requestId?: string
}
export function apiClient({
  base,
  tokenHeader = 'Authorization',
  token,
  onExpired,
  transport = fetch,
  month,
  requestId,
}: Config) {
  let root: URL
  try {
    root = new URL(base.endsWith('/') ? base : base + '/')
  } catch {
    throw new ApiError('config')
  }
  if (
    root.username ||
    root.password ||
    root.search ||
    root.hash ||
    !(
      root.protocol === 'https:' ||
      (root.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(root.hostname))
    )
  )
    throw new ApiError('config')
  async function request<R>(
    path: string,
    response: z.ZodType<R>,
    signal?: AbortSignal,
    body?: string,
    method = body === undefined ? 'GET' : 'POST',
  ): Promise<R> {
    if (!/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(path)) throw new ApiError('config')
    const headers = new Headers({ Accept: 'application/json' })
    if (requestId && method === 'POST')
      headers.set('Idempotency-Key', z.string().uuid().parse(requestId))
    const url = new URL(path, root)
    if (month) url.searchParams.set('month', month)
    const bearer = token?.()
    if (bearer) headers.set(tokenHeader, tokenHeader === 'Authorization' ? 'Bearer ' + bearer : bearer)
    if (body !== undefined) headers.set('Content-Type', 'application/json')
    let res: Response
    try {
      res = await transport(url, {
        method,
        signal,
        headers,
        body,
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
      })
    } catch (error) {
      if (signal?.aborted) throw error
      throw new ApiError('network')
    }
    if (!res.ok) {
      if (res.status === 401) onExpired?.()
      throw new ApiError('http', res.status)
    }
    let raw: unknown
    try {
      const text = await res.text()
      raw = text ? JSON.parse(text) : undefined
    } catch (error) {
      if (signal?.aborted) throw error
      throw new ApiError('contract')
    }
    const result = response.safeParse(raw)
    if (!result.success) throw new ApiError('contract')
    return result.data
  }
  return {
    get: requestGet,
    remove(path: string) {
      return request(path, z.void(), undefined, undefined, 'DELETE')
    },
    post<B, R>(
      path: string,
      schema: z.ZodType<B>,
      body: B,
      response: z.ZodType<R>,
      signal?: AbortSignal,
    ) {
      const result = schema.safeParse(body)
      if (!result.success) throw new ApiError('contract')
      const json = JSON.stringify(result.data)
      if (json === undefined) throw new ApiError('contract')
      return request(path, response, signal, json)
    },
  }
  function requestGet<R>(path: string, response: z.ZodType<R>, signal?: AbortSignal) {
    return request(path, response, signal)
  }
}
