// Ponte con Updater.kt: esiste solo nell'app Android.
import { useSyncExternalStore } from 'react'

export interface UpdateState {
  status: 'none' | 'available' | 'downloading' | 'ready' | 'installing' | 'error'
  checking: boolean
  /** Versione nuova trovata, se c'è. */
  version: string
  current: string
}
declare global {
  interface Window {
    WhistUpdater?: { state(): string; check(): void; install(): void; installInBackground(): void }
  }
}

const native = window.WhistUpdater
// Stringa: useSyncExternalStore vuole un valore che non cambi da solo.
const read = () => native?.state() ?? ''
const subscribe = (notify: () => void) => {
  window.addEventListener('whist-update', notify)
  return () => window.removeEventListener('whist-update', notify)
}

let idle = false
/** A partita ferma ci si può aggiornare mentre l'app è in background. */
export const setIdle = (value: boolean) => { idle = value }

export function startUpdates() {
  if (!native) return
  native.check()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') native.check()
    else if (idle) native.installInBackground()
  })
}

export function useUpdate() {
  const raw = useSyncExternalStore(subscribe, read)
  return {
    state: raw ? (JSON.parse(raw) as UpdateState) : null,
    check: () => native?.check(),
    install: () => native?.install(),
  }
}
