import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { applyAction, newGame, viewOf, type Action, type Game, type Settings } from './core'

interface State {
  started: boolean
  /** Ultima partita; resta anche dopo la chiusura, per riproporre nomi e regole. */
  game: Game | null
  start: (players: string[], settings: Settings) => void
  act: (action: Action) => void
  quit: () => void
}

export const useGame = create<State>()(
  persist(
    (set, get) => ({
      started: false,
      game: null,
      start: (players, settings) => set({ started: true, game: newGame(players, settings) }),
      act: (action) => {
        const { game } = get()
        if (!game) return
        try {
          set({ game: applyAction(game, action) })
        } catch (e) {
          // I controlli della UI lo impediscono già: la partita resta com'era.
          console.warn(e)
        }
      },
      quit: () => set({ started: false }),
    }),
    {
      name: 'whist-segnapunti',
      version: 4,
      // Il controllo del salvataggio usa il core: main.tsx lo carica a WASM pronto.
      skipHydration: true,
      partialize: ({ started, game }) => ({ started, game }),
      // Un salvataggio rovinato non deve bloccare l'avvio: si torna alla schermata iniziale.
      merge: (saved, current) => {
        const state = { ...current, ...(saved as Partial<State>) }
        if (!state.started) return state
        try {
          if (state.game) viewOf(state.game)
          return { ...state, started: state.game !== null }
        } catch (e) {
          console.error('Partita salvata non leggibile', e)
          return { ...state, started: false, game: null }
        }
      },
      // v1: serie fissa a 5. v2: i campi della partita erano sciolti nello stato.
      // v3: si proponeva 8, ma la regola è 6 più 1. Le partite in corso non cambiano.
      migrate: (old, version) => {
        if (version >= 3) {
          const { started, game } = old as State
          if (started || game?.settings.streak !== 8) return old as State
          return { started, game: { ...game, settings: { ...game.settings, streak: 7 } } } as State
        }
        const { started, players, settings, hands, phase, bids, tricks } = old as Game & { started: boolean }
        const streak = version >= 2 ? settings.streak : started ? 5 : 7
        const blank = players.map(() => null)
        return {
          started,
          game: {
            players, hands, phase, settings: { ...settings, streak },
            bids: bids.length ? bids : blank, tricks: tricks.length ? tricks : blank,
          },
        } as State
      },
    },
  ),
)
