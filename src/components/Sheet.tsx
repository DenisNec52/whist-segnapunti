import type { Game, View } from '../core'

const signed = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`)

/** Il foglio dei punti: una riga per mano, totale progressivo per giocatore. */
export default function Sheet({ game, view, onEdit }: { game: Game; view: View; onEdit?: (hand: number) => void }) {
  const { players, hands } = game
  const { sequence: cards, rows } = view

  return (
    <section>
      <div className="panel overflow-x-auto">
        <table className="w-full table-fixed border-collapse text-center" style={{ minWidth: 44 + players.length * 50 }}>
          <caption className="sr-only">Punti mano per mano</caption>
          <thead>
            <tr className="border-b-2 border-rule">
              <th scope="col" className="w-11 py-2 text-xs font-medium text-soft">Carte</th>
              {players.map((p) => (
                <th key={p} scope="col" title={p} className="truncate px-1 py-2 text-sm font-semibold">{p}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cards.map((c, h) => (
              <tr key={h} className={`border-b border-grid ${h === hands.length ? 'bg-wash' : ''}`}>
                <th scope="row" className="p-0 font-normal">
                  {rows[h] && onEdit ? (
                    <button onClick={() => onEdit(h)} aria-label={`Correggi la mano ${h + 1}, da ${c} carte`}
                      className="min-h-12 w-full font-semibold text-pen underline decoration-rule underline-offset-4">{c}</button>
                  ) : (
                    <span className="block py-1 text-sm text-soft">{c}</span>
                  )}
                </th>
                {players.map((p, i) => {
                  const cell = rows[h]?.[i]
                  if (!cell) return <td key={p} className="border-l border-grid" />
                  const { bids, tricks } = hands[h]
                  const made = bids[i] === tricks[i]
                  return (
                    <td key={p} className="border-l border-grid px-0.5 py-1 leading-tight">
                      <div className={`font-pen text-xl leading-6 ${made ? 'text-pen' : 'text-miss'}`}>{cell.total}</div>
                      <div className="text-xs text-soft tabular-nums">{tricks[i]}/{bids[i]}</div>
                      {cell.prize !== 0 && (
                        <div className={`text-xs font-semibold ${cell.prize > 0 ? 'text-pen' : 'text-miss'}`}>premio {signed(cell.prize)}</div>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-sm text-soft">
        Sotto al totale: prese/dichiarate. In rosso le mani sbagliate.{onEdit && ' Tocca il numero di carte per correggere una mano.'}
      </p>
    </section>
  )
}
