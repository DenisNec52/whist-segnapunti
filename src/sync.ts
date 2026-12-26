// Invio della partita locale alla stanza. Il telefono di chi segna è la fonte
// di verità: si manda sempre l'ultimo stato intero, finché il server lo accetta.
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { errorText } from './core'
import { createRoom, deleteRoom, putRoom, type Credentials } from './server'
import { useGame } from './store'

interface Room {
  room: Credentials | null
  rev: number
  status: 'sending' | 'online' | 'offline'
  /** Il codice è cambiato perché quello vecchio non era più nostro. */
  renewed: boolean
}

export const useRoom = create<Room>()(
  persist((): Room => ({ room: null, rev: 0, status: 'sending', renewed: false }), {
    name: 'whist-stanza',
    version: 1,
    partialize: ({ room, rev }) => ({ room, rev }) as Room,
  }),
)

let dirty = false
let busy = false
let delay = 0
let timer: ReturnType<typeof setTimeout> | undefined

async function push() {
  clearTimeout(timer)
  if (busy) return
  busy = true
  try {
    while (dirty) {
      const { room, rev } = useRoom.getState()
      const { game } = useGame.getState()
      if (!room || !game) break
      dirty = false
      try {
        const status = await putRoom(room, rev, game)
        // Nel frattempo la condivisione può essere stata interrotta.
        if (useRoom.getState().room !== room) continue
        if (status === 403) {
          const fresh = await createRoom(rev, game)
          if (useRoom.getState().room !== room) {
            void deleteRoom(fresh).catch(() => {})
            continue
          }
          useRoom.setState({ room: fresh, renewed: true })
        } else if (status < 200 || status > 299) throw new Error(`HTTP ${status}`)
        delay = 0
        useRoom.setState({ status: 'online' })
      } catch {
        if (useRoom.getState().room !== room) continue
        dirty = true
        useRoom.setState({ status: 'offline' })
        delay = Math.min(delay ? delay * 2 : 1000, 30_000)
        timer = setTimeout(push, delay)
        break
      }
    }
  } finally {
    busy = false
  }
}

function retryNow() {
  if (!useRoom.getState().room) return
  dirty = true
  delay = 0
  void push()
}

export async function share() {
  const { game } = useGame.getState()
  if (!game) return
  const rev = useRoom.getState().rev + 1
  const room = await createRoom(rev, game).catch((e: unknown) => {
    // fetch fallisce con TypeError (rete) o TimeoutError: messaggi in inglese, poco utili.
    const network = e instanceof TypeError || (e instanceof DOMException && e.name === 'TimeoutError')
    throw new Error(network ? 'Server non raggiungibile. Controlla la connessione e riprova.' : errorText(e))
  })
  if (!useGame.getState().started) {
    void deleteRoom(room).catch(() => {})
    return
  }
  useRoom.setState({ room, rev, status: 'online', renewed: false })
  // La partita può essere andata avanti durante la richiesta.
  if (useGame.getState().game !== game) {
    useRoom.setState({ rev: rev + 1 })
    retryNow()
  }
}

export function stopSharing() {
  const { room } = useRoom.getState()
  clearTimeout(timer)
  dirty = false
  delay = 0
  useRoom.setState({ room: null, renewed: false })
  if (room) void deleteRoom(room).catch(() => {}) // offline: la stanza scade da sola
}

export function startSync() {
  useGame.subscribe((now, before) => {
    if (now.game === before.game || !useRoom.getState().room) return
    useRoom.setState((s) => ({ rev: s.rev + 1 }))
    dirty = true
    void push()
  })
  window.addEventListener('online', retryNow)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') retryNow()
  })
  // Se il server si riavvia mentre nessuno segna, un invio periodico ricrea la stanza.
  setInterval(() => {
    if (document.visibilityState === 'visible' && useRoom.getState().status === 'online') retryNow()
  }, 30_000)
  retryNow()
}
