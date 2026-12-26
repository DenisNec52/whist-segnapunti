// Indirizzo e chiamate del server delle stanze.
import type { Game } from './core'

const KEY = 'whist-server'
export const inApp = '__TAURI_INTERNALS__' in window
const built = (import.meta.env.VITE_SERVER_URL ?? '').trim().replace(/\/+$/, '')

/** Indirizzo ripulito, oppure null se non è un http/https valido. */
export function parseServer(text: string): string | null {
  try {
    const url = new URL(text.trim())
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return url.origin
  } catch {
    return null
  }
}

/** Senza indirizzo: stringa vuota (nell'app Android va prima impostato). */
export function serverUrl(): string {
  if (inApp) return localStorage.getItem(KEY) || built
  return built || location.origin
}
export const saveServer = (url: string) => localStorage.setItem(KEY, url)

export const socketUrl = (code: string) =>
  `${serverUrl().replace(/^http/, 'ws')}/api/rooms/${encodeURIComponent(code)}/ws`

// Sito pubblico (Vercel) collegato al server predefinito.
const site = (import.meta.env.VITE_WEB_URL ?? '').trim().replace(/\/+$/, '')

/** Sul web il link porta a questa pagina; dall'app al sito pubblico, o al server scelto a mano (es. in casa). */
export const shareLink = (code: string) => {
  const base = !inApp ? location.origin : site && serverUrl() === built ? site : serverUrl()
  return `${base}/?stanza=${encodeURIComponent(code)}`
}

export const cleanCode = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5)

const call = (path: string, init: RequestInit = {}) =>
  fetch(`${serverUrl()}/api/rooms${path}`, { ...init, signal: AbortSignal.timeout(20_000) })

const json = { 'Content-Type': 'application/json' }

export interface Credentials { code: string; token: string }

export async function createRoom(rev: number, game: Game): Promise<Credentials> {
  const res = await call('', { method: 'POST', headers: json, body: JSON.stringify({ rev, game }) })
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'Il server non ha risposto come previsto.')
  return res.json()
}

export const putRoom = async (room: Credentials, rev: number, game: Game) =>
  (await call(`/${room.code}`, {
    method: 'PUT',
    headers: { ...json, Authorization: `Bearer ${room.token}` },
    body: JSON.stringify({ rev, game }),
  })).status

export const deleteRoom = (room: Credentials) =>
  call(`/${room.code}`, { method: 'DELETE', keepalive: true, headers: { Authorization: `Bearer ${room.token}` } })

/** Il browser nasconde il 404 di un WebSocket: lo si legge con una normale GET. */
export const roomMissing = async (code: string) =>
  (await call(`/${encodeURIComponent(code)}/ws`)).status === 404
