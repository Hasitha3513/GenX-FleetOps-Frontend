type Preference = 'driver-lang' | 'low-data' | 'fleetops-mode'
type SessionKey = 'fleetops-actor' | 'board-month' | 'board-project'
export const preference = {
  getItem: (key: Preference) => localStorage.getItem(key),
  setItem: (key: Preference, value: string) => localStorage.setItem(key, value),
}
export const session = {
  getItem: (key: SessionKey) => sessionStorage.getItem(key),
  setItem: (key: SessionKey, value: string) => sessionStorage.setItem(key, value),
  removeItem: (key: SessionKey) => sessionStorage.removeItem(key),
}
