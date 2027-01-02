import type { Db } from '../../domain'
export type Snapshot = { revision: number; db: Db }
export function databaseName(id: string) {
  if (!/^[a-z0-9-]{1,60}$/.test(id)) throw Error('Invalid tenant key')
  return 'fleetops.company.' + id
}
export async function database(id: string) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(databaseName(id), 1)
    req.onupgradeneeded = () => req.result.createObjectStore('records')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
export async function snapshot(
  id: string,
  change?: (previous: Snapshot | undefined) => Snapshot,
  key = 'live',
) {
  const connection = await database(id)
  try {
    return await new Promise<Snapshot | undefined>((resolve, reject) => {
      const tx = connection.transaction('records', change ? 'readwrite' : 'readonly')
      const store = tx.objectStore('records')
      const read = store.get(key)
      let value: Snapshot | undefined
      tx.oncomplete = () => resolve(value)
      tx.onabort = () => reject(tx.error || Error('Storage transaction cancelled'))
      read.onsuccess = () => {
        try {
          value = read.result
          if (change) {
            value = change(value)
            store.put(value, key)
          }
        } catch (e) {
          tx.abort()
          reject(e)
        }
      }
    })
  } finally {
    connection.close()
  }
}
// Only discard a superseded key or an unpublished stage. New keys are never reused.
export async function discardSnapshot(id: string, key: string) {
  const connection = await database(id)
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = connection.transaction('records', 'readwrite')
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
      tx.objectStore('records').delete(key)
    })
  } finally {
    connection.close()
  }
}
export const directoryKey = 'fleetops.platform.v1'
export function readDirectory() {
  return localStorage.getItem(directoryKey)
}
export function saveDirectory(raw: string, expected: string | null) {
  if (readDirectory() !== expected) throw Error('Directory changed. Reload before editing.')
  localStorage.setItem(directoryKey, raw)
}
export function remember(value?: string) {
  if (value !== undefined) {
    sessionStorage.removeItem('board-project')
    sessionStorage.removeItem('board-month')
    sessionStorage.setItem('fleetops.active', value)
  }
  return sessionStorage.getItem('fleetops.active') || ''
}

export function exportStamp(
  id: string,
  value?: { time: string; fingerprint: string; verified: boolean },
): typeof value {
  const key = 'fleetops.export.' + id
  if (value) localStorage.setItem(key, JSON.stringify(value))
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') || undefined
  } catch {
    return undefined
  }
}
