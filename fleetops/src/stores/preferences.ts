import { create } from 'zustand'
import { preference } from '../services/storage/preferences'
type Settings = {
  lang: string
  low: boolean
  setLang: (value: string) => void
  setLow: (value: boolean) => void
}
export const usePreferences = create<Settings>((set) => ({
  lang: preference.getItem('driver-lang') || 'English',
  low: preference.getItem('low-data') === '1',
  setLang(lang) {
    preference.setItem('driver-lang', lang)
    set({ lang })
  },
  setLow(low) {
    preference.setItem('low-data', low ? '1' : '0')
    set({ low })
  },
}))
