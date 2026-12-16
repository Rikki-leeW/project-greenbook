import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import pilotOfflineShell from './garden-sync/offlineShell.js'

export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(loadEnv(mode, process.cwd()).VITE_GARDEN_SYNC_ENDPOINT ? [pilotOfflineShell()] : [])],

  base: '/project-greenbook/',
}))
