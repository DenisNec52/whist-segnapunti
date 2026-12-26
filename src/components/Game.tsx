import type { Game as GameState, View } from '../core'
import { useGame } from '../store'
import Entry from './Entry'
import { Ranking, winnerText } from './Summary'

export default function Game({ game, view }: { game: GameState; view: View }) {
  const start = useGame((s) => s.start)
  return (
    <div className="grid items-start gap-4 md:grid-cols-[3fr_2fr]">
      {view.over ? (
        <section className="panel p-4 sm:p-5">
          <h2 className="text-xl font-semibold">{winnerText(game, view)}</h2>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn-main" onClick={() => start(game.players, game.settings)}>Rivincita</button>
            <a className="btn-plain" href="#/punti">Vedi i punti</a>
          </div>
        </section>
      ) : (
        <Entry key={`${game.hands.length}-${game.phase}`} game={game} view={view} />
      )}
      <Ranking game={game} view={view} />
    </div>
  )
}
