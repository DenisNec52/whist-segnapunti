import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './index.css'
import App from './App'
import { loadCore } from './core'
import { useGame } from './store'
import { startSync } from './sync'
import { applyTheme } from './theme'
import { startUpdates } from './update'

applyTheme()

const root = createRoot(document.getElementById('root')!)

loadCore().then(
  async () => {
    await useGame.persist.rehydrate()
    startSync()
    startUpdates()
    root.render(<StrictMode><App /></StrictMode>)
  },
  (e) => {
    console.error(e)
    root.render(<p className="p-6">Non riesco ad avviare il segnapunti. Ricarica la pagina o aggiorna il browser.</p>)
  },
)
