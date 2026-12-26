// Ponte tipizzato verso le regole in Rust (crates/core, compilate in WASM).
import init, * as wasm from './wasm/whist_wasm'

export const MIN_PLAYERS = 3
export const MAX_PLAYERS = 6
export const STREAKS = [5, 6, 7, 8] as const

export type Prize = 0 | 5 | 10
export interface Settings { prize: Prize; streak: number; onesCount: boolean }
export interface Hand { bids: number[]; tricks: number[] }
export type Draft = (number | null)[]

export interface Game {
  players: string[]
  settings: Settings
  hands: Hand[]
  phase: 'bids' | 'tricks'
  bids: Draft
  tricks: Draft
}

export type Action =
  | { type: 'setBid' | 'setTricks'; player: number; value: number }
  | { type: 'confirmBids' | 'confirmTricks' | 'undo' }
  | { type: 'editHand'; index: number; hand: Hand }

export interface Cell { points: number; prize: number; total: number }

export interface View {
  sequence: number[]
  over: boolean
  cards: number | null
  dealer: number | null
  order: number[]
  forbidden: number | null
  ready: boolean
  rows: Cell[][]
  totals: number[]
  ranking: { player: number; total: number; rank: number }[]
}

export const loadCore = () => init()

export const newGame = (players: string[], settings: Settings): Game =>
  JSON.parse(wasm.new_game(JSON.stringify(players), JSON.stringify(settings)))

export const applyAction = (game: Game, action: Action): Game =>
  JSON.parse(wasm.apply(JSON.stringify(game), JSON.stringify(action)))

export const viewOf = (game: Game): View => JSON.parse(wasm.view(JSON.stringify(game)))

export const tableInfo = (players: number): { sequence: number[]; lowestCard: string } =>
  JSON.parse(wasm.table_info(players))

export type Point = [x: number, y: number]
export interface Reading { digit: number; sure: boolean }

/** Cifra scritta a penna; `max` è il numero più alto che ha senso aspettarsi. */
export const readDigit = (strokes: Point[][], max: number): Reading | null =>
  JSON.parse(wasm.read_digit(JSON.stringify(strokes), max))

export const sum = (values: Draft) => values.reduce<number>((a, b) => a + (b ?? 0), 0)

/** Mano da provare in modifica: il messaggio d'errore del core, o null se va bene. */
export function editError(game: Game, index: number, hand: Hand): string | null {
  try {
    applyAction(game, { type: 'editHand', index, hand })
    return null
  } catch (e) {
    return errorText(e)
  }
}

export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))
