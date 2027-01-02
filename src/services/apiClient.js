const API_BASE = (import.meta.env.VITE_API_BASE || '').trim().replace(/\/+$/, '');
const responseCache = new Map();
const inflightRequests = new Map();

const MAX_CACHED_READS = 100;
const unauthorizedListeners = new Set();

export function onUnauthorized(listener) {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

export function clearApiCache() {
  responseCache.clear();
  inflightRequests.clear();
}

function remember(key, payload, ttl, tags) {
  if (!ttl) return;
  const now = Date.now();
  for (const [id, entry] of responseCache) {
    if (entry.expiresAt <= now) responseCache.delete(id);
  }
  if (responseCache.size >= MAX_CACHED_READS) responseCache.delete(responseCache.keys().next().value);
  responseCache.set(key, { payload, expiresAt: now + ttl, tags });
}

const TTL_RULES = [
  { prefix: '/api/v1/enums/', ttlMs: 10 * 60 * 1000 },
  { prefix: '/api/v1/organizations/dropdowns/', ttlMs: 5 * 60 * 1000 },
  { prefix: '/api/v1/organizations/', ttlMs: 20 * 1000 },
];

const DEFAULT_GET_TTL_MS = 15 * 1000;
const GET_TIMEOUT_MS = 30 * 1000;

function clonePayload(payload) {
  if (payload == null) return payload;
  if (typeof structuredClone === 'function') return structuredClone(payload);
  return JSON.parse(JSON.stringify(payload));
}

function resolveTtlMs(path, customTtlMs) {
  if (Number.isFinite(customTtlMs) && customTtlMs >= 0) return customTtlMs;
  const matched = TTL_RULES.find((rule) => path.startsWith(rule.prefix));
  return matched ? matched.ttlMs : DEFAULT_GET_TTL_MS;
}

function cacheTagsForPath(path) {
  if (!path.startsWith('/api/')) return ['api'];
  if (path.startsWith('/api/v1/organizations/')) return ['organizations'];
  if (path.startsWith('/api/v1/enums/')) return ['enums'];
  if (path.startsWith('/api/v1/dashboard')) return ['dashboard'];
  // HR, access, supplier and vehicle lookups can depend on one another.
  if (path === '/api/v1/auth/ping') return [];
  return ['api'];
}

function invalidateCacheByTags(tags) {
  if (!Array.isArray(tags) || tags.length === 0) return;
  // Detach older reads so a late response cannot fill the cache after a write.
  for (const cache of [responseCache, inflightRequests]) {
    for (const [key, value] of cache) {
      if (value.tags.some((tag) => tags.includes(tag))) cache.delete(key);
    }
  }
}

function buildQuery(params = {}) {
  const sp = new URLSearchParams();
  Object.entries(params)
    .sort(([a], [b]) => a.localeCompare(b))
    .forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== '') sp.append(k, v);
    });
  const q = sp.toString();
  return q ? `?${q}` : '';
}

async function send(path, { method, token, body }) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['X-Session-Token'] = token;
  const response = await fetch(API_BASE + path, {
    method, headers,
    cache: token ? 'no-store' : 'default',
    signal: method === 'GET' ? AbortSignal.timeout?.(GET_TIMEOUT_MS) : undefined,
    body: body == null ? undefined : JSON.stringify(body),
  });
  if (response.status === 401 && token) {
    for (const listener of unauthorizedListeners) listener(token);
  }
  return response;
}

export async function exportExcel(path, token, params, fallback) {
  const response = await send(path + buildQuery(params), { method: 'GET', token });
  if (!response.ok || response.status === 204 || /text\/html|application\/json/i.test(response.headers.get('content-type') || '')) {
    throw new Error(`Export failed (${response.status}).`);
  }
  const disposition = response.headers.get('content-disposition') || '';
  const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  let filename = disposition.match(/filename="?([^";]+)/i)?.[1];
  if (encoded) {
    try { filename = decodeURIComponent(encoded); } catch { /* Keep plain filename. */ }
  }
  if (!filename || /[\\/]/.test(filename) || !/\.xlsx$/i.test(filename)) filename = fallback;
  return { blob: await response.blob(), filename };
}

export async function apiFetch(path, { method = 'GET', token, body, params, cacheTtlMs, skipCache = false } = {}) {
  const upperMethod = method.toUpperCase();
  const requestPath = `${path}${buildQuery(params)}`;
  const cacheKey = JSON.stringify([token || '', requestPath]);
  const tags = cacheTagsForPath(path);

  const cacheable = upperMethod === 'GET' && !skipCache && cacheTtlMs !== 0;
  if (cacheable) {
    const cached = responseCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      responseCache.delete(cacheKey);
      responseCache.set(cacheKey, cached);
      return clonePayload(cached.payload);
    }
    if (cached) responseCache.delete(cacheKey);
    const inFlight = inflightRequests.get(cacheKey);
    if (inFlight) return clonePayload(await inFlight.promise);
  }

  const fetchPromise = (async () => {
    const res = await send(requestPath, { method: upperMethod, token, body });
    if (res.ok && upperMethod !== 'GET') invalidateCacheByTags(tags);
    if (res.status === 204) return null;

    const contentType = res.headers.get('content-type') || '';
    if (res.ok && /^(text\/html|application\/xhtml\+xml)\b/i.test(contentType)) {
      throw new Error('Unexpected web page from the API. Check the connection and API routing.');
    }
    const json = /application\/(?:[\w.-]+\+)?json/i.test(contentType);
    const payload = json ? await res.json() : await res.text();
    if (!res.ok) {
      const detail = json ? payload?.message : payload;
      const safe = typeof detail === 'string' && detail.length <= 300 && !/<[^>]+>|[\r\n]/.test(detail);
      if (res.status >= 500) throw new Error(`Server error (${res.status})` + (json && safe ? ': ' + detail : ''));
      throw new Error(safe && detail ? detail : `Request failed (${res.status})`);
    }

    // Never retain sensitive account records or superseded requests.
    if (cacheable && inflightRequests.get(cacheKey)?.promise === fetchPromise
        && !/^\/api\/v1\/(auth\/|access\/(app-users|user-sessions|user-histories|login-histories)(\/|$))/.test(path)
        && !/no-store/i.test(res.headers.get('cache-control') || '')) {
      remember(cacheKey, payload, resolveTtlMs(path, cacheTtlMs), tags);
    }

    return payload;
  })();

  if (cacheable) inflightRequests.set(cacheKey, { tags, promise: fetchPromise });
  try {
    const result = await fetchPromise;
    return cacheable ? clonePayload(result) : result;
  } finally {
    if (cacheable && inflightRequests.get(cacheKey)?.promise === fetchPromise) inflightRequests.delete(cacheKey);
  }
}
