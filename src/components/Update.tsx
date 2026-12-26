import { useUpdate } from '../update'

/** Avviso in cima alla pagina quando c'è una versione nuova. */
export default function Update() {
  const { state, install } = useUpdate()
  if (!state || !['available', 'ready', 'installing'].includes(state.status)) return null
  const installing = state.status === 'installing'
  return (
    <section role="status" className="panel mb-4 flex items-center gap-3 p-3 pl-4">
      <p className="min-w-0 flex-1 text-sm">È uscita la versione {state.version}. La partita in corso resta salvata.</p>
      <button className="btn-main" disabled={installing} onClick={install}>{installing ? 'Installo…' : 'Aggiorna'}</button>
    </section>
  )
}
