import type { Game, View } from '../core'

type Props = { game: Game; view: View }

export function winnerText({ players }: Game, { ranking }: View) {
  const winners = ranking.filter((r) => r.rank === 1).map((r) => players[r.player])
  return winners.length === 1 ? `Vince ${winners[0]}!` : `Pari merito: ${winners.join(', ')}`
}

export function headline(game: Game, { over, cards, sequence }: View) {
  return over
    ? { title: 'Partita finita', subtitle: `${sequence.length} mani giocate` }
    : {
        title: cards === 1 ? '1 carta' : `${cards} carte`,
        subtitle: `Mano ${game.hands.length + 1} di ${sequence.length}${cards === 8 ? ', senza atout' : ''}`,
      }
}

export function Ranking({ game, view }: Props) {
  return (
    <section className="panel p-4 sm:p-5">
      <h2 className="mb-2 font-semibold">Classifica</h2>
      <ol className="divide-y divide-line">
        {view.ranking.map(({ player, total, rank }) => (
          <li key={player} className="flex min-h-11 items-center gap-3">
            <span className="w-5 text-sm text-muted tabular-nums">{rank}</span>
            <span className="min-w-0 flex-1 truncate font-medium">{game.players[player]}</span>
            <span className="text-lg font-semibold tabular-nums">{total}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
