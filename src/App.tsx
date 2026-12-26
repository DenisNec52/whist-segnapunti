import { Plus, Undo2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { viewOf } from './core'
import { usePage } from './route'
import { cleanCode } from './server'
import { useGame } from './store'
import { stopSharing } from './sync'
import { setIdle } from './update'
import { useWakeLock } from './wakelock'
import Follow from './components/Follow'
import Game from './components/Game'
import Preferences from './components/Preferences'
import Setup from './components/Setup'
import Share from './components/Share'
import Sheet from './components/Sheet'
import Shell from './components/Shell'
import { headline } from './components/Summary'
import Update from './components/Update'
import Watch from './components/Watch'

export default function App() {
  const page = usePage()
  const { started, game: last, act, quit } = useGame()
  const game = started ? last : null
  const view = useMemo(() => (game ? viewOf(game) : null), [game])
  const [watching, setWatching] = useState(() => cleanCode(new URLSearchParams(location.search).get('stanza') ?? ''))

  const idle = !started && !watching
  useWakeLock(!idle)
  useEffect(() => setIdle(idle), [idle])

  const watch = (code: string) => {
    history.replaceState(null, '', `${code ? `/?stanza=${code}` : '/'}#/segui`)
    setWatching(code)
  }
  const close = () => {
    if (!view?.over && !confirm('Chiudere la partita? I punti andranno persi.')) return
    stopSharing()
    quit()
  }

  const noGame = (
    <section className="panel max-w-2xl p-5">
      <p className="mb-4">Non c'è una partita in corso.</p>
      <a href="#/partita" className="btn-main">Nuova partita</a>
    </section>
  )

  const head = {
    partita: game && view ? headline(game, view) : { title: 'Nuova partita', subtitle: 'Giocatori e regole' },
    punti: { title: 'Punti', subtitle: 'Mano per mano' },
    condividi: { title: 'Condividi', subtitle: 'Gli altri vedono i punti in tempo reale' },
    segui: { title: watching ? `Partita ${watching}` : 'Segui una partita', subtitle: watching ? 'In sola lettura' : 'Con il codice di chi segna' },
    impostazioni: { title: 'Impostazioni', subtitle: 'Tema, collegamento e versione' },
  }[page]

  const actions = page === 'partita' && game ? (
    <>
      <button className="btn-plain w-11 px-0 sm:w-auto sm:px-4" onClick={() => act({ type: 'undo' })} aria-label="Indietro"
        disabled={game.hands.length === 0 && game.phase === 'bids'}>
        <Undo2 aria-hidden className="size-4" /><span className="hidden sm:inline">Indietro</span>
      </button>
      <button className="btn-plain" onClick={close}><Plus aria-hidden className="size-4" />Nuova</button>
    </>
  ) : page === 'segui' && watching ? <button className="btn-plain" onClick={() => watch('')}>Esci</button> : null

  return (
    <Shell page={page} {...head} actions={actions}>
      <Update />
      {page === 'partita' && (game && view ? <Game game={game} view={view} /> : <Setup />)}
      {page === 'punti' && (game && view ? <Sheet game={game} view={view} editable /> : noGame)}
      {page === 'condividi' && (game ? <Share /> : noGame)}
      {page === 'segui' && (watching ? <Watch key={watching} code={watching} onLeave={() => watch('')} /> : <Follow onWatch={watch} />)}
      {page === 'impostazioni' && <Preferences />}
    </Shell>
  )
}
