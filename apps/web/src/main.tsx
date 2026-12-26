import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Fonts are bundled (SIL Open Font License), so they load from our origin and work offline.
import '@fontsource-variable/inter'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800.css'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Offline app shell (public/sw.js). Production builds only: in development it would cache Vite's modules.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // No service worker means no offline shell; everything else works.
    })
  })
}
