import type { ReactNode } from 'react'

interface Props<T> { label: string; value: T; options: { value: T; label: ReactNode }[]; onChange: (value: T) => void }

/** Scelta singola a pulsanti affiancati. */
export default function Pills<T extends string | number>({ label, value, options, onChange }: Props<T>) {
  return (
    <div role="group" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-2">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className={`${o.value === value ? 'btn-main' : 'btn-plain'} px-2`}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
