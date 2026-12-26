import { useEffect, useRef, useState } from 'react'
import { editError, type Game } from '../core'
import { useGame } from '../store'

/** Correzione di una mano già registrata; i totali successivi si ricalcolano. */
export default function EditHand({ game, cards, index, onClose }: { game: Game; cards: number; index: number; onClose: () => void }) {
  const act = useGame((s) => s.act)
  const { players, hands } = game
  const ref = useRef<HTMLDialogElement>(null)
  const [bids, setBids] = useState(hands[index].bids)
  const [tricks, setTricks] = useState(hands[index].tricks)

  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  const error = editError(game, index, { bids, tricks })

  const select = (label: string, list: number[], set: (v: number[]) => void, i: number) => (
    <select aria-label={`${label} di ${players[i]}`} value={list[i]}
      onChange={(e) => set(list.map((v, j) => (j === i ? Number(e.target.value) : v)))}
      className="min-h-11 w-full rounded-lg border border-rule bg-paper px-2 text-base">
      {Array.from({ length: cards + 1 }, (_, v) => <option key={v}>{v}</option>)}
    </select>
  )

  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onClose() }} aria-labelledby="edit-title"
      className="panel m-auto w-[min(26rem,calc(100vw-1.5rem))] p-4 text-ink">
      <h2 id="edit-title" className="text-lg font-semibold">Correggi la mano {index + 1} (carte: {cards})</h2>
      <div className="my-3 grid grid-cols-[1fr_5.5rem_5.5rem] items-center gap-2">
        <span />
        <span className="text-sm text-soft">Dichiarate</span>
        <span className="text-sm text-soft">Prese</span>
        {players.map((p, i) => (
          <div key={p} className="contents">
            <span className="truncate font-medium">{p}</span>
            {select('Dichiarate', bids, setBids, i)}
            {select('Prese', tricks, setTricks, i)}
          </div>
        ))}
      </div>
      <p aria-live="polite" className="min-h-6 text-sm text-miss">{error}</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button className="btn-plain" onClick={onClose}>Annulla</button>
        <button className="btn-main" disabled={error !== null}
          onClick={() => { act({ type: 'editHand', index, hand: { bids, tricks } }); onClose() }}>Salva</button>
      </div>
    </dialog>
  )
}
