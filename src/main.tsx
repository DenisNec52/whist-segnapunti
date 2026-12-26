import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/figtree'
import '@fontsource/kalam/700.css'
import './index.css'
import App from './App'
import { loadCore } from './core'
import { useGame } from './store'
import { startSync } from './sync'

const root = createRoot(document.getElementById('root')!)

loadCore().then(
  async () => {
    await useGame.persist.rehydrate()
    startSync()
    root.render(<StrictMode><App /></StrictMode>)
  },
  (e) => {
    console.error(e)
    root.render(<p className="p-6">Non riesco ad avviare il segnapunti. Ricarica la pagina o aggiorna il browser.</p>)
  },
)
