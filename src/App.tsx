import { useState } from 'react'
import { cleanCode } from './server'
import { useGame } from './store'
import Setup from './components/Setup'
import Game from './components/Game'
import Watch from './components/Watch'

export default function App() {
  const started = useGame((s) => s.started)
  const [watching, setWatching] = useState(() =>
    cleanCode(new URLSearchParams(location.search).get('stanza') ?? ''))

  const watch = (code: string) => {
    history.replaceState(null, '', code ? `/?stanza=${code}` : '/')
    setWatching(code)
  }

  return (
    <main className="safe mx-auto max-w-5xl">
      {watching ? <Watch key={watching} code={watching} onLeave={() => watch('')} />
        : started ? <Game />
        : <Setup onWatch={watch} />}
    </main>
  )
}
