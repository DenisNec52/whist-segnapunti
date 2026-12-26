import { useEffect, useMemo, useState } from 'react'
import { viewOf } from '../core'
import { useGame } from '../store'
import { stopSharing } from '../sync'
import EditHand from './EditHand'
import Entry from './Entry'
import Share from './Share'
import Sheet from './Sheet'
import { Ranking, Title, winnerText } from './Summary'

/** Tiene acceso lo schermo durante la partita, dove il browser lo permette. */
function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined
    let stopped = false
    const request = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        lock = await navigator.wakeLock?.request('screen')
        if (stopped) await lock?.release()
      } catch {
        // Non disponibile (es. risparmio energetico): si gioca lo stesso.
      }
    }
    void request()
    document.addEventListener('visibilitychange', request)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [])
}

export default function Game() {
  const { act, quit, start } = useGame()
  const game = useGame((s) => s.game!)
  const view = useMemo(() => viewOf(game), [game])
  const [editing, setEditing] = useState<number | null>(null)
  useWakeLock()

  const close = () => {
    if (!view.over && !confirm('Chiudere la partita? I punti andranno persi.')) return
    stopSharing()
    quit()
  }

  return (
    <>
      <header className="mb-4 flex items-center justify-between gap-3">
        <Title game={game} view={view} />
        <div className="flex gap-2">
          <button className="btn-plain" onClick={() => act({ type: 'undo' })}
            disabled={game.hands.length === 0 && game.phase === 'bids'}>Indietro</button>
          <button className="btn-plain" onClick={close}>Nuova</button>
        </div>
      </header>

      <div className="grid items-start gap-4 lg:grid-cols-[22rem_1fr]">
        <div className="space-y-4">
          {view.over ? (
            <section className="panel p-4">
              <h2 className="font-pen text-2xl text-pen">{winnerText(game, view)}</h2>
              <button className="btn-main mt-3 w-full" onClick={() => start(game.players, game.settings)}>Rivincita</button>
            </section>
          ) : (
            <Entry key={`${game.hands.length}-${game.phase}`} game={game} view={view} />
          )}
          <Ranking game={game} view={view} />
          <Share />
        </div>
        <Sheet game={game} view={view} onEdit={setEditing} />
      </div>

      {editing !== null && (
        <EditHand game={game} cards={view.sequence[editing]} index={editing} onClose={() => setEditing(null)} />
      )}
    </>
  )
}
