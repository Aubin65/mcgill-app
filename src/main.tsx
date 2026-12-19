import { render } from 'preact'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import { App } from './app.tsx'

// Mise à jour automatique dès qu'une nouvelle version est publiée.
registerSW({ immediate: true })

render(<App />, document.getElementById('app')!)
