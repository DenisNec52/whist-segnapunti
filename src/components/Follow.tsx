import { useState, type FormEvent } from 'react'
import { cleanCode, serverUrl } from '../server'

export default function Follow({ onWatch }: { onWatch: (code: string) => void }) {
  const [code, setCode] = useState('')
  const hasServer = serverUrl() !== ''

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (code.length === 5 && hasServer) onWatch(code)
  }

  return (
    <section className="panel max-w-2xl p-4 sm:p-5">
      <p className="mb-3 text-sm text-muted">Scrivi il codice che ti dà chi segna i punti.</p>
      <form onSubmit={submit} className="flex gap-2">
        <input value={code} onChange={(e) => setCode(cleanCode(e.target.value))} aria-label="Codice della partita"
          placeholder="Codice" autoComplete="off" autoCapitalize="characters" spellCheck={false}
          className="field min-w-0 flex-1 px-3 text-lg font-semibold tracking-widest placeholder:font-normal placeholder:tracking-normal" />
        <button className="btn-main" disabled={code.length !== 5 || !hasServer}>Segui</button>
      </form>
      {!hasServer && <p className="mt-2 text-sm text-muted">Prima imposta l'indirizzo del server in <a className="text-accent underline" href="#/impostazioni">Impostazioni</a>.</p>}
    </section>
  )
}
