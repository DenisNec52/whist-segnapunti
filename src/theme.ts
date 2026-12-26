// Tema chiaro, scuro o automatico (segue il dispositivo). La scelta resta qui.
import { useSyncExternalStore } from 'react'

export type ThemePref = 'auto' | 'light' | 'dark'
declare global {
  interface Window { WhistNative?: { setDark(dark: boolean): void; bottomInset(): number } }
}

const KEY = 'whist-tema'
const media = matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

export function getPref(): ThemePref {
  const saved = localStorage.getItem(KEY)
  return saved === 'light' || saved === 'dark' ? saved : 'auto'
}
export const isDark = () => (getPref() === 'auto' ? media.matches : getPref() === 'dark')

export function applyTheme() {
  const dark = isDark()
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#171e27' : '#ffffff')
  // Nell'app Android anche le icone della barra di stato devono restare leggibili.
  window.WhistNative?.setDark(dark)
  listeners.forEach((notify) => notify())
}

export function setPref(pref: ThemePref) {
  localStorage.setItem(KEY, pref)
  applyTheme()
}
media.addEventListener('change', applyTheme)

const subscribe = (notify: () => void) => {
  listeners.add(notify)
  return () => listeners.delete(notify)
}
export const usePref = () => useSyncExternalStore(subscribe, getPref)
export const useDark = () => useSyncExternalStore(subscribe, isDark)
