import { useState } from 'react'
import type useGardenSync from '../../hooks/useGardenSync'
import { gardenPartLimit } from '../../services/gardenSyncParts'
import { waitForPendingGardenSaves } from '../../services/storage'
import type { GardenSyncReceipt } from '../../services/gardenSyncReceipt'

const timeLabel = (value: string) => new Date(value).toLocaleString('en-AU')

function Receipt({ label, receipt }: { label: string; receipt: GardenSyncReceipt }) {
  return <div>
    <p><strong>{label}:</strong> {timeLabel(receipt.at)} · Version {receipt.revision.replaceAll('"', '')}</p>
    <p>{receipt.plantStories} plant stories · {receipt.journalEntries} journal entries · {receipt.gardenNotes} garden notes · {receipt.harvests} harvests · {receipt.photoAttachments} photo attachments</p>
    {receipt.mapFeatures !== undefined && receipt.mappedPlaces !== undefined && <p>{receipt.mapFeatures} map features; {receipt.mappedPlaces} mapped growing places</p>}
  </div>
}

function ConflictCard({ sync, conflict }: { sync: ReturnType<typeof useGardenSync>; conflict: NonNullable<ReturnType<typeof useGardenSync>['conflict']> }) {
  const [choice, setChoice] = useState<'local' | 'linked'>()
  const [confirmed, setConfirmed] = useState(false)
  return <div className="garden-imports-fields" role="region" aria-labelledby="garden-sync-review-title">
    <h3 id="garden-sync-review-title">Both devices changed. Which garden should sync?</h3>
    <p>Neither copy was overwritten. This chooses one whole garden; it doesn't combine edits from both.</p>
    <div>
      <p><strong>On this device:</strong> {conflict.receiptHere.plantStories} plant stories, {conflict.receiptHere.gardenNotes} notes, {conflict.receiptHere.mapFeatures} map features.</p>
      <p><strong>Last uploaded from the linked garden:</strong> {conflict.receiptLinked.plantStories} plant stories, {conflict.receiptLinked.gardenNotes} notes, {conflict.receiptLinked.mapFeatures} map features.</p>
    </div>
    <div className="garden-imports-actions">
      <button type="button" className="secondary-button" aria-pressed={choice === 'local'} disabled={sync.busy} onClick={() => { setChoice('local'); setConfirmed(false) }}>Use this device’s garden</button>
      <button type="button" className="secondary-button" aria-pressed={choice === 'linked'} disabled={sync.busy} onClick={() => { setChoice('linked'); setConfirmed(false) }}>Use the linked garden</button>
    </div>
    {choice && <>
      <p>{choice === 'local'
        ? 'Send this garden to the link. Other devices can then receive it. If another device still has unsent edits, it will ask before replacing them.'
        : 'Replace the garden on this device with the last uploaded linked garden. This does not change the other device.'}</p>
      <button type="button" className="secondary-button" disabled={sync.busy} onClick={() => sync.backupSyncConflict(choice)}>
        {choice === 'local' ? 'Back up the linked copy' : 'Back up this device’s copy'}
      </button>
      {conflict.backedUp === choice && <label className="field-check">
        <input type="checkbox" checked={confirmed} disabled={sync.busy} onChange={event => setConfirmed(event.target.checked)} /> My backup has saved.
      </label>}
      <button type="button" className="secondary-button" disabled={sync.busy || conflict.backedUp !== choice || !confirmed}
        onClick={() => void sync.resolveSyncConflict(choice)}>{choice === 'local' ? 'Send this garden and resume sync' : 'Replace this device’s garden and resume sync'}</button>
    </>}
  </div>
}

export default function GardenSyncPanel({
  sync,
}: {
  sync: ReturnType<typeof useGardenSync>
}) {
  const [showCode, setShowCode] = useState(false)
  const [setupForm, setSetupForm] = useState<'start' | 'join'>()
  const [copyNotice, setCopyNotice] = useState('')
  const [updating, setUpdating] = useState(false)
  const [updateNotice, setUpdateNotice] = useState('')
  const link = sync.link
  if (!sync.enabled) return <section className="garden-imports-paper" aria-labelledby="garden-sync-title">
    <h2 id="garden-sync-title">Link phone and computer</h2>
    <p>Linking is available in the sync pilot. To try it with this garden, save a backup here and open that backup in the pilot app first.</p>
    <a className="secondary-button" href="https://garden-of-mine-sync.jonoandrikki.workers.dev/" target="_blank" rel="noreferrer">Open the sync pilot</a>
  </section>

  return <section className="garden-imports-paper" aria-labelledby="garden-sync-title">
    <h2 id="garden-sync-title">Link phone and computer</h2>
    <p>Sync pilot for garden records and photos. Keep using this app offline and reconnect to sync.</p>
    <p>Sync limit: {gardenPartLimit} MB</p>
    {link ? <>
      <p>Linked on this device.</p>
      {sync.conflict && <ConflictCard key={sync.conflict.key} sync={sync} conflict={sync.conflict} />}
      {sync.lastAgreement ? <p><strong>{sync.lastAgreement.current ? 'Linked version verified:' : 'Last verified match:'}</strong>{' '}
        Version {sync.lastAgreement.revision.replaceAll('"', '')} at {timeLabel(sync.lastAgreement.at)}.
        {!sync.lastAgreement.current && ' This does not confirm the gardens match now.'}</p>
        : <p>No matching version has been verified in this session yet.</p>}
      <p><strong>Last checked this session:</strong> {sync.lastChecked ? timeLabel(sync.lastChecked) : 'No completed check yet.'}</p>
      {link.lastSent && <Receipt label="Last sent from this device" receipt={link.lastSent} />}
      {link.lastReceived && <Receipt label="Last received and saved here" receipt={link.lastReceived} />}
      {!link.lastSent && !link.lastReceived && <p>Previous sync activity: {timeLabel(link.syncedAt)}. A receipt will appear after the next transfer.</p>}
      {(link.lastSent || link.lastReceived) && <p>Send and receive times only change when records actually move. Photo attachments include photos linked more than once. Receipts show the whole transferred garden, not only what changed.</p>}
      <div className="garden-imports-actions">
        <button type="button" className="secondary-button" disabled={sync.busy}
          onClick={() => void sync.syncNow()}>Sync now</button>
        <button type="button" className="secondary-button" aria-expanded={showCode}
          onClick={() => { setCopyNotice(''); setShowCode(value => !value) }}>{showCode ? 'Hide link code' : 'Show link code'}</button>
        <button type="button" className="text-button" disabled={sync.unlinking} onClick={() => {
          setShowCode(false)
          setSetupForm(undefined)
          sync.disconnect()
        }}>{sync.unlinking ? 'Unlinking this device' : 'Unlink this device'}</button>
      </div>
      {showCode && <div className="garden-imports-fields">
        <label>Garden link code
          <input readOnly value={link.code} onFocus={event => event.currentTarget.select()} />
          <small>Paste this in the sync pilot on your other device. Keep the code private.</small>
        </label>
        <div><button type="button" className="secondary-button" onClick={async () => {
          try {
            await navigator.clipboard.writeText(link.code)
            setCopyNotice('Code copied on this device.')
          } catch {
            setCopyNotice('Select the code above and copy it.')
          }
        }}>Copy garden link code</button></div>
        <p role="status">{copyNotice}</p>
      </div>}
    </> : sync.joinConflict ? <div className="garden-imports-fields" role="region" aria-labelledby="garden-sync-conflict-title">
      <h3 id="garden-sync-conflict-title">This browser already has a different garden</h3>
      <p>The other garden arrived. Nothing has been replaced.</p>
      {sync.joinConflict.backupRequested
        ? <p>Once the backup has finished downloading, choose <strong>Replace this browser's garden</strong> to use the linked garden here. Your other device won't change.</p>
        : <p>To use the garden from your other device here, click <strong>Download a backup</strong> first. Then <strong>Replace this browser's garden</strong> will appear. Replacing this copy won't change your other device.</p>}
      <div className="garden-imports-actions">
        <button type="button" className="secondary-button" disabled={sync.busy} onClick={sync.keepBrowserGarden}>Keep this browser’s garden</button>
        <button type="button" className="secondary-button" disabled={sync.busy} onClick={sync.backupBrowserGarden}>Download a backup</button>
        {sync.joinConflict.backupRequested && <button type="button" className="secondary-button" disabled={sync.busy} onClick={sync.replaceBrowserGarden}>Replace this browser’s garden</button>}
      </div>
    </div> : <>
      <form className="garden-imports-fields" onSubmit={event => {
        event.preventDefault()
        const code = String(new FormData(event.currentTarget).get('pilotCode') ?? '')
        setSetupForm('start')
        void sync.connect('start', code)
      }}>
        <h3>Start on the device with your garden</h3>
        <p>Enter the pilot code here. This creates a garden link code for your other device.</p>
        <label>Pilot code<input type="password" name="pilotCode" autoComplete="off" required /></label>
        <div><button type="submit" className="secondary-button" disabled={sync.busy}>Start a linked garden</button></div>
        {setupForm === 'start' && <p role="status">{sync.status || (sync.busy ? 'Preparing your garden.' : '')}</p>}
      </form>
      <form className="garden-imports-fields" onSubmit={event => {
        event.preventDefault()
        const code = String(new FormData(event.currentTarget).get('linkCode') ?? '').trim().toLowerCase()
        setSetupForm('join')
        void sync.connect('join', code)
      }}>
        <h3>Join from your other device</h3>
        <p>If this browser already has a different garden, you’ll get a choice before anything is replaced.</p>
        <label>Garden link code
          <input name="linkCode" autoComplete="off" autoCapitalize="none" spellCheck={false} required
            pattern="gom1-[0-9a-fA-F]{64}" title="Use the full garden link code beginning with gom1-."
            placeholder="gom1-…" />
        </label>
        <div><button className="secondary-button" disabled={sync.busy}>Join a linked garden</button></div>
        {setupForm === 'join' && <p role="status">{sync.status || (sync.busy ? 'Checking the linked garden.' : '')}</p>}
      </form>
    </>}
    {(link || sync.joinConflict || !setupForm) && <p role="status">{sync.status || (sync.busy ? 'Checking garden sync…' : '')}</p>}
    <button type="button" className="text-button" disabled={sync.busy || updating} onClick={async () => {
      if (!navigator.onLine) { setUpdateNotice('Connect to the internet to check for an app update.'); return }
      setUpdating(true)
      setUpdateNotice('')
      try {
        await waitForPendingGardenSaves()
        await (await navigator.serviceWorker?.getRegistration())?.update()
      } catch {
        // A fresh page request can still succeed when the worker update stalls.
      }
      const url = new URL(window.location.href)
      url.searchParams.set('sync-update', String(Date.now()))
      window.location.replace(url.href)
    }}>{updating ? 'Opening the latest app…' : 'Check for app update'}</button>
    {updateNotice && <p role="status">{updateNotice}</p>}
  </section>
}
