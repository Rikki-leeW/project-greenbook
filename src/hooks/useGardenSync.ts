import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { GardenData } from '../types'
import {
  commitGardenSync, createGardenLinkCode, fetchLinkedGarden, gardenHasLocalData, gardenSyncContent,
  gardenSyncEnabled, gardenSyncFingerprint, sendLinkedGarden,
} from '../services/gardenSync'
import { readGardenFromDatabase, sprigDatabase, type SprigGardenLink } from '../services/sprigDatabase'
import { waitForPendingGardenSaves } from '../services/storage'

export default function useGardenSync(garden: GardenData, ready: boolean, applyGarden: (garden: GardenData) => void) {
  const latest = useRef(garden)
  const active = useRef(false)
  const [link, setLink] = useState<SprigGardenLink>()
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  useLayoutEffect(() => { latest.current = garden }, [garden])

  async function run(task: () => Promise<void>, interactive = false) {
    if (active.current || !ready || !gardenSyncEnabled) return
    active.current = true
    if (interactive) setBusy(true)
    try {
      await task()
    } catch (error) {
      setStatus(error instanceof Error && !(error instanceof TypeError)
        ? error.message : 'Garden sync is unavailable. Your local copy is still here.')
    } finally {
      active.current = false
      if (interactive) setBusy(false)
    }
  }

  async function savedGarden() {
    await waitForPendingGardenSaves()
    const current = await readGardenFromDatabase()
    if (!current || gardenSyncContent(latest.current) !== gardenSyncContent(current)) {
      throw new Error('This tab and the saved garden differ. Reopen the app before syncing.')
    }
    return current
  }

  async function reconcile() {
    const currentLink = await sprigDatabase.gardenLinks.get('link')
    setLink(currentLink)
    if (!currentLink) return
    if (!navigator.onLine) {
      setStatus('Offline. Changes stay in this app until you reconnect.')
      return
    }
    if (document.hidden || document.querySelector('.form-backdrop, [aria-modal="true"]') ||
      document.activeElement?.matches('input, textarea, select, [contenteditable="true"]')) return

    const current = await savedGarden()
    const content = gardenSyncContent(current)
    const fingerprint = await gardenSyncFingerprint(content)
    const remote = await fetchLinkedGarden(currentLink.code, currentLink.revision)
    let revision = currentLink.revision
    let incoming: GardenData | undefined
    let nextFingerprint = fingerprint
    if (remote) {
      const remoteFingerprint = await gardenSyncFingerprint(gardenSyncContent(remote.garden))
      if (fingerprint !== currentLink.fingerprint && fingerprint !== remoteFingerprint) {
        setStatus('Both devices changed this garden. Sync paused and both copies are preserved. Export a backup on each device.')
        return
      }
      revision = remote.revision
      nextFingerprint = remoteFingerprint
      if (fingerprint !== remoteFingerprint) incoming = remote.garden
    } else if (fingerprint !== currentLink.fingerprint) {
      const updated = await sendLinkedGarden(currentLink.code, revision, current)
      if (!updated) {
        setStatus('A newer copy is available. Sync will check both gardens again.')
        return
      }
      revision = updated
    } else {
      setStatus('Garden is up to date.')
      return
    }

    if (incoming && (gardenSyncContent(latest.current) !== content ||
      document.querySelector('.form-backdrop, [aria-modal="true"]') ||
      document.activeElement?.matches('input, textarea, select, [contenteditable="true"]'))) return
    const next = { ...currentLink, revision, fingerprint: nextFingerprint, syncedAt: new Date().toISOString() }
    if (await commitGardenSync(content, currentLink, next, incoming)) {
      if (incoming && gardenSyncContent(latest.current) === content) {
        latest.current = incoming
        applyGarden(incoming)
      }
      setLink(next)
      setStatus('Garden is up to date.')
    }
  }

  // Reuse the current App callbacks without restarting the timer on every edit.
  const synchronize = useRef<() => void>(() => {})
  useLayoutEffect(() => {
    synchronize.current = () => { void run(reconcile) }
  })
  useEffect(() => {
    if (!ready || !gardenSyncEnabled) return
    const refresh = () => synchronize.current()
    refresh()
    const timer = window.setInterval(refresh, 15_000)
    window.addEventListener('online', refresh)
    window.addEventListener('offline', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [ready])

  const connect = (mode: 'start' | 'join', enteredCode: string) => run(async () => {
    if (await sprigDatabase.gardenLinks.get('link')) throw new Error('This app already has a linked garden.')
    const current = await savedGarden()
    const content = gardenSyncContent(current)
    const fingerprint = await gardenSyncFingerprint(content)
    const code = mode === 'start' ? createGardenLinkCode() : enteredCode.trim()
    let revision: string
    let incoming: GardenData | undefined
    let nextFingerprint = fingerprint
    if (mode === 'start') {
      const created = await sendLinkedGarden(code, '"0"', current, enteredCode.trim())
      if (!created) throw new Error('Couldn’t create a new garden. Please try again.')
      revision = created
    } else {
      const remote = await fetchLinkedGarden(code)
      if (!remote) throw new Error('Couldn’t read the linked garden.')
      revision = remote.revision
      nextFingerprint = await gardenSyncFingerprint(gardenSyncContent(remote.garden))
      if (nextFingerprint !== fingerprint) {
        if (gardenHasLocalData(current)) {
          throw new Error('This app already has a different garden. Both copies were kept. Use a fresh browser profile to join.')
        }
        incoming = remote.garden
      }
    }
    const next: SprigGardenLink = { id: 'link', code, revision, fingerprint: nextFingerprint, syncedAt: new Date().toISOString() }
    if (gardenSyncContent(latest.current) !== content || !await commitGardenSync(content, undefined, next, incoming)) {
      throw new Error('The garden changed while linking. Please try again.')
    }
    if (incoming) {
      latest.current = incoming
      applyGarden(incoming)
    }
    setLink(next)
    setStatus('Garden linked on this device.')
  }, true)

  return {
    enabled: gardenSyncEnabled,
    link, status, busy, connect,
    syncNow: () => run(reconcile, true),
    disconnect: () => run(async () => {
      await sprigDatabase.gardenLinks.delete('link')
      setLink(undefined)
      setStatus('This device is unlinked. Its garden is still here.')
    }, true),
  }
}
