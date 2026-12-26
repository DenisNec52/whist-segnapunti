import { useState, type FormEvent } from 'react'
import { MAX_PLAYERS, MIN_PLAYERS, STREAKS, tableInfo, type Prize } from '../core'
import { useGame } from '../store'
import Pills from './Pills'

export default function Setup() {
  const { game, start } = useGame()
  const saved = game ?? { players: ['', '', '', ''], settings: { prize: 10 as Prize, streak: 7, onesCount: true } }
  const [names, setNames] = useState(saved.players)
  const [prize, setPrize] = useState<Prize>(saved.settings.prize)
  const [streak, setStreak] = useState(saved.settings.streak)
  const [onesCount, setOnesCount] = useState(saved.settings.onesCount)

  const finalNames = names.map((n, i) => n.trim() || `Giocatore ${i + 1}`)
  const table = tableInfo(names.length)
  const duplicate = new Set(finalNames.map((n) => n.toLowerCase())).size < names.length

  const resize = (n: number) =>
    setNames(Array.from({ length: n }, (_, i) => names[i] ?? ''))

  const move = (i: number) =>
    setNames(names.map((n, j) => (j === i ? names[i - 1] : j === i - 1 ? names[i] : n)))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!duplicate) start(finalNames, { prize, streak, onesCount })
  }

  return (
    <form onSubmit={submit} className="max-w-2xl space-y-4">
      <section className="panel p-4 sm:p-5">
        <h2 className="mb-2 font-semibold">Quanti siete?</h2>
        <Pills label="Numero di giocatori" value={names.length} onChange={resize}
          options={Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => ({ value: i + MIN_PLAYERS, label: i + MIN_PLAYERS }))} />
        <p className="mt-2 text-sm text-muted">
          Mazzo dal {table.lowestCard} all'asso ({names.length * 8} carte), {table.sequence.length} mani.
        </p>
      </section>

      <section className="panel p-4 sm:p-5">
        <h2 className="font-semibold">Giocatori</h2>
        <p className="mb-2 text-sm text-muted">In ordine di gioco attorno al tavolo. Il primo dà le carte per primo.</p>
        <div className="space-y-2">
          {names.map((name, i) => (
            <div key={i} className="flex gap-2">
              <input value={name} maxLength={14} aria-label={`Nome del giocatore ${i + 1}`}
                placeholder={`Giocatore ${i + 1}`} autoComplete="off"
                onChange={(e) => setNames(names.map((n, j) => (j === i ? e.target.value : n)))}
                className="field min-w-0 flex-1 " />
              <button type="button" disabled={i === 0} onClick={() => move(i)} className="btn-plain w-12 px-0"
                aria-label={`Sposta su ${finalNames[i]}`}>↑</button>
            </div>
          ))}
        </div>
        {duplicate && <p role="alert" className="mt-2 text-sm text-bad">Due giocatori hanno lo stesso nome: cambiane uno.</p>}
      </section>

      <section className="panel p-4 sm:p-5">
        <h2 className="font-semibold">Premio</h2>
        <p className="mb-2 text-sm text-muted">Bonus dopo una serie di mani azzeccate di fila, penalità dopo una serie di sbagliate.</p>
        <Pills label="Premio" value={prize} onChange={setPrize}
          options={([0, 5, 10] as const).map((p) => ({ value: p, label: p === 0 ? 'Nessuno' : `±${p}` }))} />
        {prize > 0 && (
          <div className="mt-3">
            <p className="mb-2 text-sm font-medium">Quante mani di fila?</p>
            <Pills label="Quante mani di fila?" value={streak} onChange={setStreak}
              options={STREAKS.map((n) => ({ value: n, label: n }))} />
          </div>
        )}
        {prize > 0 && (
          <label className="mt-2 flex min-h-11 items-center gap-3">
            <input type="checkbox" checked={onesCount} onChange={(e) => setOnesCount(e.target.checked)} className="size-5 accent-fill" />
            Contano anche le mani da 1 carta
          </label>
        )}
      </section>

      <button disabled={duplicate} className="btn-main w-full sm:w-auto">Inizia la partita</button>
    </form>
  )
}
