// Pagina corrente nell'hash: così il tasto indietro del telefono funziona.
import { useSyncExternalStore } from 'react'

export const PAGES = ['partita', 'punti', 'condividi', 'segui', 'impostazioni'] as const
export type Page = (typeof PAGES)[number]

const read = (): Page => {
  const page = PAGES.find((p) => location.hash === `#/${p}`)
  return page ?? (new URLSearchParams(location.search).has('stanza') ? 'segui' : 'partita')
}
const subscribe = (notify: () => void) => {
  window.addEventListener('hashchange', notify)
  return () => window.removeEventListener('hashchange', notify)
}
export const usePage = () => useSyncExternalStore(subscribe, read)
