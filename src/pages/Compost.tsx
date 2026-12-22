import { useState, type FormEvent, type ReactNode } from 'react'
import MainPageTemplate from '../components/templates/MainPageTemplate'
import type { GardenData, GardenPlan } from '../types'
import type { CompostApplication, CompostBatch, CompostEntry, CompostRecords, CompostSetup } from '../types/compost'
import type { AppPage } from '../types/navigation'
import { localWeatherDate } from '../utils/weatherReadings'
import { shiftWeatherDate } from '../utils/localWeatherForecast'
import { getCompostFillEstimate, isCompostFillDate, withCompostFillEstimate } from '../utils/compostFill'
import '../css/pages/compost.css'

const emptyRecords: CompostRecords = { setups: [], batches: [], entries: [], transfers: [], applications: [] }
const id = () => crypto.randomUUID()
const active = (batch: CompostBatch) => !batch.finished && !batch.emptied
const value = (form: FormData, key: string) => String(form.get(key) ?? '').trim()
const actions = ['Added material', 'Turned or aerated', 'Added water', 'Covered it', 'Uncovered it', 'Other']
const elapsed = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000)
const batchName = (records: CompostRecords, batch: CompostBatch) =>
  (records.setups.find(setup => setup.id === batch.setupId)?.name ?? 'Compost') + ' · ' + batch.started

interface SaveProps {
  garden: GardenData
  save: (garden: GardenData) => Promise<boolean>
}

function EntryForm({ children, submit, label, onCancel, clearLabel }: {
  children: ReactNode
  submit: (form: FormData, clear: boolean) => Promise<boolean>
  clearLabel?: string
  label: string
  onCancel?: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const element = event.currentTarget
    setBusy(true)
    setError('')
    try {
      const clear = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'clear-estimate'
      if (await submit(new FormData(element), clear)) element.reset()
      else setError('Could not save. Please try again.')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save. Please try again.')
    } finally {
      setBusy(false)
    }
  }
  return <form onSubmit={handleSubmit} className="compost-form">
    <fieldset disabled={busy}>{children}<div className="compost-row">
      <button className="primary-button" type="submit">{busy ? 'Saving.' : label}</button>
      {clearLabel && <button className="secondary-button" type="submit" value="clear-estimate" formNoValidate>{clearLabel}</button>}
      {onCancel && <button className="secondary-button" type="button" onClick={onCancel}>Cancel</button>}
    </div></fieldset>
    {error && <p role="alert">{error}</p>}
  </form>
}

function Options({ values, placeholder = 'Choose if useful' }: { values: string[]; placeholder?: string }) {
  return <><option value="">{placeholder}</option>{values.map(option => <option key={option}>{option}</option>)}</>
}

function DateField({ min, date }: { min?: string; date?: string }) {
  return <label>Date <input name="date" type="date" required min={min} max={localWeatherDate()} defaultValue={date || localWeatherDate()} /></label>
}

function photoData(file: File): Promise<string> {
  if (file.size > 2_000_000) throw new Error('Choose a photo smaller than 2 MB.')
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
    throw new Error('Choose a JPEG, PNG, WebP or GIF photo.')
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Could not read that photo.'))
    reader.readAsDataURL(file)
  })
}

const entryKinds: Record<CompostEntry['kind'], string> = {
  check: 'Check-in', addition: 'Material added', harvest: 'Partial harvest',
}

function EntryFields({ batch, entry }: { batch: CompostBatch; entry?: CompostEntry }) {
  const entryActions = [...new Set([...actions, ...(entry?.actions ?? [])])]
  return <>
    <label>Entry <select name="kind" defaultValue={entry?.kind}>
      {Object.entries(entryKinds).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
    </select></label>
    <DateField min={batch.started} date={entry?.date} />
    <label>Temperature <select name="temperature" defaultValue={entry?.temperature}><Options values={['Cold', 'Warm', 'Hot', 'Too hot']} /></select></label>
    <div className="compost-row">
      <label>Thermometer reading <input name="reading" type="number" step="any" defaultValue={entry?.reading} /></label>
      <label>Unit <select name="unit" defaultValue={entry?.unit}><option>°C</option><option>°F</option></select></label>
    </div>
    <label>Moisture <select name="moisture" defaultValue={entry?.moisture}><Options values={['Too dry', 'About right', 'Too wet']} /></select></label>
    <fieldset className="compost-targets"><legend>What I did</legend>{entryActions.map(action =>
      <label key={action}><input type="checkbox" name="action" value={action} defaultChecked={entry?.actions?.includes(action)} />{action}</label>)}</fieldset>
    <label>Notes or materials added <textarea name="note" defaultValue={entry?.note} /></label>
    {entry?.photo && <label><input type="checkbox" name="removePhoto" /> Remove saved photo</label>}
    <label>{entry?.photo ? 'Replace photo (optional)' : 'Photo'} <input name="photo" type="file" accept="image/jpeg,image/png,image/webp,image/gif" /></label>
  </>
}

async function readEntry(form: FormData, batchId: string, existing?: CompostEntry): Promise<CompostEntry> {
  const file = form.get('photo')
  const photo = file instanceof File && file.size ? await photoData(file) : form.has('removePhoto') ? undefined : existing?.photo
  return {
    ...existing, id: existing?.id ?? id(), batchId, photo,
    date: value(form, 'date'), kind: value(form, 'kind') as CompostEntry['kind'],
    temperature: value(form, 'temperature'), reading: value(form, 'reading'),
    unit: value(form, 'unit'), moisture: value(form, 'moisture'),
    actions: form.getAll('action').map(String), note: value(form, 'note'),
  }
}

function BatchHistoryEntry({ batch, entry, saveEntry }: {
  batch: CompostBatch
  entry: CompostEntry
  saveEntry: (entry: CompostEntry) => Promise<boolean>
}) {
  const [editing, setEditing] = useState(false)
  return <li className="compost-history-entry">
    {[entry.date, entryKinds[entry.kind], entry.temperature, entry.reading && entry.reading + ' ' + entry.unit,
      entry.moisture, entry.actions?.join(', ')].filter(Boolean).join(' · ')}
    {entry.note && <p>{entry.note}</p>}
    {entry.photo && <img src={entry.photo} alt="Photo from this compost entry" loading="lazy" />}
    {editing ? <EntryForm label="Save changes" onCancel={() => setEditing(false)} submit={async form => {
      const saved = await saveEntry(await readEntry(form, batch.id, entry))
      if (saved) setEditing(false)
      return saved
    }}><EntryFields batch={batch} entry={entry} /></EntryForm>
      : <button className="secondary-button" type="button" onClick={() => setEditing(true)}>Edit entry</button>}
  </li>
}

export function CompostHistory({ garden, plantId, bedId, openBatch }: {
  garden: GardenData
  plantId?: string
  bedId?: string
  openBatch: (batchId: string) => void
}) {
  const records = garden.compost ?? emptyRecords
  const applications = records.applications.filter(item =>
    plantId ? item.plantIds.includes(plantId) : item.bedId === bedId)
  return <ul>{applications.slice().sort((a, b) => b.date.localeCompare(a.date)).map(item => {
    const batch = records.batches.find(candidate => candidate.id === item.batchId)
    return <li key={item.id}>
      {item.date} · {item.material}{item.bedId && plantId ? ' · Applied to this bed' : ''}
      {item.amount && ' · ' + item.amount}
      {batch && <> · <button className="secondary-button" type="button" onClick={() => openBatch(batch.id)}>{batchName(records, batch)}</button></>}
      {item.note && <p>{item.note}</p>}
    </li>
  })}</ul>
}

export function CompostApplicationForm({ garden, save, batchId, plantId, bedId }: SaveProps & {
  batchId?: string
  plantId?: string
  bedId?: string
}) {
  const records = garden.compost ?? emptyRecords
  const [material, setMaterial] = useState<CompostApplication['material']>('Compost')
  const [target, setTarget] = useState('plants')
  return <EntryForm label="Save application" submit={form => {
    const selectedBed = bedId || value(form, 'bed')
    const date = value(form, 'date')
    const sourceId = batchId || value(form, 'batch')
    const batch = records.batches.find(item => item.id === sourceId)
    if (batch && date < (material === 'Compost' ? batch.finished ?? batch.started : batch.started)) {
      throw new Error('Choose a date on or after the source batch date.')
    }
    if (material === 'Compost' && !batch?.finished) throw new Error('Choose a finished compost batch.')
    const plantIds = plantId ? [plantId] : selectedBed
      ? garden.plantStories.filter(plant => {
          const location = plant.growingHistory?.filter(entry => entry.startedDate.slice(0, 10) <= date)
            .slice().sort((a, b) => b.startedDate.localeCompare(a.startedDate))[0]
          return !plant.isArchived && plant.plantedDate.slice(0, 10) <= date &&
            (!plant.completedAt || plant.completedAt.slice(0, 10) >= date) &&
            (location ? (!location.endedDate || location.endedDate.slice(0, 10) >= date) && location.growingPlaceId === selectedBed
              : !plant.growingHistory?.length && plant.currentGrowingPlaceId === selectedBed)
        }).map(plant => plant.id)
      : form.getAll('plant').map(String)
    if (!selectedBed && !plantIds.length) throw new Error('Choose a plant or bed.')
    const application: CompostApplication = {
      id: id(), batchId: sourceId || undefined, date, material, plantIds,
      bedId: selectedBed || undefined, amount: value(form, 'amount'), note: value(form, 'note'),
    }
    return save({ ...garden, compost: { ...records, applications: [...records.applications, application] } })
  }}>
    <DateField />
    <label>Material <select value={material} onChange={event => setMaterial(event.target.value as CompostApplication['material'])}>
      <option>Compost</option><option>Compost tea</option>
    </select></label>
    {!batchId && <label>Source batch <select name="batch" key={material} required={material === 'Compost'}>
      <option value="">{material === 'Compost tea' ? 'Unknown or untracked' : 'Choose finished compost'}</option>
      {records.batches.filter(batch => batch.finished || material === 'Compost tea').map(batch =>
        <option key={batch.id} value={batch.id}>{batchName(records, batch)}</option>)}
    </select></label>}
    {!plantId && !bedId && <>
      <label>Apply to <select value={target} onChange={event => setTarget(event.target.value)}>
        <option value="plants">Selected plants</option><option value="bed">Whole bed or growing place</option>
      </select></label>
      {target === 'bed' ? <label>Growing place <select name="bed" required>
        <option value="">Choose a place</option>
        {garden.growingPlaces.map(place => <option key={place.id} value={place.id}>{place.name}</option>)}
      </select></label> : <fieldset className="compost-targets"><legend>Plants</legend>
        {garden.plantStories.filter(plant => !plant.isArchived).map(plant =>
          <label key={plant.id}><input type="checkbox" name="plant" value={plant.id} />{plant.displayName || plant.plantName}</label>)}
      </fieldset>}
    </>}
    <label>Amount <input name="amount" placeholder="e.g. two scoops" /></label>
    <label>Notes <textarea name="note" /></label>
  </EntryForm>
}

export function CompostTour() {
  const [step, setStep] = useState(0)
  const steps = [
    ['Start a batch', 'In Satchel → Compost, add a setup called Kitchen Bokashi. Start a batch and write “mostly kitchen scraps”.'],
    ['Seal and check', 'Record the date you sealed it and add a 14-day check to Calendar. On a compost batch, log observations like “Too wet”, what you changed, and when to check again.'],
    ['Transfer to the tumbler', 'Choose Transfer contents. Pick an empty tumbler to start a linked batch, or choose a tumbler with a batch already filling. Both batches show the transfer.'],
    ['Follow it to your plant', 'Mark the tumbler batch finished, then log an application to your Meyer lemon. In the lemon’s Plant Story, open Compost applications and follow the link back to the tumbler and its bokashi source.'],
  ]
  return <details className="compost-panel">
    <summary>Compost walkthrough</summary>
    <h3>{steps[step][0]}</h3><p>{steps[step][1]}</p>
    <p>Example {step + 1} of {steps.length}</p>
    {step > 0 && <button className="secondary-button" type="button" onClick={() => setStep(step - 1)}>Back</button>}
    <button className="secondary-button" type="button" onClick={() => setStep((step + 1) % steps.length)}>
      {step === steps.length - 1 ? 'Replay' : 'Next'}
    </button>
  </details>
}

export default function Compost({ garden, save, onNavigate, batchId, openBatch, openPlant, openBed, openIngredient, openReminder, journeyBackLabel, onBack, onHome }: SaveProps & {
  onNavigate: (page: AppPage) => void
  batchId: string | null
  openBatch: (batchId: string) => void
  openPlant: (id: string) => void
  openBed: (id: string) => void
  openIngredient: (id: string) => void
  openReminder: (id: string, date: string) => void
  journeyBackLabel: string | null
  onBack: () => void
  onHome: () => void
}) {
  const records = garden.compost ?? emptyRecords
  const batch = records.batches.find(item => item.id === batchId)
  const setup = records.setups.find(item => item.id === batch?.setupId)
  const applications = records.applications.filter(item => item.batchId === batch?.id)
  const update = (change: Partial<CompostRecords>, extra: Partial<GardenData> = {}) =>
    save({ ...garden, ...extra, compost: { ...records, ...change } })
  const updateBatch = (change: Partial<CompostBatch>) =>
    records.batches.map(item => item.id === batchId ? { ...item, ...change } : item)
  const getReminder = (batchId: string) => garden.plans?.find(plan => plan.id === 'compost-' + batchId)
  const reminder = batch && getReminder(batch.id)
  function reminderPlans(batch: CompostBatch, date: string): GardenPlan[] {
    const previous = getReminder(batch.id)
    const plans = (garden.plans ?? []).filter(plan => plan.id !== 'compost-' + batch.id)
    if (!date) return plans
    const now = new Date().toISOString()
    return [...plans, {
      id: 'compost-' + batch.id, kind: 'garden-task', date, status: 'planned',
      title: 'Check ' + (setup?.name ?? 'compost'), notes: 'Compost batch started ' + batch.started,
      createdAt: previous?.createdAt ?? now, updatedAt: now,
    }]
  }

  function clearPendingReminder(batch: CompostBatch) {
    return getReminder(batch.id)?.status === 'planned' ? { plans: reminderPlans(batch, '') } : {}
  }

  async function saveSetup(form: FormData, existing?: CompostSetup) {
    const name = value(form, 'name')
    const method = value(form, 'method')
    if (!name || !method) throw new Error('Enter a name and method.')
    const updated = { id: existing?.id ?? id(), name, method, location: value(form, 'location'), continuous: form.has('continuous') }
    return update({ setups: existing ? records.setups.map(item => item.id === existing.id ? updated : item) : [...records.setups, updated] })
  }

  return <MainPageTemplate
    activePage="compost"
    onNavigate={onNavigate}
    pageId="compost-top"
    className={batch ? 'compost-page garden-detail-page' : 'compost-page garden-category-page'}
    title={batch ? batchName(records, batch) : 'Compost'}
    eyebrow={batch ? 'Compost' : undefined}
    journeyBackLabel={journeyBackLabel ? 'Back to ' + journeyBackLabel : null}
    onJourneyBack={onBack}
    homeLabel={batch ? 'Compost Home' : undefined}
    onHome={onHome}
    navigationAriaLabel="Compost navigation"
  >
      {batch && setup ? <>
        <section className="compost-panel compost-batch-heading">
          <p>{setup.method}{setup.location && ' · ' + setup.location} · {batch.emptied ? 'Transferred out' : batch.finished ? 'Finished' : batch.sealed ? 'Sealed / resting' : setup.continuous ? 'Continuous' : 'Filling'}</p>
          <p>{elapsed(batch.started, batch.finished || batch.emptied || localWeatherDate())} days since filling started
            {batch.sealed && ' · Sealed ' + batch.sealed}
            {batch.finished && ' · Finished ' + batch.finished}
            {batch.emptied && ' · Emptied ' + batch.emptied}</p>
        </section>
        <BatchFillEstimate batch={batch} onSave={updated => update({
          batches: records.batches.map(item => item.id === updated.id ? updated : item),
        })} />
        <details className="compost-panel"><summary>Mostly made of {batch.materials || '— add materials'}</summary>
          <EntryForm key={batch.materials} label="Save materials" submit={form => update({ batches: updateBatch({ materials: value(form, 'materials') }) })}>
            <label>Main materials <textarea name="materials" defaultValue={batch.materials} /></label>
          </EntryForm>
        </details>
        {records.entries.some(entry => entry.batchId === batch.id) &&
          <button className="secondary-button" type="button" onClick={() => {
            const history = document.getElementById('compost-batch-history')
            history?.scrollIntoView({ block: 'start' })
            history?.focus({ preventScroll: true })
          }}>View or edit past entries</button>}
        {active(batch) && <>
          <details className="compost-panel"><summary>Log a check-in, addition or harvest</summary>
            <EntryForm label="Save entry" submit={async form => {
              const check = value(form, 'check')
              const entry = await readEntry(form, batch.id)
              if (check && check < entry.date) throw new Error('Choose a follow-up on or after this entry.')
              return update({ entries: [...records.entries, entry] }, check ? { plans: reminderPlans(batch, check) } : {})
            }}>
              <EntryFields batch={batch} />
              <label>Check again on <input name="check" type="date" /></label>
            </EntryForm>
          </details>
          <details className="compost-panel"><summary>{batch.sealed ? 'Edit sealed date' : 'Seal or stop adding'}</summary>
            <EntryForm key={batch.sealed ?? ''} label="Save sealed date" submit={form => {
              const date = value(form, 'date')
              const days = value(form, 'days')
              return update({ batches: updateBatch({ sealed: date }) },
                days ? { plans: reminderPlans(batch, shiftWeatherDate(date, Number(days))) } : {})
            }}>
              <label>Sealed date <input type="date" name="date" required min={batch.started} max={localWeatherDate()} defaultValue={batch.sealed || localWeatherDate()} /></label>
              <label>Check after this many days <input name="days" type="number" min="1" max="365" defaultValue={setup.method.toLowerCase() === 'bokashi' && !batch.sealed ? 14 : ''} /></label>
            </EntryForm>
          </details>
          <details className="compost-panel"><summary>Calendar check date{reminder?.status === 'planned' ? ' · ' + reminder.date : ''}</summary>
            {reminder && <button className="secondary-button" type="button" onClick={() => openReminder(reminder.id, reminder.date)}>Open in Calendar</button>}
            <EntryForm key={getReminder(batch.id)?.date ?? ''} label="Save check date" submit={form =>
              update({}, { plans: reminderPlans(batch, value(form, 'check')) })}>
              <label>Check date <input name="check" type="date" min={batch.started} defaultValue={getReminder(batch.id)?.date} /></label>
              <p>Clear the date to remove the reminder.</p>
            </EntryForm>
          </details>
          <details className="compost-panel"><summary>Transfer contents</summary>
            {records.setups.length < 2 ? <p>Add another compost setup before transferring.</p> :
              <EntryForm label="Save transfer" submit={async form => {
                const destination = value(form, 'destination')
                const date = value(form, 'date')
                const portion = value(form, 'portion')
                const receiving = records.batches.find(item => item.setupId === destination && active(item))
                if (receiving && date < receiving.started) throw new Error('The transfer date is before the receiving batch started.')
                if (date < (batch.sealed ?? batch.started)) throw new Error('The transfer date is before the source batch was sealed.')
                const target = receiving ?? { id: id(), setupId: destination, started: date, materials: '' }
                const batches = portion === 'All contents' ? updateBatch({ emptied: date }) : records.batches
                const saved = await update({
                  batches: receiving ? batches : [...batches, target],
                  transfers: [...records.transfers, { id: id(), from: batch.id, to: target.id, date, portion, note: value(form, 'note') }],
                }, portion === 'All contents' ? clearPendingReminder(batch) : {})
                if (saved) openBatch(target.id)
                return saved
              }}>
                <DateField min={batch.sealed ?? batch.started} />
                <label>Destination <select name="destination" required><option value="">Choose a setup</option>
                  {records.setups.filter(item => item.id !== setup.id).map(item =>
                    <option key={item.id} value={item.id}>{item.name}{records.batches.some(candidate => candidate.setupId === item.id && active(candidate)) ? ' · existing batch' : ' · start new batch'}</option>)}
                </select></label>
                <label>How much <select name="portion"><option>All contents</option><option>Part of the batch</option></select></label>
                <label>Amount or notes <textarea name="note" /></label>
              </EntryForm>}
          </details>
          <details className="compost-panel"><summary>Mark finished</summary>
            <EntryForm label="Mark finished" submit={form =>
              update({ batches: updateBatch({ finished: value(form, 'date') }) }, clearPendingReminder(batch))}>
              <DateField min={batch.sealed ?? batch.started} />
            </EntryForm>
          </details>
        </>}
        {batch.finished && <details className="compost-panel"><summary>Homemade ingredient</summary>
          {garden.ingredients?.some(item => item.id === batch.ingredientId) ?
            <button className="secondary-button" type="button" onClick={() => openIngredient(batch.ingredientId!)}>Open Library ingredient</button> :
            <EntryForm label="Save to Library" submit={form => {
              const name = value(form, 'name')
              if (!name) throw new Error('Enter an ingredient name.')
              const now = new Date().toISOString()
              const ingredientId = id()
              const notes = [batch.materials, value(form, 'note')].filter(Boolean).join('\n')
              return update({ batches: updateBatch({ ingredientId }) }, { ingredients: [
                ...(garden.ingredients ?? []), { id: ingredientId, name, category: 'compost', source: 'Homemade', notes, createdAt: now, updatedAt: now },
              ] })
            }}>
              <label>Name <input name="name" required defaultValue={batchName(records, batch)} /></label>
              <label>Intended use or test results <textarea name="note" /></label>
            </EntryForm>}
        </details>}
        <section className="compost-panel">
          <h3 id="compost-batch-history" tabIndex={-1}>Batch history</h3>
          <ul>
            <li>{batch.started} · Started filling</li>
            {batch.sealed && <li>{batch.sealed} · Sealed or stopped adding</li>}
            {records.entries.filter(item => item.batchId === batch.id).slice().sort((a, b) => a.date.localeCompare(b.date)).map(entry =>
              <BatchHistoryEntry key={entry.id} batch={batch} entry={entry} saveEntry={updated =>
                update({ entries: records.entries.map(item => item.id === updated.id ? updated : item) })} />)}
            {records.transfers.filter(item => item.from === batch.id || item.to === batch.id).map(transfer => {
              const incoming = transfer.to === batch.id
              const other = records.batches.find(item => item.id === (incoming ? transfer.from : transfer.to))
              return <li key={transfer.id}>{transfer.date} · {transfer.portion} {incoming ? 'from' : 'to'}{' '}
                {other && <button className="secondary-button" type="button" onClick={() => openBatch(other.id)}>{batchName(records, other)}</button>}
                {transfer.note && <p>{transfer.note}</p>}
              </li>
            })}
            {batch.finished && <li>{batch.finished} · Marked finished</li>}
          </ul>
          <h3>Where it went in the garden</h3>
          {!applications.length && <p>{batch.finished
            ? 'No applications recorded for this batch yet.'
            : 'Applications will appear here when you use this batch on a plant or bed.'}</p>}
          {batch.finished && <details><summary>Log compost application</summary>
            <CompostApplicationForm garden={garden} save={save} batchId={batch.id} />
          </details>}
          {!!applications.length && <ul>{applications.map(application => {
            const bed = garden.growingPlaces.find(place => place.id === application.bedId)
            const plants = garden.plantStories.filter(plant => application.plantIds.includes(plant.id))
            return <li key={application.id}>{[application.date, application.material, application.amount].filter(Boolean).join(' · ')}
              {bed && <button className="secondary-button" type="button" onClick={() => openBed(bed.id)}>{bed.name} (whole bed)</button>}
              {plants.map(plant => <button className="secondary-button" type="button" key={plant.id} onClick={() => openPlant(plant.id)}>{plant.displayName || plant.plantName}</button>)}
              {application.note && <p>{application.note}</p>}
            </li>
          })}</ul>}
        </section>
      </> : <>
        <CompostTour />
        <details className="compost-panel" open={!records.setups.length}><summary>Add a compost setup</summary>
          <EntryForm label="Add setup" submit={form => saveSetup(form)}><SetupFields /></EntryForm>
        </details>
        {records.setups.map(item => {
          const batches = records.batches.filter(candidate => candidate.setupId === item.id).slice().reverse()
          return <section className="compost-panel" key={item.id}>
            <h2>{item.name}</h2><p>{[item.method, item.location, item.continuous && 'Continuous'].filter(Boolean).join(' · ')}</p>
            {batches.map(candidate => {
              const reminder = getReminder(candidate.id)
              const fill = active(candidate) ? getCompostFillEstimate(candidate) : undefined
              return <div className="compost-batch-row" key={candidate.id}>
                <button className="secondary-button" type="button" onClick={() => openBatch(candidate.id)}>{candidate.started} · {candidate.emptied ? 'Transferred out' : candidate.finished ? 'Finished' : candidate.sealed ? 'Sealed / resting' : item.continuous ? 'Continuous' : 'Filling'}</button>
                <span>{elapsed(candidate.started, candidate.finished || candidate.emptied || localWeatherDate())} days
                  {candidate.materials && ' · ' + candidate.materials}
                  {reminder?.status === 'planned' && ' · Check ' + reminder.date}</span>
                {active(candidate) && (fill ? <span className="compost-fill-value">
                  Estimated {fill.percent}% full · {formatFillDate(fill.recordedOn)}
                </span> : <span className="compost-fill-unknown">Fullness not recorded</span>)}
              </div>
            })}
            {!batches.some(active) && <details><summary>Start a batch</summary>
              <EntryForm label="Start batch" submit={async form => {
                const newBatch = { id: id(), setupId: item.id, started: value(form, 'date'), materials: value(form, 'materials') }
                const saved = await update({ batches: [...records.batches, newBatch] })
                if (saved) openBatch(newBatch.id)
                return saved
              }}>
                <DateField /><label>Mostly made of <textarea name="materials" placeholder="e.g. leaves and clippings" /></label>
              </EntryForm>
            </details>}
            <details><summary>Edit setup or location</summary>
              <EntryForm key={[item.name, item.method, item.location, item.continuous].join('|')} label="Save setup" submit={form => saveSetup(form, item)}>
                <SetupFields setup={item} />
              </EntryForm>
            </details>
          </section>
        })}
        <details className="compost-panel"><summary>Log compost or tea used in the garden</summary>
          <CompostApplicationForm garden={garden} save={save} />
        </details>
      </>}
  </MainPageTemplate>
}

function formatFillDate(date: string): string {
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(date + 'T12:00:00Z'))
}

function BatchFillEstimate({ batch, onSave }: {
  batch: CompostBatch
  onSave: (updated: CompostBatch) => Promise<boolean>
}) {
  const fill = getCompostFillEstimate(batch)
  const today = localWeatherDate()
  const ended = batch.emptied ?? batch.finished
  const latestDate = isCompostFillDate(ended) && ended < today ? ended : today
  const earliestDate = isCompostFillDate(batch.started) && batch.started <= latestDate ? batch.started : undefined
  const formKey = fill ? fill.percent + ':' + fill.recordedOn : 'unrecorded'
  return <details className="compost-panel compost-fill-panel">
    <summary>Fullness estimate{fill ? ' · ' + fill.percent + '% full' : ' · Not recorded'}</summary>
    {fill && <p className="compost-fill-value">Last estimated on {formatFillDate(fill.recordedOn)}.</p>}
    <p>Optional: estimate how much of this bin or chamber is filled. Fullness doesn’t tell you whether the compost is ready.</p>
    <EntryForm key={formKey} label="Save fullness estimate" clearLabel={fill ? 'Clear fullness estimate' : undefined}
      submit={async (form, clear) => {
        if (clear) return onSave(withCompostFillEstimate(batch))
        const raw = value(form, 'fill')
        if (!raw) return fill ? onSave(withCompostFillEstimate(batch)) : true
        const recordedOn = value(form, 'fill-date')
        if (!isCompostFillDate(recordedOn) || (earliestDate && recordedOn < earliestDate) || recordedOn > latestDate) {
          throw new Error('Choose a date within this batch’s recorded dates.')
        }
        const percent = Number(raw)
        return onSave(withCompostFillEstimate(batch, { percent, recordedOn }))
      }}>
      <label>Percent full (optional)
        <input name="fill" type="number" min="0" max="100" step="1" inputMode="numeric"
          placeholder="e.g. 75" defaultValue={fill?.percent} />
      </label>
      <label>Estimated on
        <input name="fill-date" type="date" min={earliestDate} max={latestDate} defaultValue={fill?.recordedOn ?? latestDate} />
      </label>
    </EntryForm>
  </details>
}

function SetupFields({ setup }: { setup?: CompostSetup }) {
  const methodListId = 'compost-methods-' + (setup?.id ?? 'new')
  return <>
    <label>Name <input name="name" required defaultValue={setup?.name} placeholder="e.g. Large Bin 2" /></label>
    <label>Method <input name="method" list={methodListId} required defaultValue={setup?.method} placeholder="Choose or type a method" /></label>
    <label>Location <input name="location" defaultValue={setup?.location} /></label>
    <label><input type="checkbox" name="continuous" defaultChecked={setup?.continuous} /> Continuous setup</label>
    <datalist id={methodListId}>{['Bokashi', 'Tumbler', 'Bin', 'Bay', 'Pile', 'Leaf mould', 'Trench', 'Worm farm'].map(method =>
      <option key={method} value={method} />)}</datalist>
  </>
}
