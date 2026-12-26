import { Download, RefreshCw } from 'lucide-react'
import { inApp } from '../server'
import { setPenPref, usePenPref } from '../pen'
import { setPref, usePref } from '../theme'
import { useUpdate } from '../update'
import Pills from './Pills'
import ServerField from './ServerField'

const UPDATE_TEXT = {
  none: "Hai l'ultima versione disponibile.",
  available: 'È pronta una versione nuova da scaricare.',
  downloading: 'Sto scaricando la versione nuova…',
  ready: 'La versione nuova è pronta da installare.',
  installing: 'Installazione in corso…',
  error: 'Aggiornamento non riuscito. Controlla la connessione e riprova.',
}
const site = import.meta.env.VITE_WEB_URL

export default function Preferences() {
  const pref = usePref()
  const pen = usePenPref()
  const { state, check, install } = useUpdate()
  const toInstall = state?.status === 'available' || state?.status === 'ready'

  return (
    <div className="max-w-2xl space-y-4">
      <section className="panel p-4 sm:p-5">
        <h2 className="mb-3 font-semibold">Tema</h2>
        <Pills label="Tema" value={pref} onChange={setPref}
          options={[{ value: 'auto', label: 'Automatico' }, { value: 'light', label: 'Chiaro' }, { value: 'dark', label: 'Scuro' }]} />
      </section>

      <section className="panel p-4 sm:p-5">
        <h2 className="font-semibold">Scrittura a penna</h2>
        <p className="mt-1 mb-3 text-sm text-muted">
          Scrivi il numero nella casella di ogni giocatore e l'app lo trascrive. In automatico le caselle compaiono appena usi una penna.
        </p>
        <Pills label="Scrittura a penna" value={pen} onChange={setPenPref}
          options={[{ value: 'auto', label: 'Automatica' }, { value: 'on', label: 'Sempre' }, { value: 'off', label: 'Mai' }]} />
      </section>

      {state && (
        <section className="panel p-4 sm:p-5">
          <h2 className="font-semibold">Aggiornamenti</h2>
          <p className="mt-1 text-sm text-muted">Versione installata: {state.current}. L'app cerca da sola quelle nuove.</p>
          <p role="status" className="my-3 text-sm">{state.checking ? 'Controllo…' : UPDATE_TEXT[state.status]}</p>
          {toInstall
            ? <button className="btn-main" onClick={install}><Download aria-hidden className="size-4" />Aggiorna alla {state.version}</button>
            : <button className="btn-plain" onClick={check} disabled={state.checking || state.status === 'downloading' || state.status === 'installing'}>
                <RefreshCw aria-hidden className="size-4" />Controlla ora
              </button>}
        </section>
      )}

      {inApp && (
        <section className="panel p-4 sm:p-5">
          <h2 className="font-semibold">Collegamento</h2>
          <p className="mt-1 text-sm text-muted">Serve per condividere e seguire le partite. Di solito non va cambiato.</p>
          <ServerField />
        </section>
      )}

      {!inApp && site && (
        <section className="panel p-4 sm:p-5">
          <h2 className="font-semibold">App Android</h2>
          <p className="mt-1 mb-3 text-sm text-muted">Funziona anche senza rete e si aggiorna da sola.</p>
          <a className="btn-plain" href={`${site}/app/whist.apk`} download><Download aria-hidden className="size-4" />Scarica l'app</a>
        </section>
      )}
    </div>
  )
}
