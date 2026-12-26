import { useState } from 'react'
import type { Game, View } from '../core'
import EditHand from './EditHand'

const signed = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`)

/** Il foglio dei punti: una riga per mano, totale progressivo per giocatore. */
export default function Sheet({ game, view, editable = false }: { game: Game; view: View; editable?: boolean }) {
  const { players, hands } = game
  const { sequence: cards, rows } = view
  const [editing, setEditing] = useState<number | null>(null)

  return (
    <section>
      <div className="panel overflow-x-auto">
        <table className="w-full table-fixed border-collapse text-center" style={{ minWidth: 44 + players.length * 50 }}>
          <caption className="sr-only">Punti mano per mano</caption>
          <thead>
            <tr className="border-b border-line bg-soft/60">
              <th scope="col" className="w-11 py-2 text-xs font-medium text-muted">Carte</th>
              {players.map((p) => (
                <th key={p} scope="col" title={p} className="truncate px-1 py-2 text-sm font-semibold">{p}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cards.map((c, h) => (
              <tr key={h} className={`border-b border-line ${h === hands.length ? 'bg-accent-soft' : ''}`}>
                <th scope="row" className="p-0 font-normal">
                  {rows[h] && editable ? (
                    <button onClick={() => setEditing(h)} aria-label={`Correggi la mano ${h + 1}, da ${c} carte`}
                      className="min-h-12 w-full font-semibold text-accent underline decoration-line underline-offset-4">{c}</button>
                  ) : (
                    <span className="block py-1 text-sm text-muted">{c}</span>
                  )}
                </th>
                {players.map((p, i) => {
                  const cell = rows[h]?.[i]
                  if (!cell) return <td key={p} className="border-l border-line" />
                  const { bids, tricks } = hands[h]
                  const made = bids[i] === tricks[i]
                  return (
                    <td key={p} className="border-l border-line px-0.5 py-1 leading-tight">
                      <div className={`font-semibold leading-6 tabular-nums ${made ? '' : 'text-bad'}`}>{cell.total}</div>
                      <div className="text-xs text-muted tabular-nums">{tricks[i]}/{bids[i]}</div>
                      {cell.prize !== 0 && (
                        <div className={`text-xs font-semibold ${cell.prize > 0 ? 'text-accent' : 'text-bad'}`}>premio {signed(cell.prize)}</div>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-sm text-muted">
        Sotto al totale: prese/dichiarate. In rosso le mani sbagliate.{editable && ' Tocca il numero di carte per correggere una mano.'}
      </p>
      {editing !== null && <EditHand game={game} cards={cards[editing]} index={editing} onClose={() => setEditing(null)} />}
    </section>
  )
}
