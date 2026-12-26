import { useState } from 'react'
import { sum, type Game, type Reading, type View } from '../core'
import { usePen } from '../pen'
import { useGame } from '../store'
import WriteBox from './WriteBox'

/** Inserimento della mano in corso: prima le dichiarazioni, poi le prese. */
export default function Entry({ game, view }: { game: Game; view: View }) {
  const act = useGame((s) => s.act)
  const { players, phase, bids, tricks } = game
  const { dealer, order, ready } = view
  const cards = view.cards ?? 0
  const [picked, setPicked] = useState<number | null>(null)
  const [note, setNote] = useState('')
  const pen = usePen()

  const bidding = phase === 'bids'
  const values = bidding ? bids : tricks

  const active = picked ?? order.find((p) => values[p] === null) ?? null
  const banned = bidding && active === dealer ? view.forbidden : null
  const total = sum(values)

  const pick = (player: number | null) => {
    setPicked(player)
    setNote('')
  }
  const enter = (player: number, value: number) => {
    act({ type: bidding ? 'setBid' : 'setTricks', player, value })
    pick(null)
  }
  /** Numero scritto nella casella di un giocatore: se non va bene resta da scegliere. */
  const written = (player: number, reading: Reading | null) => {
    const refuse = (text: string) => { setPicked(player); setNote(text) }
    const name = players[player]
    if (!reading?.sure) return refuse(`Non ho capito il numero di ${name}: riscrivilo o toccalo qui sotto.`)
    const { digit } = reading
    if (digit > cards) return refuse(`Per ${name} ho letto ${digit}, ma ${cards === 1 ? "c'è 1 carta" : `le carte sono ${cards}`}.`)
    if (player === dealer && digit === view.forbidden) return refuse(`${name} non può dire ${digit}: la somma farebbe ${cards}.`)
    enter(player, digit)
  }

  let status: string
  if (bidding) {
    const diff = total - cards
    status = ready
      ? `Dichiarate ${total} su ${cards}: ${diff > 0 ? `${diff} di troppo` : `${-diff} in meno`}`
      : `Dichiarate finora: ${total} su ${cards}`
  } else {
    status = ready || total < cards || values.includes(null)
      ? `Prese assegnate: ${total} su ${cards}`
      : `Le prese sono ${total} ma le carte sono ${cards}: correggi un giocatore`
    if (!ready && !values.includes(null) && total < cards)
      status = `Mancano ${cards - total} prese: correggi un giocatore`
  }

  return (
    <section className="panel p-4 sm:p-5">
      <h2 className="font-semibold">{bidding ? 'Dichiarazioni' : 'Prese fatte'}</h2>

      <ul className="my-3 divide-y divide-line">
        {order.map((p) => (
          <li key={p} className={pen ? 'flex items-center gap-3 py-2' : ''}>
            <button onClick={() => pick(p)} aria-current={p === active || undefined}
              className={`flex min-h-12 w-full min-w-0 items-center gap-2 rounded px-2 text-left ${p === active ? 'bg-accent-soft' : ''}`}>
              <span className="min-w-0 flex-1 truncate font-medium">{players[p]}</span>
              {p === dealer && <span className="text-sm text-muted">dà le carte</span>}
              {!bidding && <span className="text-sm text-muted">dichiarate {bids[p]}</span>}
              <span className={`${pen ? 'sr-only' : ''} w-8 text-right text-lg font-semibold tabular-nums ${!bidding && tricks[p] !== null && tricks[p] !== bids[p] ? 'text-bad' : 'text-accent'}`}>
                {values[p] ?? '–'}
              </span>
            </button>
            {pen && <WriteBox value={values[p]} max={cards} bad={!bidding && tricks[p] !== null && tricks[p] !== bids[p]}
              onTap={() => pick(p)} onRead={(reading) => written(p, reading)} />}
          </li>
        ))}
      </ul>

      <p role="status" className="text-sm text-bad">{note}</p>
      {active !== null && (
        <div>
          <p className="mb-2 font-medium">
            {bidding ? `Quante ne dichiara ${players[active]}?` : `Quante ne ha prese ${players[active]}?`}
          </p>
          <div className="grid grid-cols-5 gap-2">
            {Array.from({ length: cards + 1 }, (_, v) => (
              <button key={v} disabled={v === banned} onClick={() => enter(active, v)}
                className={`${values[active] === v ? 'btn-main' : 'btn-plain'} px-0 text-base ${v === banned ? 'line-through' : ''}`}>
                {v}
              </button>
            ))}
          </div>
          {banned !== null && banned <= cards && (
            <p className="mt-2 text-sm text-muted">
              {players[active!]} non può dire {banned}: la somma farebbe {cards}.
            </p>
          )}
        </div>
      )}

      <p aria-live="polite" className="mt-4 text-sm text-muted">{status}</p>
      <button disabled={!ready} className="btn-main mt-2 w-full"
        onClick={() => { pick(null); act({ type: bidding ? 'confirmBids' : 'confirmTricks' }) }}>
        {bidding ? 'Conferma le dichiarazioni' : 'Registra la mano'}
      </button>
    </section>
  )
}
