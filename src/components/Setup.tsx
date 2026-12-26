import { useState, type FormEvent } from 'react'
import { MAX_PLAYERS, MIN_PLAYERS, STREAKS, tableInfo, type Prize } from '../core'
import { useGame } from '../store'
import Follow from './Follow'

export default function Setup({ onWatch }: { onWatch: (code: string) => void }) {
  const { game, start } = useGame()
  const saved = game ?? { players: ['', '', '', ''], settings: { prize: 10 as Prize, streak: 8, onesCount: true } }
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
    <div className="mx-auto max-w-md space-y-8">
    <form onSubmit={submit} className="space-y-6">
      <h1 className="font-pen text-4xl text-pen">Whist</h1>

      <fieldset>
        <legend className="mb-2 font-semibold">Quanti siete?</legend>
        <div className="grid grid-cols-4 gap-2">
          {Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => i + MIN_PLAYERS).map((n) => (
            <button key={n} type="button" aria-pressed={names.length === n} onClick={() => resize(n)}
              className={names.length === n ? 'btn-main' : 'btn-plain'}>
              {n}
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm text-soft">
          Mazzo dal {table.lowestCard} all'asso ({names.length * 8} carte), {table.sequence.length} mani.
        </p>
      </fieldset>

      <fieldset>
        <legend className="font-semibold">Giocatori</legend>
        <p className="mb-2 text-sm text-soft">In ordine di gioco attorno al tavolo. Il primo dà le carte per primo.</p>
        <div className="space-y-2">
          {names.map((name, i) => (
            <div key={i} className="flex gap-2">
              <input value={name} maxLength={14} aria-label={`Nome del giocatore ${i + 1}`}
                placeholder={`Giocatore ${i + 1}`} autoComplete="off"
                onChange={(e) => setNames(names.map((n, j) => (j === i ? e.target.value : n)))}
                className="panel min-h-12 min-w-0 flex-1 px-3 placeholder:text-soft" />
              <button type="button" disabled={i === 0} onClick={() => move(i)} className="btn-plain w-12 px-0"
                aria-label={`Sposta su ${finalNames[i]}`}>↑</button>
            </div>
          ))}
        </div>
        {duplicate && <p role="alert" className="mt-2 text-sm text-miss">Due giocatori hanno lo stesso nome: cambiane uno.</p>}
      </fieldset>

      <fieldset>
        <legend className="font-semibold">Premio</legend>
        <p className="mb-2 text-sm text-soft">Bonus dopo una serie di mani azzeccate di fila, penalità dopo una serie di sbagliate.</p>
        <div className="grid grid-cols-3 gap-2">
          {([0, 5, 10] as const).map((p) => (
            <button key={p} type="button" aria-pressed={prize === p} onClick={() => setPrize(p)}
              className={prize === p ? 'btn-main' : 'btn-plain'}>
              {p === 0 ? 'Nessuno' : `±${p}`}
            </button>
          ))}
        </div>
        {prize > 0 && (
          <div role="group" aria-labelledby="streak-label" className="mt-3">
            <p id="streak-label" className="mb-2 text-sm font-medium">Quante mani di fila?</p>
            <div className="grid grid-cols-4 gap-2">
              {STREAKS.map((n) => (
                <button key={n} type="button" aria-pressed={streak === n} onClick={() => setStreak(n)}
                  className={streak === n ? 'btn-main' : 'btn-plain'}>
                  {n}
                </button>
              ))}
            </div>
          </div>
        )}
        {prize > 0 && (
          <label className="mt-2 flex min-h-11 items-center gap-3">
            <input type="checkbox" checked={onesCount} onChange={(e) => setOnesCount(e.target.checked)} className="size-5 accent-pen" />
            Contano anche le mani da 1 carta
          </label>
        )}
      </fieldset>

      <button disabled={duplicate} className="btn-main w-full text-lg">Inizia la partita</button>
    </form>
    <Follow onWatch={onWatch} />
    </div>
  )
}
