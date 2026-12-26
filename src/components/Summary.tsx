import type { Game, View } from '../core'

type Props = { game: Game; view: View }

export function winnerText({ players }: Game, { ranking }: View) {
  const winners = ranking.filter((r) => r.rank === 1).map((r) => players[r.player])
  return winners.length === 1 ? `Vince ${winners[0]}!` : `Pari merito: ${winners.join(', ')}`
}

export function Title({ game, view }: Props) {
  const { over, cards, sequence } = view
  return (
    <div>
      <h1 className="font-pen text-3xl leading-tight text-pen">
        {over ? 'Partita finita' : cards === 1 ? '1 carta' : `${cards} carte`}
      </h1>
      <p className="text-sm text-soft">
        {over ? `${sequence.length} mani giocate` : `Mano ${game.hands.length + 1} di ${sequence.length}${cards === 8 ? ', senza atout' : ''}`}
      </p>
    </div>
  )
}

export function Ranking({ game, view }: Props) {
  return (
    <section className="panel p-4">
      <h2 className="mb-1 text-lg font-semibold">Classifica</h2>
      <ol>
        {view.ranking.map(({ player, total, rank }) => (
          <li key={player} className="flex items-baseline gap-3 py-1">
            <span className="w-5 text-soft tabular-nums">{rank}</span>
            <span className="min-w-0 flex-1 truncate font-medium">{game.players[player]}</span>
            <span className="font-pen text-xl text-pen">{total}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
