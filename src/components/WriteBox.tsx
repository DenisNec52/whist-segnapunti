import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { readDigit, type Point, type Reading } from '../core'
import { penSeen } from '../pen'

/** Attesa dopo l'ultimo tratto: il 4 e il 5 spesso ne hanno due. */
const PAUSE = 650
/** Sotto questa misura in pixel è un tocco, non un numero. */
const TAP = 9

interface Props {
  value: number | null
  max: number
  bad: boolean
  onTap: () => void
  onRead: (reading: Reading | null) => void
}

/** Casella in cui si scrive un numero a penna. Alla tastiera pensano i pulsanti sotto. */
export default function WriteBox({ value, max, bad, onTap, onRead }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const strokes = useRef<Point[][]>([])
  const pointer = useRef<number | null>(null)
  const timer = useRef(0)
  const [inking, setInking] = useState(false)

  const finish = () => {
    clearTimeout(timer.current)
    const ink = strokes.current
    if (!ink.length) return
    strokes.current = []
    pointer.current = null
    const el = canvas.current
    el?.getContext('2d')?.clearRect(0, 0, el.width, el.height)
    setInking(false)
    const range = (k: 0 | 1) => {
      const all = ink.flatMap((s) => s.map((p) => p[k]))
      return Math.max(...all) - Math.min(...all)
    }
    if (Math.max(range(0), range(1)) < TAP) onTap()
    else onRead(readDigit(ink, max))
  }
  const latest = useRef(finish)
  useEffect(() => { latest.current = finish })

  useEffect(() => {
    // Chi passa a un'altra casella o a un pulsante ha finito di scrivere qui.
    const outside = (e: Event) => { if (e.target !== canvas.current) latest.current() }
    document.addEventListener('pointerdown', outside, true)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      clearTimeout(timer.current)
    }
  }, [])

  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    if (pointer.current !== null || e.button !== 0) return
    // Con la penna in uso, dita e palmo appoggiati non lasciano segni.
    if (e.pointerType === 'touch' && penSeen()) return
    const el = e.currentTarget
    clearTimeout(timer.current)
    if (!strokes.current.length) {
      el.width = el.clientWidth * devicePixelRatio
      el.height = el.clientHeight * devicePixelRatio
      setInking(true)
    }
    el.setPointerCapture(e.pointerId)
    pointer.current = e.pointerId
    strokes.current.push([[e.nativeEvent.offsetX, e.nativeEvent.offsetY]])
  }

  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const stroke = strokes.current.at(-1)
    const ctx = e.currentTarget.getContext('2d')
    if (pointer.current !== e.pointerId || !stroke || !ctx) return
    const box = e.currentTarget.getBoundingClientRect()
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0)
    ctx.strokeStyle = getComputedStyle(e.currentTarget).color
    ctx.lineWidth = 3
    ctx.lineCap = ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(...stroke[stroke.length - 1])
    const events = e.nativeEvent.getCoalescedEvents?.() ?? []
    for (const p of events.length ? events : [e.nativeEvent]) {
      const point: Point = [p.clientX - box.left, p.clientY - box.top]
      stroke.push(point)
      ctx.lineTo(...point)
    }
    ctx.stroke()
  }

  const up = (e: PointerEvent<HTMLCanvasElement>) => {
    if (pointer.current !== e.pointerId) return
    pointer.current = null
    timer.current = window.setTimeout(() => latest.current(), PAUSE)
  }

  return (
    <div className="relative h-16 w-24 shrink-0 rounded-lg border border-line bg-card">
      <span className={`absolute inset-0 flex items-center justify-center text-2xl font-semibold tabular-nums ${bad ? 'text-bad' : 'text-accent'}`}>
        {inking ? '' : value}
      </span>
      <canvas ref={canvas} aria-hidden onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onClick={(e) => { if ((e.nativeEvent as globalThis.PointerEvent).pointerType === 'touch' && penSeen()) onTap() }}
        className="absolute inset-0 size-full touch-none text-ink select-none" />
    </div>
  )
}
