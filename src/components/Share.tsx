import { useState } from 'react'
import { errorText } from '../core'
import { serverUrl, shareLink } from '../server'
import { share, stopSharing, useRoom } from '../sync'

const STATUS = {
  sending: 'Collegamento in corso…',
  online: 'Collegato: chi ha il codice vede i punti in tempo reale.',
  offline: 'Non in linea: i punti restano salvati qui e partono appena torna la connessione.',
}

export default function Share() {
  const { room, status, renewed } = useRoom()
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const hasServer = serverUrl() !== ''

  const create = async () => {
    setBusy(true)
    setNote('')
    try {
      await share()
    } catch (e) {
      setNote(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  if (!room)
    return (
      <section className="panel max-w-2xl p-4 sm:p-5">
        <h2 className="font-semibold">Fai seguire la partita</h2>
        <p className="mb-3 text-sm text-muted">Gli altri vedono i punti dal loro telefono, senza poterli cambiare.</p>
        <button className="btn-main" disabled={busy || !hasServer} onClick={create}>
          {busy ? 'Creo il codice…' : 'Condividi'}
        </button>
        {note && <p role="alert" className="mt-2 text-sm text-bad">{note}</p>}
        {!hasServer && <p className="mt-2 text-sm text-muted">Prima imposta l'indirizzo del server in <a className="text-accent underline" href="#/impostazioni">Impostazioni</a>.</p>}
      </section>
    )

  const link = shareLink(room.code)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setNote('Link copiato.')
    } catch {
      // Appunti negati o pagina non https: il link è scritto sopra, selezionabile.
      setNote('Copia non riuscita: tieni premuto sul link per copiarlo.')
    }
  }

  return (
    <section className="panel max-w-2xl p-4 sm:p-5">
      <h2 className="font-semibold">Partita condivisa</h2>
      <p className="my-1 text-3xl font-bold tracking-widest text-accent select-all">{room.code}</p>
      <p className="text-sm break-all text-muted select-all">{link}</p>
      <p role="status" className={`mt-2 text-sm ${status === 'offline' ? 'text-bad' : 'text-muted'}`}>{STATUS[status]}</p>
      {renewed && <p role="alert" className="mt-1 text-sm text-bad">Il codice è cambiato: manda a tutti quello nuovo.</p>}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button className="btn-plain" onClick={copy}>Copia link</button>
        <button className="btn-plain" onClick={() => { setNote(''); stopSharing() }}>Interrompi</button>
      </div>
      <p role="status" className="mt-1 text-sm text-muted">{note}</p>
    </section>
  )
}
