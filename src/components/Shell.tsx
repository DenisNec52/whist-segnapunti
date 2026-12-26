import { Eye, Moon, Settings, Share2, Spade, Sun, Table2, type LucideIcon } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { PAGES, type Page } from '../route'
import { setPref, useDark } from '../theme'

const LINKS: Record<Page, { label: string; icon: LucideIcon }> = {
  partita: { label: 'Partita', icon: Spade },
  punti: { label: 'Punti', icon: Table2 },
  condividi: { label: 'Condividi', icon: Share2 },
  segui: { label: 'Segui', icon: Eye },
  impostazioni: { label: 'Impostazioni', icon: Settings },
}

interface Props { page: Page; title: string; subtitle: string; actions?: ReactNode; children: ReactNode }

/** Cornice dell'app: menu a sinistra sul computer, barra in basso sul telefono, titolo in alto. */
export default function Shell({ page, title, subtitle, actions, children }: Props) {
  const dark = useDark()
  useEffect(() => { window.scrollTo(0, 0) }, [page])

  const link = (id: Page, side: boolean) => {
    const { label, icon: Icon } = LINKS[id]
    const active = id === page
    return (
      <a key={id} href={`#/${id}`} aria-current={active ? 'page' : undefined}
        className={side
          ? `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${active ? 'bg-accent-soft text-accent' : 'hover:bg-soft'}`
          : `flex min-w-0 flex-col items-center gap-1 py-2 text-[0.6875rem] ${active ? 'font-semibold text-accent' : 'text-muted'}`}>
        <Icon aria-hidden className="size-5 shrink-0" /> {label}
      </a>
    )
  }

  return (
    <div className="min-h-dvh lg:pl-60">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-line bg-card px-3 py-6 lg:flex">
        <p className="mb-8 px-3 text-xl font-semibold tracking-tight">
          Whist<span className="mt-0.5 block text-sm font-normal text-muted">Segnapunti</span>
        </p>
        <nav aria-label="Menu principale" className="flex flex-1 flex-col gap-1">
          {PAGES.filter((p) => p !== 'impostazioni').map((p) => link(p, true))}
          <div className="mt-auto border-t border-line pt-3">{link('impostazioni', true)}</div>
        </nav>
      </aside>

      <header className="sticky top-0 z-10 border-b border-line bg-card pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex min-h-16 max-w-5xl items-center justify-between gap-3 px-4 py-2 lg:px-8">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold">{title}</h1>
            <p className="truncate text-sm text-muted">{subtitle}</p>
          </div>
          <div className="flex shrink-0 gap-2">
            {actions}
            <button className="btn-plain hidden w-11 px-0 sm:inline-flex" onClick={() => setPref(dark ? 'light' : 'dark')}
              aria-label={dark ? 'Passa al tema chiaro' : 'Passa al tema scuro'}>
              {dark ? <Sun aria-hidden className="size-4" /> : <Moon aria-hidden className="size-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:px-8 lg:pb-10">{children}</main>

      <nav aria-label="Menu" className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
        {PAGES.map((p) => link(p, false))}
      </nav>
    </div>
  )
}
