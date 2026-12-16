import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './css/base/index.css'
import App from './App.tsx'

if (import.meta.env.PROD && import.meta.env.VITE_GARDEN_SYNC_ENDPOINT && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(import.meta.env.BASE_URL + 'garden-offline.js', { updateViaCache: 'none' }).catch(error => {
      console.warn('Could not prepare Garden of Mine for an offline launch.', error)
    })
  }, { once: true })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
