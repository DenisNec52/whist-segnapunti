import { useState, type FormEvent } from 'react'
import { cleanCode, serverUrl } from '../server'
import ServerField from './ServerField'

export default function Follow({ onWatch }: { onWatch: (code: string) => void }) {
  const [code, setCode] = useState('')
  const [hasServer, setHasServer] = useState(() => serverUrl() !== '')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (code.length === 5 && hasServer) onWatch(code)
  }

  return (
    <section className="panel p-4">
      <h2 className="text-lg font-semibold">Segui una partita</h2>
      <p className="mb-3 text-sm text-soft">Scrivi il codice che ti dà chi segna i punti.</p>
      <form onSubmit={submit} className="flex gap-2">
        <input value={code} onChange={(e) => setCode(cleanCode(e.target.value))} aria-label="Codice della partita"
          placeholder="Codice" autoComplete="off" autoCapitalize="characters" spellCheck={false}
          className="panel min-h-12 min-w-0 flex-1 px-3 text-lg font-semibold tracking-widest placeholder:font-normal placeholder:tracking-normal placeholder:text-soft" />
        <button className="btn-main" disabled={code.length !== 5 || !hasServer}>Segui</button>
      </form>
      {!hasServer && <p className="mt-2 text-sm text-soft">Prima imposta l'indirizzo del server.</p>}
      <ServerField onSaved={() => setHasServer(true)} />
    </section>
  )
}
