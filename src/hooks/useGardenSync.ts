import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { GardenData } from '../types'
import { downloadGardenBackup } from '../services/backup'
import { makeGardenSyncReceipt } from '../services/gardenSyncReceipt'
import { reconcileGeneratedWeatherOnly } from '../services/gardenSyncWeather'
import { reconcileGardenNickname, sameNickname } from '../services/gardenSyncNickname'
import { normalizeGardenNickname } from '../utils/gardenNickname'
import {
  commitGardenSync, createGardenLinkCode, describeGardenSyncSnapshot, fetchLinkedGarden, gardenHasLocalData,
  gardenSyncEnabled, gardenSyncFingerprint, matchesGardenSyncBaseline, sendIncrementalGarden, sendLinkedGarden,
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
type SyncChoice = 'local' | 'linked'
type SyncConflict = Omit<JoinConflict, 'backupRequested'> & {
  previousRevision: string
  backedUp?: SyncChoice
  useIncremental: boolean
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

export default function useGardenSync(garden: GardenData, ready: boolean, applyGarden: (garden: GardenData) => void, legacyNickname = '') {
  const latest = useRef(garden)
  const active = useRef(false)
  const transferActive = useRef(false)
  const syncController = useRef<AbortController | null>(null)
  const unlinkRequested = useRef(false)
  const automaticRetryAfter = useRef(0)
  const consecutiveSyncErrors = useRef(0)
  const pausedConflict = useRef<{ code:string; revision:string } | null>(null)
  const receiveProgress = useRef({ count:0, total:0 })
  const [link, setLink] = useState<SprigGardenLink>()
  const [status, setStatus] = useState(previousSetup)
  const [busy, setBusy] = useState(false)
  const [transferring, setTransferring] = useState(false)
  const [unlinking, setUnlinking] = useState(false)
  const [lastChecked, setLastChecked] = useState<string>()
  const [joinConflict, setJoinConflict] = useState<JoinConflict>()
  const [syncConflict, setSyncConflict] = useState<SyncConflict>()
  const [lastAgreement, setLastAgreement] = useState<{ revision: string; at: string; garden: GardenData }>()
  const [agreementCurrent, setAgreementCurrent] = useState(false)
  useLayoutEffect(() => { latest.current = garden }, [garden])

  function confirmAgreement(revision: string, checkedGarden: GardenData, at = new Date().toISOString()) {
    setLastAgreement({ revision, at, garden: checkedGarden })
    setAgreementCurrent(navigator.onLine && !document.hidden)
  }

  function beginTransfer() {
    if (transferActive.current) return
    transferActive.current = true
    setTransferring(true)
  }

  function receiveCallbacks(signal?: AbortSignal) {
    let received = 0
    let total = 0
    const counter = () => total ? ' ' + received + ' of ' + total + (total === 1 ? ' part received.' : ' parts received.') : ''
    return {
      signal,
      onProgress(count: number, partCount: number) {
        if (signal?.aborted || unlinkRequested.current) return
        beginTransfer()
        received = count
        total = partCount
        receiveProgress.current = { count, total:partCount }
        setStatus((received === total ? 'Download complete. Checking before saving.' : 'Receiving garden. Keep this app open.') + counter())
      },
      onRetry({ stage, part }: { stage: 'manifest' | 'part' | 'legacy'; part?: number; nextAttempt: number }) {
        if (signal?.aborted || unlinkRequested.current) return
        beginTransfer()
        const message = stage === 'part' && part ? 'Connection interrupted. Retrying download part ' + part + '.' :
          stage === 'manifest' ? 'Connection interrupted. Retrying the garden check.' : 'Connection interrupted. Retrying the download.'
        setStatus(message + counter() + ' Keep this app open.')
      },
    }
  }

  function resetRetryWait() {
    consecutiveSyncErrors.current = 0
    automaticRetryAfter.current = 0
  }

  async function finishUnlink() {
    if (active.current || !unlinkRequested.current) return
    active.current = true
    try {
      await sprigDatabase.gardenLinks.delete('link')
      resetRetryWait()
      pausedConflict.current = null
      setLink(undefined)
      setSyncConflict(undefined)
      setLastChecked(undefined)
      setLastAgreement(undefined)
      setAgreementCurrent(false)
      setStatus('This device is unlinked. Its garden is still here.')
    } catch {
      setStatus('Could not unlink this device. Your garden is unchanged. Please try again.')
    } finally {
      active.current = false
      unlinkRequested.current = false
      setUnlinking(false)
    }
  }

  function disconnect() {
    if (unlinkRequested.current) return
    if (!ready) {
      setStatus('The garden is still loading. Try unlinking again in a moment.')
      return
    }
    unlinkRequested.current = true
    setUnlinking(true)
    setStatus('Stopping sync and unlinking. Your garden will stay on this device.')
    syncController.current?.abort()
    if (!active.current) void finishUnlink()
  }

  async function run(task: () => Promise<void>, interactive = false, setup = false, syncCheck = false) {
    if (active.current || !ready || !gardenSyncEnabled) {
      if (interactive && !transferActive.current) setStatus(active.current ? 'A garden sync check is already running.' : 'Garden of Mine is still getting ready. Please try again in a moment.')
      return
    }
    active.current = true
    receiveProgress.current = { count:0, total:0 }
    if (interactive) setBusy(true)
    try {
      await task()
    } catch (error) {
      if (unlinkRequested.current) return
      const detail = error instanceof Error && !(error instanceof TypeError)
        ? error.message : 'Garden sync is unavailable. Your local copy is still here.'
      const progress = receiveProgress.current
      const message = progress.total > 0 && progress.count < progress.total
        ? detail + ' ' + progress.count + ' of ' + progress.total + (progress.total === 1 ? ' part received.' : ' parts received.')
        : detail
      if (setup) rememberSetup(message)
      if (syncCheck) {
        const minutes = Math.min(5, 2 ** consecutiveSyncErrors.current)
        consecutiveSyncErrors.current = Math.min(3, consecutiveSyncErrors.current + 1)
        automaticRetryAfter.current = Date.now() + minutes * 60_000
        setStatus(message + ' Automatic retry in about ' + minutes + (minutes === 1 ? ' minute.' : ' minutes.') + ' Tap Sync now to retry sooner.')
      } else setStatus(message)
    } finally {
      active.current = false
      if (transferActive.current) {
        transferActive.current = false
        setTransferring(false)
      }
      if (interactive) setBusy(false)
      if (unlinkRequested.current) await finishUnlink()
    }
  }

  async function savedGarden(signal?: AbortSignal) {
    await waitForPendingGardenSaves()
    signal?.throwIfAborted()
    const snapshot = await sprigDatabase.gardenSnapshots.get('current')
    signal?.throwIfAborted()
    const current = snapshot?.gardenData
    const displayed = latest.current
    if (!snapshot || !current) throw new Error('The saved garden is still loading. Try again in a moment.')
    const displayedFingerprint = await gardenSyncFingerprint(displayed, signal)
    const { fingerprint, partCount } = await describeGardenSyncSnapshot(current, signal)
    signal?.throwIfAborted()
    if (displayed !== latest.current || displayedFingerprint !== fingerprint) {
      throw new Error('This tab and the saved garden differ. Reopen the app before syncing.')
    }
    return { current, displayed, updatedAt: snapshot.updatedAt, fingerprint, partCount }
  }

  async function reconcile(interactive: boolean, signal: AbortSignal) {
    setAgreementCurrent(false)
    const currentLink = await sprigDatabase.gardenLinks.get('link')
    signal.throwIfAborted()
    setLink(currentLink)
    if (!currentLink) return
    const paused = pausedConflict.current
    if (paused?.code === currentLink.code && paused.revision === currentLink.revision) {
      if (!interactive) return
    } else if (paused) {
      pausedConflict.current = null
    }
    if (!navigator.onLine) {
      setStatus('Offline. Changes stay in this app until you reconnect.')
      return
    }
    if (document.hidden || document.querySelector('.form-backdrop, [aria-modal="true"]') ||
      document.activeElement?.matches('input, textarea, select, [contenteditable="true"]')) {
      if (interactive) setStatus('Finish editing and keep this app open before checking for changes.')
      return
    }

    if (interactive) setStatus('Checking for a newer garden. Keep this app open.')
    const { current, displayed, updatedAt, fingerprint, partCount } = await savedGarden(signal)
    let useIncremental = false
    const remote = await fetchLinkedGarden(currentLink.code, currentLink.revision, {
      ...receiveCallbacks(signal),
      localGarden:current,
      onIncremental:supported => { useIncremental = supported },
    })
    signal.throwIfAborted()
    setLastChecked(new Date().toISOString())
    let sent = false
    const unchanged = await matchesGardenSyncBaseline(current, fingerprint, currentLink.fingerprint, signal)
    let revision = currentLink.revision
    let incoming: GardenData | undefined
    let receivedGarden: GardenData | undefined
    let retainedLocalChanges = false
    let retainedLocalNickname = false
    let nextFingerprint = fingerprint
    if (remote) {
      const remoteFingerprint = await gardenSyncFingerprint(remote.garden, signal)
      signal.throwIfAborted()
      if (!unchanged && fingerprint !== remoteFingerprint) {
        const reconciled = await reconcileGeneratedWeatherOnly(current, remote.garden, currentLink.fingerprint, currentLink.syncedAt, signal)
          ?? await reconcileGardenNickname(current, remote.garden, currentLink.fingerprint, currentLink.syncedAt, currentLink.gardenerNicknameBaseline, signal)
        if (!reconciled) {
          resetRetryWait()
          pausedConflict.current = { code:currentLink.code, revision:currentLink.revision }
          setSyncConflict({ code:currentLink.code, previousRevision:currentLink.revision, revision:remote.revision,
            incoming:remote.garden, incomingFingerprint:remoteFingerprint, local:current, localUpdatedAt:updatedAt,
            localFingerprint:fingerprint, useIncremental })
          setStatus('Both devices changed. Neither copy was overwritten.')
          return
        }
        // Reconfirm the remote revision before automatically resolving a difference.
        // A later send for retained estimates will use the ordinary If-Match guard.
        const newer = await fetchLinkedGarden(currentLink.code, remote.revision, { ...receiveCallbacks(signal), localGarden: current })
        if (newer) {
          setStatus('A newer copy is available. Sync will check both gardens again.')
          return
        }
        incoming = reconciled
        retainedLocalChanges = reconciled !== remote.garden
        retainedLocalNickname = !sameNickname(reconciled.gardenerNickname, remote.garden.gardenerNickname)
      }
      revision = remote.revision
      nextFingerprint = remoteFingerprint
      if (fingerprint !== remoteFingerprint) {
        receivedGarden = remote.garden
        incoming ??= remote.garden
      }
    } else if (!unchanged) {
      beginTransfer()
      let sentParts = 0
      let total = useIncremental ? undefined : partCount
      const countLabel = () => total === undefined ? '' : ` ${sentParts} of ${total} parts sent.`
      setStatus(`Preparing garden changes.${countLabel()} Keep this app open.`)
      let updated: string | null
      function reportProgress(count: number, nextTotal?: number) {
        if (signal.aborted || unlinkRequested.current) return
        sentParts = count
        if (nextTotal !== undefined) total = nextTotal
        const status = sentParts === total ? (total === 0 ? 'Finishing sync.' : 'All parts sent. Finishing sync.') :
          useIncremental ? 'Sending changed garden parts.' : 'Sending garden changes.'
        setStatus(`${status}${countLabel()} Keep this app open.`)
      }
      function reportRetry({ stage, part }: {stage:'part' | 'finish'; part:number}) {
        if (signal.aborted || unlinkRequested.current) return
        setStatus(`${stage === 'finish' ? 'Retrying the final sync step.' : `Retrying upload part ${part}.`}${countLabel()} Keep this app open.`)
      }
      try {
        if (!useIncremental) setStatus(`Sending garden changes.${countLabel()} Keep this app open.`)
        updated = useIncremental
          ? await sendIncrementalGarden(currentLink.code, revision, current, fingerprint, reportProgress, reportRetry, signal)
          : await sendLinkedGarden(currentLink.code, revision, current, fingerprint, undefined, reportProgress, reportRetry, signal)
      } catch (error) {
        signal.throwIfAborted()
        const detail = error instanceof Error && !(error instanceof TypeError) ? error.message : 'Connection interrupted.'
        throw new Error(`Could not finish sending this garden.${countLabel()} Your changes are still saved here. ${detail}`, { cause: error })
      }
      signal.throwIfAborted()
      if (!updated) {
        resetRetryWait()
        setStatus('A newer copy is available. Sync will check both gardens again.')
        return
      }
      revision = updated
      sent = true
    } else {
      // A successful poll is distinct from a transfer. Verify the same durable
      // local snapshot still exists before claiming the two copies agree.
      await waitForPendingGardenSaves()
      signal.throwIfAborted()
      const checked = await sprigDatabase.gardenSnapshots.get('current')
      signal.throwIfAborted()
      if (latest.current !== displayed || checked?.updatedAt !== updatedAt) {
        setStatus('This garden changed during the check. Sync will check again.')
        return
      }
      resetRetryWait()
      pausedConflict.current = null
      setSyncConflict(undefined)
      const priorName = normalizeGardenNickname(legacyNickname)
      if (!current.gardenerNickname && priorName) {
        // Only stage a legacy name after both copies are proven identical. A
        // received name or explicit clear is never overwritten by this migration.
        const migrated: GardenData = { ...current, gardenerNickname: { value: priorName, kind: 'legacy' } }
        if (await commitGardenSync(updatedAt, currentLink, currentLink, migrated, signal)) {
          if (latest.current === displayed) {
            latest.current = migrated
            applyGarden(migrated)
          }
          setStatus('Nickname saved here. It will send with the next sync.')
        } else setStatus('The garden changed while preparing its nickname. Sync will check again.')
        return
      }
      confirmAgreement(revision, displayed)
      setStatus('Garden is up to date.')
      return
    }

    signal.throwIfAborted()
    if (incoming && (latest.current !== displayed ||
      document.querySelector('.form-backdrop, [aria-modal="true"]') ||
      document.activeElement?.matches('input, textarea, select, [contenteditable="true"]'))) {
      setStatus('New linked garden found. Finish editing so the app can check again before applying it.')
      return
    }
    const syncedAt = new Date().toISOString()
    const next: SprigGardenLink = {
      ...currentLink, revision, fingerprint: nextFingerprint, syncedAt,
      gardenerNicknameBaseline: receivedGarden ? receivedGarden.gardenerNickname : current.gardenerNickname,
      ...(sent ? { lastSent: makeGardenSyncReceipt(current, revision, syncedAt) } : {}),
      ...(receivedGarden ? { lastReceived: makeGardenSyncReceipt(receivedGarden, revision, syncedAt) } : {}),
    }
    if (await commitGardenSync(updatedAt, currentLink, next, incoming, signal)) {
      // If a database commit had already finished, show the committed copy.
      // An unlink requested earlier aborts before the transaction can save it.
      resetRetryWait()
      pausedConflict.current = null
      if (incoming && latest.current === displayed) {
        latest.current = incoming
        applyGarden(incoming)
      }
      setLink(next)
      if (unlinkRequested.current) return
      if (!retainedLocalChanges && latest.current === (incoming ?? displayed)) confirmAgreement(revision, latest.current, syncedAt)
      setSyncConflict(undefined)
      setStatus(incoming ? (retainedLocalNickname ? 'Linked garden received. Your nickname was kept for the next sync.' : retainedLocalChanges ? 'Linked garden received. New local weather estimates were kept.' : 'Linked garden received and saved here.') : sent ? 'Garden sent from this device.' : 'Garden is up to date.')
    } else {
      setStatus('Couldn’t record this sync check. The app will check both gardens again.')
    }
  }

  function runSync(interactive = false) {
    if (unlinkRequested.current || (!interactive && Date.now() < automaticRetryAfter.current)) return
    return run(async () => {
      const controller = new AbortController()
      syncController.current = controller
      try {
        await reconcile(interactive, controller.signal)
      } catch (error) {
        if (!controller.signal.aborted) throw error
      } finally {
        syncController.current = null
      }
    }, interactive, false, true)
  }

  // Reuse the current App callbacks without restarting the timer on every edit.
  const synchronize = useRef<() => void>(() => {})
  useLayoutEffect(() => {
    synchronize.current = () => { void runSync() }
  })
  useEffect(() => {
    if (!ready || !gardenSyncEnabled) return
    const refresh = () => synchronize.current()
    refresh()
    const timer = window.setInterval(refresh, 15_000)
    window.addEventListener('online', refresh)
    const refreshVisibility = () => {
      if (!navigator.onLine || document.hidden) setAgreementCurrent(false)
      refresh()
    }
    window.addEventListener('offline', refreshVisibility)
    document.addEventListener('visibilitychange', refreshVisibility)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', refreshVisibility)
      document.removeEventListener('visibilitychange', refreshVisibility)
    }
  }, [ready])

  const connect = (mode: 'start' | 'join', enteredCode: string) => run(async () => {
    rememberSetup(interrupted)
    setStatus(preparing)
    if (await sprigDatabase.gardenLinks.get('link')) throw new Error('This app already has a linked garden.')
    if (!navigator.onLine) throw new Error('Connect to the internet to link this garden. Your records are still here.')
    if (mode === 'start' && /^gom1-/i.test(enteredCode.trim())) {
      throw new Error('That is a garden link code. To start a new link, enter the reusable sync pilot code instead.')
    }
    const { current, displayed, updatedAt, fingerprint, partCount } = await savedGarden()
    const code = mode === 'start' ? pendingCode() : enteredCode.trim()
    let revision: string
    let uploaded = false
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
        if (created) { revision = created; uploaded = true }
        else {
          const recovered = await fetchLinkedGarden(code, undefined, receiveCallbacks())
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
      const remote = await fetchLinkedGarden(code, undefined, receiveCallbacks())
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
    const syncedAt = new Date().toISOString()
    const next: SprigGardenLink = {
      id: 'link', code, revision, fingerprint: nextFingerprint, syncedAt,
      gardenerNicknameBaseline: uploaded || nextFingerprint === fingerprint ? current.gardenerNickname : incoming?.gardenerNickname,
      ...(uploaded ? { lastSent: makeGardenSyncReceipt(current, revision, syncedAt) } : {}),
      ...(incoming ? { lastReceived: makeGardenSyncReceipt(incoming, revision, syncedAt) } : {}),
    }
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
    if (incoming || uploaded || nextFingerprint === fingerprint) confirmAgreement(revision, latest.current, syncedAt)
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
      const syncedAt = new Date().toISOString()
      const next: SprigGardenLink = {
        id: 'link', code: conflict.code, revision: conflict.revision,
        fingerprint: conflict.incomingFingerprint, syncedAt,
        gardenerNicknameBaseline: conflict.incoming.gardenerNickname,
        lastReceived: makeGardenSyncReceipt(conflict.incoming, conflict.revision, syncedAt),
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
      confirmAgreement(conflict.revision, latest.current, syncedAt)
      setStatus('Linked garden loaded in this browser.')
    }, true, true)
  }

  function backupSyncConflict(choice: SyncChoice) {
    if (active.current || !syncConflict) return
    try {
      const label = choice === 'local' ? 'linked-copy' : 'this-device'
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
      downloadGardenBackup(choice === 'local' ? syncConflict.incoming : syncConflict.local,
        'garden-of-mine-before-sync-' + label + '-' + timestamp + '.json')
      setSyncConflict({ ...syncConflict, backedUp: choice })
      setStatus('Check that the backup saved before continuing.')
    } catch {
      setStatus('The backup could not be downloaded. Neither garden was replaced.')
    }
  }

  function resolveSyncConflict(choice: SyncChoice) {
    if (active.current || !syncConflict || syncConflict.backedUp !== choice) return
    const conflict = syncConflict
    return run(async () => {
      const controller = new AbortController()
      syncController.current = controller
      const signal = controller.signal
      function refreshConflict() {
        pausedConflict.current = null
        setSyncConflict(undefined)
        setStatus('A garden changed after you reviewed it. Nothing was replaced. Tap Sync now to review the latest copies.')
      }
      try {
        setStatus('Checking that neither garden has changed since you reviewed it.')
        const currentLink = await sprigDatabase.gardenLinks.get('link')
        if (!currentLink || currentLink.code !== conflict.code || currentLink.revision !== conflict.previousRevision) {
          refreshConflict()
          return
        }
        const { displayed, current, updatedAt, fingerprint } = await savedGarden(signal)
        if (updatedAt !== conflict.localUpdatedAt || fingerprint !== conflict.localFingerprint ||
            await fetchLinkedGarden(conflict.code, conflict.revision, { ...receiveCallbacks(signal), localGarden: current }) ||
            latest.current !== displayed) {
          refreshConflict()
          return
        }
        signal.throwIfAborted()
        let revision = conflict.revision
        if (choice === 'local') {
          beginTransfer()
          setStatus('Sending the garden from this device. Keep this app open.')
          const progress = (count: number, total?: number) => {
            if (signal.aborted) return
            setStatus(total !== undefined && count === total
              ? 'Finishing sync. Keep this app open.'
              : 'Sending garden changes. ' + count + (total === undefined ? ' parts' : ' of ' + total + ' parts') + ' sent. Keep this app open.')
          }
          const retry = () => {
            if (!signal.aborted) setStatus('Retrying the garden transfer. Keep this app open.')
          }
          const sent = conflict.useIncremental
            ? await sendIncrementalGarden(currentLink.code, revision, current, fingerprint, progress, retry, signal)
            : await sendLinkedGarden(currentLink.code, revision, current, fingerprint, undefined, progress, retry, signal)
          if (!sent) {
            refreshConflict()
            return
          }
          revision = sent
        }
        const incoming = choice === 'linked' ? conflict.incoming : undefined
        const syncedAt = new Date().toISOString()
        const next: SprigGardenLink = { ...currentLink, revision, syncedAt,
          fingerprint: choice === 'local' ? fingerprint : conflict.incomingFingerprint,
          gardenerNicknameBaseline: choice === 'local' ? current.gardenerNickname : conflict.incoming.gardenerNickname,
          ...(choice === 'local' ? {lastSent:makeGardenSyncReceipt(current, revision, syncedAt)} :
            {lastReceived:makeGardenSyncReceipt(conflict.incoming, revision, syncedAt)}) }
        if ((incoming && latest.current !== displayed) ||
            !await commitGardenSync(updatedAt, currentLink, next, incoming, signal)) {
          if (incoming) refreshConflict()
          else {
            pausedConflict.current = null
            setSyncConflict(undefined)
            setStatus('This garden was sent, but its receipt could not be saved here. Tap Sync now to check again.')
          }
          return
        }
        if (incoming) { latest.current = incoming; applyGarden(incoming) }
        resetRetryWait()
        pausedConflict.current = null
        setSyncConflict(undefined)
        setLink(next)
        setLastChecked(syncedAt)
        setStatus(incoming ? 'Linked garden received and saved here. Automatic sync resumed.'
          : 'Garden sent from this device. Open your other device and sync to receive it. Automatic sync resumed here.')
      } catch (error) {
        if (!signal.aborted) throw error
      } finally { syncController.current = null }
    }, true)
  }

  return {
    enabled: gardenSyncEnabled,
    lastAgreement: lastAgreement ? { revision:lastAgreement.revision, at:lastAgreement.at,
      current: agreementCurrent && lastAgreement.revision === link?.revision && lastAgreement.garden === garden && !syncConflict,
    } : undefined,
    link, status, busy: busy || transferring || unlinking, unlinking, connect, lastChecked,
    joinConflict: joinConflict ? { backupRequested: joinConflict.backupRequested } : undefined,
    keepBrowserGarden, backupBrowserGarden, replaceBrowserGarden,
    conflict: syncConflict ? {
      receiptHere: makeGardenSyncReceipt(syncConflict.local, syncConflict.previousRevision, syncConflict.localUpdatedAt),
      receiptLinked: makeGardenSyncReceipt(syncConflict.incoming, syncConflict.revision, syncConflict.localUpdatedAt),
      key: syncConflict.revision + ':' + syncConflict.localFingerprint, backedUp: syncConflict.backedUp,
    } : undefined,
    backupSyncConflict, resolveSyncConflict,
    syncNow: () => runSync(true),
    disconnect,
  }
}
