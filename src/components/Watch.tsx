import { useEffect, useMemo, useState } from 'react'
import { viewOf, type Game, type View } from '../core'
import { roomMissing, serverUrl, socketUrl } from '../server'
import ServerField from './ServerField'
import Sheet from './Sheet'
import { Ranking, Title, winnerText } from './Summary'

type Status = 'connecting' | 'online' | 'offline' | 'missing' | 'closed'

function useRoomFeed(code: string) {
  const [game, setGame] = useState<Game | null>(null)
  const [status, setStatus] = useState<Status>('connecting')

  useEffect(() => {
    let socket: WebSocket | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let delay = 1000
    let seen = false
    let done = false

    const connect = () => {
      clearTimeout(timer)
      const ws = new WebSocket(socketUrl(code))
      socket = ws
      ws.onmessage = (e) => {
        if (done || socket !== ws) return
        const message = JSON.parse(e.data)
        if (message.type === 'state') {
          seen = true
          delay = 1000
          setGame(message.game)
          setStatus('online')
        } else if (message.type === 'closed') {
          done = true
          setStatus('closed')
          ws.close()
        }
      }
      ws.onclose = async () => {
        if (done || socket !== ws) return
        const missing = await roomMissing(code).catch(() => false)
        if (done || socket !== ws) return
        // Una stanza già vista che sparisce torna quando chi segna si ricollega: si insiste.
        if (missing && !seen) {
          done = true
          return setStatus('missing')
        }
        setStatus('offline')
        timer = setTimeout(connect, delay)
        delay = Math.min(delay * 2, 15_000)
      }
    }

    const wake = () => {
      if (done || document.visibilityState !== 'visible' || socket?.readyState !== WebSocket.CLOSED) return
      delay = 1000
      connect()
    }

    if (serverUrl()) connect()
    window.addEventListener('online', wake)
    document.addEventListener('visibilitychange', wake)
    return () => {
      done = true
      clearTimeout(timer)
      socket?.close()
      window.removeEventListener('online', wake)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [code])

  return { game, status }
}

/** Dichiarazioni e prese della mano in corso, senza controlli. */
function Current({ game, view }: { game: Game; view: View }) {
  const bidding = game.phase === 'bids'
  return (
    <section className="panel p-4">
      <h2 className="text-lg font-semibold">{bidding ? 'Dichiarazioni' : 'Mano in gioco'}</h2>
      <ul className="mt-2 divide-y divide-grid">
        {view.order.map((p) => (
          <li key={p} className="flex min-h-11 items-center gap-2">
            <span className="min-w-0 flex-1 truncate font-medium">{game.players[p]}</span>
            {p === view.dealer && <span className="text-sm text-soft">dà le carte</span>}
            {!bidding && game.tricks[p] !== null && <span className="text-sm text-soft">prese {game.tricks[p]}</span>}
            <span className="w-8 text-right font-pen text-2xl text-pen">{game.bids[p] ?? '–'}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function Watch({ code, onLeave }: { code: string; onLeave: () => void }) {
  const { game, status } = useRoomFeed(code)
  const view = useMemo(() => (game ? viewOf(game) : null), [game])

  if (!game || !view)
    return (
      <div className="mx-auto max-w-md">
        <section className="panel p-4">
          <h1 className="font-pen text-2xl text-pen">Partita {code}</h1>
          <p role="status" className="my-3">
            {!serverUrl() ? "Imposta l'indirizzo del server, poi riapri la partita."
              : status === 'missing' ? 'Nessuna partita con questo codice. Controlla di averlo scritto bene, o chiedi un codice nuovo.'
              : status === 'closed' ? 'Chi segnava ha chiuso la partita.'
              : status === 'offline' ? 'Server non raggiungibile. Riprovo da solo tra poco.'
              : 'Mi collego…'}
          </p>
          {!serverUrl() && <ServerField />}
          <button className="btn-main w-full" onClick={onLeave}>Torna all'inizio</button>
        </section>
      </div>
    )

  return (
    <>
      <header className="mb-4 flex items-center justify-between gap-3">
        <Title game={game} view={view} />
        <button className="btn-plain" onClick={onLeave}>Esci</button>
      </header>
      <p role="status" className={`mb-4 text-sm ${status === 'online' ? 'text-soft' : 'text-miss'}`}>
        {status === 'online' ? `Segui la partita ${code} in tempo reale.`
          : status === 'closed' ? 'Chi segnava ha chiuso la partita. Questi sono gli ultimi punti.'
          : 'Collegamento perso: questi sono gli ultimi punti ricevuti. Riprovo da solo.'}
      </p>
      <div className="grid items-start gap-4 lg:grid-cols-[22rem_1fr]">
        <div className="space-y-4">
          {view.over ? (
            <section className="panel p-4">
              <h2 className="font-pen text-2xl text-pen">{winnerText(game, view)}</h2>
            </section>
          ) : <Current game={game} view={view} />}
          <Ranking game={game} view={view} />
        </div>
        <Sheet game={game} view={view} />
      </div>
    </>
  )
}
