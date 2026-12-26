import { useState } from 'react'
import { inApp, parseServer, saveServer, serverUrl } from '../server'

/** Solo nell'app Android: sul web il server è quello della pagina. */
export default function ServerField({ onSaved }: { onSaved?: () => void }) {
  const [text, setText] = useState(serverUrl)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  if (!inApp) return null

  const save = () => {
    const url = parseServer(text)
    if (!url) return setNote({ ok: false, text: 'Scrivi un indirizzo completo, che inizi con http:// o https://' })
    saveServer(url)
    setText(url)
    setNote({ ok: true, text: 'Indirizzo salvato.' })
    onSaved?.()
  }

  return (
    <div className="mt-3">
      <label className="text-sm font-medium" htmlFor="server">Indirizzo del server</label>
      <div className="mt-1 flex gap-2">
        <input id="server" type="url" inputMode="url" autoCapitalize="none" autoComplete="off" value={text}
          placeholder="https://" onChange={(e) => { setText(e.target.value); setNote(null) }}
          className="panel min-h-12 min-w-0 flex-1 px-3 placeholder:text-soft" />
        <button type="button" className="btn-plain" onClick={save}>Salva</button>
      </div>
      <p role="status" className={`mt-1 text-sm ${note?.ok === false ? 'text-miss' : 'text-soft'}`}>{note?.text}</p>
    </div>
  )
}
