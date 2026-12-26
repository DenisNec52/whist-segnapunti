// Scrittura a penna: accesa a mano oppure da sola, appena si usa una penna.
import { useSyncExternalStore } from 'react'

export type PenPref = 'auto' | 'on' | 'off'

const KEY = 'whist-penna'
const SEEN = 'whist-penna-vista'
const listeners = new Set<() => void>()
const changed = () => listeners.forEach((notify) => notify())

export function getPenPref(): PenPref {
  const saved = localStorage.getItem(KEY)
  return saved === 'on' || saved === 'off' ? saved : 'auto'
}
export function setPenPref(pref: PenPref) {
  localStorage.setItem(KEY, pref)
  changed()
}

/** Vero se qui è già stata usata una penna: da allora le dita non scrivono più. */
export const penSeen = () => localStorage.getItem(SEEN) !== null

function spot(e: PointerEvent) {
  if (e.pointerType !== 'pen' || penSeen()) return
  localStorage.setItem(SEEN, '1')
  changed()
}
// "over" arriva già quando la penna si avvicina allo schermo.
window.addEventListener('pointerover', spot, true)
window.addEventListener('pointerdown', spot, true)

const subscribe = (notify: () => void) => {
  listeners.add(notify)
  return () => listeners.delete(notify)
}
export const usePenPref = () => useSyncExternalStore(subscribe, getPenPref)
export const usePen = () =>
  useSyncExternalStore(subscribe, () => getPenPref() === 'on' || (getPenPref() === 'auto' && penSeen()))
