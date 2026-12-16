import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { GardenData } from '../types'
import { downloadGardenBackup } from '../services/backup'
import {
  commitGardenSync, createGardenLinkCode, describeGardenSyncSnapshot, fetchLinkedGarden, gardenHasLocalData,
  gardenSyncEnabled, gardenSyncFingerprint, matchesGardenSyncBaseline, sendLinkedGarden,
} from '../services/gardenSync'
import { sprigDatabase, type SprigGardenLink } from '../services/sprigDatabase'
import { waitForPendingGardenSaves } from '../services/storage'

const setupMessageKey = 'sprig-sync-setup-message'
const setupCodeKey = 'sprig-sync-pending-code'
const preparing = 'Preparing your garden…'

type JoinConflict = {
  code: string
  revision: string
  incoming: GardenData
  incomingFingerprint: string
  local: GardenData
  localUpdatedAt: string
  localFingerprint: string
  backupRequested: boolean
}
const interrupted = 'Linking stopped when the app reopened. Your garden is still here. Try starting the link again.'

function rememberSetup(message: string) {
  try { localStorage.setItem(setupMessageKey, message) } catch { /* Storage is optional for status messages. */ }
}

function previousSetup() {
  if (!gardenSyncEnabled) return ''
  try {
    const message = localStorage.getItem(setupMessageKey) ?? ''
    if (message.startsWith('This garden exceeds the 48 MB sync pilot limit.')) {
      localStorage.removeItem(setupMessageKey)
      return ''
    }
    return message
  }
  catch { return '' }
}

function pendingCode() {
  const fresh = createGardenLinkCode()
  try {
    const candidate = localStorage.getItem(setupCodeKey)
    if (candidate && /^gom1-[0-9a-f]{64}$/.test(candidate)) return candidate
    localStorage.setItem(setupCodeKey, fresh)
  } catch { /* Linking can continue in this session. */ }
  return fresh
}

export default function useGardenSync(garden: GardenData, ready: boolean, applyGarden: (garden: GardenData) => void) {
  const latest = useRef(garden)
  const active = useRef(false)
  const [link, setLink] = useState<SprigGardenLink>()
  const [status, setStatus] = useState(previousSetup)
  const [busy, setBusy] = useState(false)
  const [joinConflict, setJoinConflict] = useState<JoinConflict>()
  useLayoutEffect(() => { latest.current = garden }, [garden])

  async function run(task: () => Promise<void>, interactive = false, setup = false) {
    if (active.current || !ready || !gardenSyncEnabled) {
      if (interactive) setStatus('Garden of Mine is still getting ready. Please try again in a moment.')
      return
    }
    active.current = true
    if (interactive) setBusy(true)
    try {
      await task()
    } catch (error) {
      const message = error instanceof Error && !(error instanceof TypeError)
        ? error.message : 'Garden sync is unavailable. Your local copy is still here.'
      if (setup) rememberSetup(message)
      setStatus(message)
    } finally {
      active.current = false
      if (interactive) setBusy(false)
    }
  }

  async function savedGarden() {
    await waitForPendingGardenSaves()
    const snapshot = await sprigDatabase.gardenSnapshots.get('current')
    const current = snapshot?.gardenData
    const displayed = latest.current
    if (!snapshot || !current) throw new Error('The saved garden is still loading. Try again in a moment.')
    const displayedFingerprint = await gardenSyncFingerprint(displayed)
    const { fingerprint, partCount } = await describeGardenSyncSnapshot(current)
    if (displayed !== latest.current || displayedFingerprint !== fingerprint) {
      throw new Error('This tab and the saved garden differ. Reopen the app before syncing.')
    }
    return { current, displayed, updatedAt: snapshot.updatedAt, fingerprint, partCount }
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

    const { current, displayed, updatedAt, fingerprint } = await savedGarden()
    const remote = await fetchLinkedGarden(currentLink.code, currentLink.revision)
    const unchanged = await matchesGardenSyncBaseline(current, fingerprint, currentLink.fingerprint)
    let revision = currentLink.revision
    let incoming: GardenData | undefined
    let nextFingerprint = fingerprint
    if (remote) {
      const remoteFingerprint = await gardenSyncFingerprint(remote.garden)
      if (!unchanged && fingerprint !== remoteFingerprint) {
        setStatus('Both devices changed this garden. Sync paused and both copies are preserved. Export a backup on each device.')
        return
      }
      revision = remote.revision
      nextFingerprint = remoteFingerprint
      if (fingerprint !== remoteFingerprint) incoming = remote.garden
    } else if (!unchanged) {
      const updated = await sendLinkedGarden(currentLink.code, revision, current, fingerprint)
      if (!updated) {
        setStatus('A newer copy is available. Sync will check both gardens again.')
        return
      }
      revision = updated
    } else {
      setStatus('Garden is up to date.')
      return
    }

    if (incoming && (latest.current !== displayed ||
      document.querySelector('.form-backdrop, [aria-modal="true"]') ||
      document.activeElement?.matches('input, textarea, select, [contenteditable="true"]'))) return
    const next = { ...currentLink, revision, fingerprint: nextFingerprint, syncedAt: new Date().toISOString() }
    if (await commitGardenSync(updatedAt, currentLink, next, incoming)) {
      if (incoming && latest.current === displayed) {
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
    rememberSetup(interrupted)
    setStatus(preparing)
    if (await sprigDatabase.gardenLinks.get('link')) throw new Error('This app already has a linked garden.')
    if (!navigator.onLine) throw new Error('Connect to the internet to link this garden. Your records are still here.')
    const { current, displayed, updatedAt, fingerprint, partCount } = await savedGarden()
    const code = mode === 'start' ? pendingCode() : enteredCode.trim()
    let revision: string
    let incoming: GardenData | undefined
    let nextFingerprint = fingerprint
    if (mode === 'start') {
      const sentLabel = (count: number) => `${count} of ${partCount} ${partCount === 1 ? 'part' : 'parts'} sent.`
      let sent = 0
      setStatus(`Sending your garden… ${sentLabel(sent)}`)
      try {
        const created = await sendLinkedGarden(code, '"0"', current, fingerprint, enteredCode.trim(), count => {
          sent = count
          setStatus(`${count === partCount ? 'Finishing sync…' : 'Sending your garden…'} ${sentLabel(count)}`)
        }, ({ stage, part }) => {
          setStatus(`${stage === 'finish' ? 'Retrying the final sync step…' : `Retrying part ${part}…`} ${sentLabel(sent)}`)
        })
        if (created) revision = created
        else {
          const recovered = await fetchLinkedGarden(code)
          if (!recovered) throw new Error('Couldn’t finish linking the garden. Please try again.')
          revision = recovered.revision
          nextFingerprint = await gardenSyncFingerprint(recovered.garden)
        }
      } catch (error) {
        if (!sent) throw error
        const detail = error instanceof Error && !(error instanceof TypeError)
          ? error.message : 'Garden sync is unavailable. Your local copy is still here.'
        const stage = sent === partCount ? 'Sync didn’t finish.' : 'Upload stopped.'
        throw new Error(`${stage} ${sentLabel(sent)} ${detail}`, { cause: error })
      }
    } else {
      const remote = await fetchLinkedGarden(code)
      if (!remote) throw new Error('Couldn’t read the linked garden.')
      revision = remote.revision
      nextFingerprint = await gardenSyncFingerprint(remote.garden)
      if (nextFingerprint !== fingerprint) {
        if (gardenHasLocalData(current)) {
          setJoinConflict({
            code, revision, incoming: remote.garden, incomingFingerprint: nextFingerprint,
            local: current, localUpdatedAt: updatedAt, localFingerprint: fingerprint, backupRequested: false,
          })
          rememberSetup('')
          setStatus('')
          return
        }
        incoming = remote.garden
      }
    }
    const next: SprigGardenLink = { id: 'link', code, revision, fingerprint: nextFingerprint, syncedAt: new Date().toISOString() }
    if (latest.current !== displayed || !await commitGardenSync(updatedAt, undefined, next, incoming)) {
      throw new Error('The garden changed while linking. Please try again.')
    }
    if (incoming) {
      latest.current = incoming
      applyGarden(incoming)
    }
    setLink(next)
    try { localStorage.removeItem(setupCodeKey) } catch { /* Nothing to clear on restricted storage. */ }
    rememberSetup('')
    setStatus('Garden linked on this device.')
  }, true, true)

  function keepBrowserGarden() {
    if (active.current) return
    setJoinConflict(undefined)
    rememberSetup('')
    setStatus('Kept this browser’s garden. Nothing was replaced.')
  }

  function backupBrowserGarden() {
    if (active.current || !joinConflict) return
    try {
      downloadGardenBackup(joinConflict.local)
      setJoinConflict({ ...joinConflict, backupRequested: true })
      setStatus('Check that your backup finished downloading before replacing this garden.')
    } catch {
      setStatus('The backup could not be downloaded. No garden was replaced.')
    }
  }

  function replaceBrowserGarden() {
    if (active.current || !joinConflict?.backupRequested) return
    if (!window.confirm('Replace this browser’s garden with the linked garden? This replaces the garden on this browser only. Check that your backup saved before continuing.')) return
    const conflict = joinConflict
    void run(async () => {
      setStatus('Checking both gardens before replacing…')
      if (await sprigDatabase.gardenLinks.get('link')) {
        setJoinConflict(undefined)
        throw new Error('This browser was already linked in another tab. No garden was replaced.')
      }
      const { displayed, updatedAt, fingerprint } = await savedGarden()
      if (updatedAt !== conflict.localUpdatedAt || fingerprint !== conflict.localFingerprint) {
        setJoinConflict(undefined)
        throw new Error('This browser’s garden changed. Join again to review it. No garden was replaced.')
      }
      if (await fetchLinkedGarden(conflict.code, conflict.revision)) {
        setJoinConflict(undefined)
        throw new Error('The linked garden changed while you were reviewing it. Join again to get its latest copy. No garden was replaced.')
      }
      const next: SprigGardenLink = {
        id: 'link', code: conflict.code, revision: conflict.revision,
        fingerprint: conflict.incomingFingerprint, syncedAt: new Date().toISOString(),
      }
      if (latest.current !== displayed || !await commitGardenSync(updatedAt, undefined, next, conflict.incoming)) {
        setJoinConflict(undefined)
        throw new Error('This browser’s garden changed during linking. Join again to review it. No garden was replaced.')
      }
      latest.current = conflict.incoming
      applyGarden(conflict.incoming)
      setLink(next)
      setJoinConflict(undefined)
      rememberSetup('')
      setStatus('Linked garden loaded in this browser.')
    }, true, true)
  }

  return {
    enabled: gardenSyncEnabled,
    link, status, busy, connect,
    joinConflict: joinConflict ? { backupRequested: joinConflict.backupRequested } : undefined,
    keepBrowserGarden, backupBrowserGarden, replaceBrowserGarden,
    syncNow: () => run(reconcile, true),
    disconnect: () => run(async () => {
      await sprigDatabase.gardenLinks.delete('link')
      setLink(undefined)
      setStatus('This device is unlinked. Its garden is still here.')
    }, true),
  }
}
