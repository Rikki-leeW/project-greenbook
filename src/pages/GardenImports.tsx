import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import FunctionPageTemplate from '../components/templates/FunctionPageTemplate'
import type {
  GardenData, GardenImportAction, GardenImportBatch, GardenImportItem, KnowledgeRelationship,
} from '../types'
import type { AppPage } from '../types/navigation'
import {
  MAX_IMPORT_PHOTOS, MAX_TRANSCRIPT_LENGTH, approveGardenImport, canAttachImportedPhoto, datesMentionedIn, knownImportPhotoFingerprints,
  importRecordKey, makeManualImportItem, prepareConversationImport, preparePhotoImport,
  suggestImportRelationships, updateImportItem,
} from '../utils/gardenImports'
import { getInvestigationSources } from '../utils/investigationEvidence'
import type { InvestigationSource } from '../utils/investigationEvidence'
import '../css/pages/garden-imports.css'

interface Props {
  gardenData: GardenData
  selectedBatchId: string | null
  initialItemId?: string | null
  journeyBackLabel?: string | null
  onBack?: () => void
  onNavigate: (page: AppPage) => void
  onSelect: (id: string | null, itemId?: string) => void
  onSave: (garden: GardenData) => void
  onOpenRecord: (type: KnowledgeRelationship['targetType'], id: string) => void
}

const ACTIONS: Record<GardenImportAction, string> = {
  observation: 'New Garden Observation',
  journal: 'New Journal moment (Plant Story update)',
  treatment: 'New Journal treatment',
  investigation: 'New Sprig Investigation',
  link: 'Link to an existing record',
  attach: 'Attach photo to an existing record',
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : 'Sprig could not finish this action.'
}

function countLabel(batch: GardenImportBatch): string {
  const pending = batch.items.filter(item => item.status === 'pending').length
  const approved = batch.items.filter(item => item.status === 'approved').length
  return `${pending} to review · ${approved} approved`
}

export default function GardenImports({
  gardenData, selectedBatchId, initialItemId, journeyBackLabel, onBack, onNavigate, onSelect, onSave, onOpenRecord,
}: Props) {
  const batches = gardenData.gardenImportBatches ?? []
  const selected = batches.find(batch => batch.id === selectedBatchId)
  const [mode, setMode] = useState<'conversation' | 'photos'>('conversation')
  const [title, setTitle] = useState('')
  const [transcript, setTranscript] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [working, setWorking] = useState(false)
  const [prepared, setPrepared] = useState<GardenImportBatch | null>(null)
  const [notice, setNotice] = useState('')
  const [issues, setIssues] = useState<string[]>([])
  const [error, setError] = useState('')
  const [itemId, setItemId] = useState<string | null>(initialItemId ?? null)
  const [manualExcerpt, setManualExcerpt] = useState('')
  const [renaming, setRenaming] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const sources = useMemo<InvestigationSource[]>(() => [
    ...getInvestigationSources(gardenData),
    ...(gardenData.gardenInvestigations ?? []).map(item => ({
      targetType: 'investigation' as const, targetId: item.id, label: item.title, group: 'Sprig Investigations',
    })),
  ], [gardenData])
  const current = selected?.items.find(item => item.id === itemId) ??
    selected?.items.find(item => item.status === 'pending') ?? selected?.items[0]
  const duplicateConversation = prepared?.kind === 'conversation'
    ? batches.find(batch => batch.kind === 'conversation' && batch.fingerprint === prepared.fingerprint) : undefined

  function saveBatch(batch: GardenImportBatch) {
    onSave({ ...gardenData, gardenImportBatches: batches.some(item => item.id === batch.id)
      ? batches.map(item => item.id === batch.id ? batch : item)
      : [...batches, batch],
    })
  }

  async function prepare(event: FormEvent) {
    event.preventDefault()
    setWorking(true)
    setPrepared(null)
    setNotice('')
    setIssues([])
    setError('')
    try {
      if (mode === 'conversation') {
        const batch = await prepareConversationImport(transcript, title)
        setPrepared(batch)
      } else {
        const { batch, messages } = await preparePhotoImport(files, title, gardenData)
        if (batch.items.length) setPrepared(batch)
        else setNotice('No new photos were added to the review.')
        setIssues(messages)
      }
    } catch (cause) {
      setError(message(cause))
    } finally {
      setWorking(false)
    }
  }

  function keepPrepared() {
    if (!prepared) return
    if (duplicateConversation) {
      onSelect(duplicateConversation.id)
      return
    }
    const knownPhotos = knownImportPhotoFingerprints(gardenData)
    const batch = prepared.kind === 'photos' ? { ...prepared, items: prepared.items.filter(
      item => item.photo && !knownPhotos.has(item.photo.fingerprint),
    ) } : prepared
    if (batch.kind === 'photos' && !batch.items.length) {
      setNotice('These photos are already in your garden or a saved review.')
      setPrepared(null)
      return
    }
    // The review source is saved separately from its unapproved suggestions.
    saveBatch(batch)
    onSelect(batch.id, batch.items[0]?.id)
  }

  function addExcerpt(event: FormEvent) {
    event.preventDefault()
    if (!selected) return
    setError('')
    try {
      const item = makeManualImportItem(selected, manualExcerpt)
      saveBatch({ ...selected, items: [...selected.items, item] })
      setItemId(item.id)
      onSelect(selected.id, item.id)
      setManualExcerpt('')
    } catch (cause) {
      setError(message(cause))
    }
  }

  function removeBatch(batch: GardenImportBatch) {
    if (!window.confirm(`Delete “${batch.title}” and its review history? Garden records already saved from it will be kept.`)) return
    onSave({ ...gardenData, gardenImportBatches: batches.filter(item => item.id !== batch.id) })
    onSelect(null)
  }

  function removeItem(batch: GardenImportBatch, item: GardenImportItem) {
    if (!window.confirm('Delete this item from the review? The original conversation and any saved garden record will be kept.')) return
    saveBatch({ ...batch, items: batch.items.filter(candidate => candidate.id !== item.id) })
    setItemId(null)
    onSelect(batch.id)
  }

  return (
    <FunctionPageTemplate activePage="garden-imports" onNavigate={onNavigate} pageId="garden-imports-top"
      className="garden-category-page garden-imports-page" eyebrow="Garden Imports"
      title={selected?.title ?? 'Bring your garden history in'}
      intro={selected ? countLabel(selected) : 'Bring in a past conversation or phone photos and decide what belongs in your garden.'}
      journeyBackLabel={journeyBackLabel} onJourneyBack={onBack}
      homeLabel={selected ? 'All imports' : undefined} onHome={selected ? () => onSelect(null) : undefined}>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {!selected && <>
        <section className="garden-imports-paper">
          <h2>Start an import</h2>
          <div className="garden-imports-actions">
            <button type="button" className="secondary-button" aria-pressed={mode === 'conversation'}
              disabled={working} onClick={() => { setMode('conversation'); setPrepared(null); setError(''); setNotice(''); setIssues([]) }}>Paste a conversation</button>
            <button type="button" className="secondary-button" aria-pressed={mode === 'photos'}
              disabled={working} onClick={() => { setMode('photos'); setPrepared(null); setError(''); setNotice(''); setIssues([]) }}>Choose photos</button>
          </div>
          <form className="garden-imports-fields" onSubmit={prepare}>
            <label>Import title (optional)<input value={title} disabled={working}
              onChange={event => { setTitle(event.target.value); setPrepared(null) }} /></label>
            {mode === 'conversation' ? <>
              <label>Conversation text<textarea rows={8} required disabled={working} maxLength={MAX_TRANSCRIPT_LENGTH}
                value={transcript} onChange={event => { setTranscript(event.target.value); setPrepared(null) }} /></label>
              <p>Paste the full discussion. Speaker labels like “You said:” and “ChatGPT said:” help Sprig distinguish your words. Review any unlabelled excerpts before saving them.</p>
            </> : <>
              <label>Phone photos<input type="file" accept="image/*" multiple disabled={working}
                onChange={event => { setFiles(Array.from(event.target.files ?? [])); setPrepared(null) }} /></label>
              <p>Choose up to {MAX_IMPORT_PHOTOS} at a time. Sprig keeps a smaller copy for the garden and reads any supported camera capture date before resizing.</p>
              {files.length > 0 && <p>{files.length} selected</p>}
            </>}
            <div><button type="submit" className="journal-add-button" disabled={working || (mode === 'photos' && !files.length)}>
              {working ? 'Preparing review…' : 'Prepare for review'}
            </button></div>
          </form>
          {issues.length > 0 && <ul aria-label="Files needing attention">{issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul>}
          {prepared && <div>
            <p>{duplicateConversation ? 'This conversation is already saved.' : prepared.items.length ? `${prepared.items.length} suggested ${prepared.items.length === 1 ? 'item' : 'items'} ready for review.`
              : 'The source is ready. You can choose excerpts yourself in the review.'}</p>
            <button type="button" className="secondary-button" onClick={keepPrepared}>
              {duplicateConversation ? 'Open existing review' : 'Keep source and open review'}
            </button>
          </div>}
        </section>
        <section className="garden-imports-paper">
          <h2>Saved imports</h2>
          {!batches.length && <p>Imports you keep will appear here so you can review them at your own pace.</p>}
          {[...batches].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(batch => (
            <article className="garden-imports-row" key={batch.id}>
              <h3>{batch.title}</h3><p>{batch.kind === 'conversation' ? 'Conversation' : 'Photos'} · {countLabel(batch)}</p>
              <button type="button" className="open-detail-control" aria-label={`Open import: ${batch.title}`} onClick={() => onSelect(batch.id)}>Open</button>
            </article>
          ))}
        </section>
      </>}
      {selected && <>
        <section className="garden-imports-paper">
          <h2>{selected.kind === 'conversation' ? 'Original conversation' : 'Photo source files'}</h2>
          <div className="garden-imports-actions">
            <button type="button" className="secondary-button" onClick={() => { setRenaming(true); setNewTitle(selected.title) }}>Rename import</button>
            <button type="button" className="text-button" onClick={() => removeBatch(selected)}>Delete import</button>
          </div>
          {renaming && <form className="garden-imports-fields" onSubmit={event => {
            event.preventDefault()
            if (!newTitle.trim()) return
            saveBatch({ ...selected, title: newTitle.trim() })
            setRenaming(false)
          }}>
            <label>Import name<input required value={newTitle} onChange={event => setNewTitle(event.target.value)} /></label>
            <div className="garden-imports-actions"><button type="submit" className="secondary-button">Save name</button>
              <button type="button" className="text-button" onClick={() => setRenaming(false)}>Cancel rename</button></div>
          </form>}
          {selected.kind === 'conversation' ? <details>
            <summary>Read the original discussion</summary>
            <pre className="garden-imports-quote">{selected.transcript}</pre>
            <form className="garden-imports-fields" onSubmit={addExcerpt}>
              <label>Add an exact excerpt to review<textarea rows={3} value={manualExcerpt}
                onChange={event => setManualExcerpt(event.target.value)} /></label>
              <div><button type="submit" className="secondary-button" disabled={!manualExcerpt.trim()}>Add excerpt</button></div>
            </form>
          </details> : <p>Original filenames and camera dates stay with the review. Approved copies belong to their garden records.</p>}
        </section>
        <section className="garden-imports-paper">
          <h2>Review items</h2>
          {selected.items.length > 0 ? <label className="garden-imports-fields">Choose an item
            <select value={current?.id ?? ''} onChange={event => {
              setItemId(event.target.value)
              onSelect(selected.id, event.target.value)
            }}>
              {selected.items.map(item => <option key={item.id} value={item.id}>
                {item.status === 'pending' ? 'To review' : item.status === 'approved' ? 'Approved' : 'Skipped'} · {item.draft.title || item.photo?.fileName || 'Excerpt'}
              </option>)}
            </select>
          </label> : <p>There are no items in this review.</p>}
          {current && <ImportReviewItem key={current.id} item={current} sources={sources}
            suggested={suggestImportRelationships(current, gardenData)}
            onChange={item => onSave(updateImportItem(gardenData, selected.id, item))}
            onApprove={draft => onSave(approveGardenImport(gardenData, selected.id, current.id, draft))}
            onDelete={() => removeItem(selected, current)}
            onOpenRecord={onOpenRecord} />}
        </section>
      </>}
    </FunctionPageTemplate>
  )
}

interface ReviewItemProps {
  item: GardenImportItem
  sources: InvestigationSource[]
  suggested: KnowledgeRelationship[]
  onChange: (item: GardenImportItem) => void
  onApprove: (draft: GardenImportItem['draft']) => void
  onDelete: () => void
  onOpenRecord: Props['onOpenRecord']
}

function ImportReviewItem({ item, sources, suggested, onChange, onApprove, onDelete, onOpenRecord }: ReviewItemProps) {
  const [draft, setDraft] = useState(item.draft)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const isPhoto = Boolean(item.photo)
  const action = draft.action
  const isDestination = action === 'link' || action === 'attach'
  const isJournal = action === 'journal' || action === 'treatment'
  const actions: GardenImportAction[] = isPhoto ? ['observation', 'journal', 'attach']
    : ['observation', 'journal', 'treatment', 'investigation', 'link']
  const relevant = sources.filter(source => {
    if (action === 'attach') return canAttachImportedPhoto(source)
    if (isJournal) return ['plant-story', 'growing-place', 'product'].includes(source.targetType)
    return true
  })
  const filtered = relevant.filter(source => `${source.group} ${source.label} ${source.date ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()))
  const resultExists = item.result && sources.some(source => importRecordKey(source) === importRecordKey(item.result!))

  function addRelationship(source: KnowledgeRelationship) {
    const { targetType, targetId, label } = source
    const record = { targetType, targetId, label }
    if (isDestination) setDraft({ ...draft, destination: record })
    else if (!draft.relationships.some(link => importRecordKey(link) === importRecordKey(record))) {
      setDraft({ ...draft, relationships: [...draft.relationships, record] })
    }
  }

  function approve(event: FormEvent) {
    event.preventDefault()
    setError('')
    try {
      onApprove(draft)
      setStatus('Approved and saved to your garden.')
    } catch (cause) {
      setError(message(cause))
    }
  }

  return <article className="garden-imports-item">
    {item.excerpt && <details>
      <summary>{item.speaker === 'gardener' ? 'Gardener’s original wording' : 'Original excerpt · speaker unverified'}</summary>
      <blockquote className="garden-imports-quote">{item.excerpt}</blockquote>
    </details>}
    {item.photo && <figure className="garden-imports-photo">
      {item.photo.previewUrl && <img src={item.photo.previewUrl} alt={item.photo.fileName} />}
      <figcaption>{item.photo.fileName} · {item.photo.captureDate
        ? `Camera date: ${item.photo.captureDate}${item.photo.captureTime ? ` at ${item.photo.captureTime}` : ''}${item.photo.captureOffset ? ` (${item.photo.captureOffset})` : ''}`
        : 'Original capture date unknown'}</figcaption>
    </figure>}
    {status && <p role="status">{status}</p>}
    {error && <p role="alert">{error}</p>}
    {item.status === 'approved' && <div className="garden-imports-actions">
      {item.result && resultExists ? <button type="button" className="secondary-button"
        onClick={() => onOpenRecord(item.result!.targetType, item.result!.targetId)}>Open saved record: {item.result.label}</button>
        : <p>The saved record is no longer available.</p>}
      <button type="button" className="text-button" onClick={onDelete}>Delete from review</button>
    </div>}
    {item.status === 'skipped' && <div className="garden-imports-actions">
      <button type="button" className="secondary-button" onClick={() => { onChange({ ...item, status: 'pending' }); setStatus('Returned to review.') }}>Return to review</button>
      <button type="button" className="text-button" onClick={onDelete}>Delete from review</button>
    </div>}
    {item.status === 'pending' && <form className="garden-imports-fields" onSubmit={approve}>
      <label>What should this become?<select value={action} onChange={event => setDraft({
        ...draft, action: event.target.value as GardenImportAction, destination: undefined,
      })}>{actions.map(value => <option key={value} value={value}>{ACTIONS[value]}</option>)}</select></label>
      {action !== 'link' && <>
        <label>{action === 'attach' ? 'Photo caption (optional)' : 'Record title'}<input required={action !== 'attach'}
          value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} /></label>
        <label>{action === 'investigation' ? 'Question to investigate' : action === 'attach' ? 'Photo notes (optional)' : 'Your wording'}
          <textarea rows={4} value={draft.body} onChange={event => setDraft({ ...draft, body: event.target.value })} /></label>
      </>}
      {!isDestination && action !== 'investigation' && <>
        <label>{isJournal ? 'Event date (required)' : 'Observation date (if known)'}<input type="date" required={isJournal}
          value={draft.eventDate} onChange={event => setDraft({ ...draft, eventDate: event.target.value })} /></label>
        {item.excerpt && <div className="garden-imports-actions">{datesMentionedIn(item.excerpt).map(date =>
          <button type="button" className="secondary-button" key={date}
            onClick={() => setDraft({ ...draft, eventDate: date })}>Use mentioned date {date}</button>)}</div>}
      </>}
      {isPhoto && <label>Photo capture date (if known)<input type="date" value={draft.photoDate}
        onChange={event => setDraft({ ...draft, photoDate: event.target.value })} /></label>}
      <fieldset className="garden-imports-fields">
        <legend>{isDestination ? 'Choose an existing record' : 'Link related garden records'}</legend>
        {suggested.some(candidate => relevant.some(source => importRecordKey(source) === importRecordKey(candidate))) &&
          <div className="garden-imports-actions"><span>{isPhoto ? 'Filename matches' : 'Name matches'}</span>
            {suggested.filter(candidate => relevant.some(source => importRecordKey(source) === importRecordKey(candidate))).map(record =>
              <button type="button" className="secondary-button" key={importRecordKey(record)}
                onClick={() => addRelationship(record)}>{record.label}</button>)}</div>}
        <label>Find a garden record<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <label>{isDestination ? 'Destination record' : 'Add a related record'}<select value={isDestination && draft.destination ? importRecordKey(draft.destination) : ''}
          onChange={event => {
            const source = relevant.find(record => importRecordKey(record) === event.target.value)
            if (source) addRelationship(source)
            else if (isDestination) setDraft({ ...draft, destination: undefined })
          }}>
          <option value="">{filtered.length ? 'Choose a record' : 'No matching records'}</option>
          {isDestination && draft.destination && !filtered.some(source => importRecordKey(source) === importRecordKey(draft.destination!)) &&
            <option value={importRecordKey(draft.destination)}>{draft.destination.label}</option>}
          {filtered.map(record => <option key={importRecordKey(record)} value={importRecordKey(record)}>
            {record.group} · {record.label}{record.date ? ` · ${record.date}` : ''}
          </option>)}
        </select></label>
        {!isDestination && draft.relationships.length > 0 && <ul>{draft.relationships.map(record =>
          <li key={importRecordKey(record)}>{record.label}{' '}<button type="button" className="text-button"
            aria-label={`Unlink ${record.label}`} onClick={() => setDraft({ ...draft, relationships: draft.relationships.filter(
              link => importRecordKey(link) !== importRecordKey(record)) })}>Unlink</button></li>)}</ul>}
      </fieldset>
      <div className="garden-imports-actions">
        <button type="submit" className="journal-add-button">Approve and save</button>
        <button type="button" className="secondary-button" onClick={() => { onChange({ ...item, draft }); setStatus('Draft saved for later.') }}>Save draft</button>
        <button type="button" className="secondary-button" onClick={() => { onChange({ ...item, draft, status: 'skipped' }); setStatus('Skipped. No garden record was created.') }}>Skip</button>
        <button type="button" className="text-button" onClick={onDelete}>Delete from review</button>
      </div>
    </form>}
  </article>
}
