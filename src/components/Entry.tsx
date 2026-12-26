import { useState } from 'react'
import { sum, type Game, type View } from '../core'
import { useGame } from '../store'

/** Inserimento della mano in corso: prima le dichiarazioni, poi le prese. */
export default function Entry({ game, view }: { game: Game; view: View }) {
  const act = useGame((s) => s.act)
  const { players, phase, bids, tricks } = game
  const { dealer, order, ready } = view
  const cards = view.cards ?? 0
  const [picked, setPicked] = useState<number | null>(null)

  const bidding = phase === 'bids'
  const values = bidding ? bids : tricks

  const active = picked ?? order.find((p) => values[p] === null) ?? null
  const banned = bidding && active === dealer ? view.forbidden : null
  const total = sum(values)

  const choose = (value: number) => {
    if (active === null) return
    act({ type: bidding ? 'setBid' : 'setTricks', player: active, value })
    setPicked(null)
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
    <section className="panel p-4">
      <h2 className="text-lg font-semibold">{bidding ? 'Dichiarazioni' : 'Prese fatte'}</h2>

      <ul className="my-3 divide-y divide-grid">
        {order.map((p) => (
          <li key={p}>
            <button onClick={() => setPicked(p)} aria-current={p === active || undefined}
              className={`flex min-h-12 w-full items-center gap-2 rounded px-2 text-left ${p === active ? 'bg-wash' : ''}`}>
              <span className="min-w-0 flex-1 truncate font-medium">{players[p]}</span>
              {p === dealer && <span className="text-sm text-soft">dà le carte</span>}
              {!bidding && <span className="text-sm text-soft">dichiarate {bids[p]}</span>}
              <span className={`w-8 text-right font-pen text-2xl ${!bidding && tricks[p] !== null && tricks[p] !== bids[p] ? 'text-miss' : 'text-pen'}`}>
                {values[p] ?? '–'}
              </span>
            </button>
          </li>
        ))}
      </ul>

      {active !== null && (
        <div>
          <p className="mb-2 font-medium">
            {bidding ? `Quante ne dichiara ${players[active]}?` : `Quante ne ha prese ${players[active]}?`}
          </p>
          <div className="grid grid-cols-5 gap-2">
            {Array.from({ length: cards + 1 }, (_, v) => (
              <button key={v} disabled={v === banned} onClick={() => choose(v)}
                className={`${values[active] === v ? 'btn-main' : 'btn-plain'} px-0 text-lg ${v === banned ? 'line-through' : ''}`}>
                {v}
              </button>
            ))}
          </div>
          {banned !== null && banned <= cards && (
            <p className="mt-2 text-sm text-soft">
              {players[active!]} non può dire {banned}: la somma farebbe {cards}.
            </p>
          )}
        </div>
      )}

      <p aria-live="polite" className="mt-4 text-sm text-soft">{status}</p>
      <button disabled={!ready} className="btn-main mt-2 w-full"
        onClick={() => { setPicked(null); act({ type: bidding ? 'confirmBids' : 'confirmTricks' }) }}>
        {bidding ? 'Conferma le dichiarazioni' : 'Registra la mano'}
      </button>
    </section>
  )
}
