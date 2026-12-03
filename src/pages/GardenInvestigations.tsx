import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import FunctionPageTemplate from '../components/templates/FunctionPageTemplate'
import ObservationWeatherContext from '../components/weather/ObservationWeatherContext'
import type {
  GardenData, GardenImportSource, GardenInvestigation, InvestigationEvidence, InvestigationFinding,
  InvestigationFindingConfidence, KnowledgeRelationship,
} from '../types'
import type { AppPage } from '../types/navigation'
import { hasGardenImportSource } from '../utils/gardenImports'
import {
  compareInvestigationPlants, getInvestigationOutcomeLabel, getInvestigationSources,
  getInvestigationSuggestions, investigationSourceKey,
} from '../utils/investigationEvidence'
import type { InvestigationSuggestion, InvestigationSource } from '../utils/investigationEvidence'
import '../css/pages/investigations.css'

interface Props {
  gardenData: GardenData
  selectedId: string | null
  initialNoteId: string | null
  journeyBackLabel?: string | null
  onBack?: () => void
  onNavigate: (page: AppPage) => void
  onSelect: (id: string | null) => void
  onSave: (investigation: GardenInvestigation) => void
  onDelete: (id: string) => void
  onOpenImportSource: (source: GardenImportSource) => void
  onOpenSource: (type: KnowledgeRelationship['targetType'], id: string) => void
  onStartTrial: (id: string) => void
}

interface Editor {
  title: string
  question: string
  openQuestions: string
  sources: InvestigationSource[]
  plantStoryIds: string[]
  signalKey?: string
}

const STANCES: Record<InvestigationEvidence['stance'], string> = {
  context: 'Context',
  supports: 'Supports',
  challenges: 'Challenges',
}

const CONFIDENCE: Record<InvestigationFindingConfidence, string> = {
  inconclusive: 'Inconclusive',
  suspected: 'Suspected explanation',
  confirmed: 'Confirmed by gardener',
}

const EMPTY_EDITOR: Editor = { title: '', question: '', openQuestions: '', sources: [], plantStoryIds: [] }
const dateFormat = new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium' })

function displayDate(value: string): string {
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value)
  return Number.isNaN(date.getTime()) ? value : dateFormat.format(date)
}

function newEvidence(source: KnowledgeRelationship, stance: InvestigationEvidence['stance'] = 'context',
  hypothesisId?: string, note?: string): InvestigationEvidence {
  const { targetType, targetId, label } = source
  return { id: crypto.randomUUID(), source: { targetType, targetId, label }, stance, hypothesisId, note }
}

function forNote(garden: GardenData, sources: InvestigationSource[], noteId: string | null): Editor | null {
  const note = (garden.gardenNotes ?? []).find(item => item.id === noteId)
  const source = sources.find(item => item.targetType === 'garden-note' && item.targetId === noteId)
  if (!note || !source) return null
  return {
    ...EMPTY_EDITOR,
    title: note.title ?? '',
    sources: [source],
    plantStoryIds: (note.relationships ?? []).filter(link => link.targetType === 'plant-story').map(link => link.targetId),
  }
}

function editorFromSuggestion(suggestion: InvestigationSuggestion): Editor {
  return {
    ...EMPTY_EDITOR, title: suggestion.title, question: suggestion.question,
    sources: suggestion.sources, plantStoryIds: suggestion.plantStoryIds, signalKey: suggestion.key,
  }
}

export default function GardenInvestigations({
  gardenData, selectedId, initialNoteId, journeyBackLabel, onBack,
  onNavigate, onSelect, onSave, onDelete, onOpenImportSource, onOpenSource, onStartTrial,
}: Props) {
  const sources = useMemo(() => getInvestigationSources(gardenData), [gardenData])
  const sourceByKey = useMemo(() => new Map(sources.map(source => [investigationSourceKey(source), source])), [sources])
  const investigations = gardenData.gardenInvestigations ?? []
  const selected = investigations.find(item => item.id === selectedId)
  const suggestions = useMemo(() => getInvestigationSuggestions(gardenData, sources), [gardenData, sources])
  const comparison = useMemo(() => compareInvestigationPlants(
    gardenData, selected?.plantStoryIds ?? [], sources,
  ), [gardenData, selected?.plantStoryIds, sources])
  const [editor, setEditor] = useState<Editor | null>(() => forNote(gardenData, sources, initialNoteId))
  const [hypothesis, setHypothesis] = useState('')
  const [editingHypothesisId, setEditingHypothesisId] = useState<string | null>(null)
  const [evidenceSearch, setEvidenceSearch] = useState('')
  const [evidenceKey, setEvidenceKey] = useState('')
  const [stance, setStance] = useState<InvestigationEvidence['stance']>('context')
  const [hypothesisId, setHypothesisId] = useState('')
  const [evidenceNote, setEvidenceNote] = useState('')
  const [editingEvidenceId, setEditingEvidenceId] = useState<string | null>(null)
  const [finding, setFinding] = useState('')
  const [editingFindingId, setEditingFindingId] = useState<string | null>(null)
  const [findingKind, setFindingKind] = useState<'finding' | 'conclusion'>('finding')
  const [confidence, setConfidence] = useState<InvestigationFindingConfidence>('inconclusive')
  const [plantFilter, setPlantFilter] = useState('')
  const [showAllTimeline, setShowAllTimeline] = useState(false)
  const [groupBy, setGroupBy] = useState<'crop' | 'place'>('crop')

  function saveEditor(event: FormEvent) {
    event.preventDefault()
    if (!editor?.title.trim() || !editor.question.trim()) return
    const now = new Date().toISOString()
    const record: GardenInvestigation = {
      id: selected?.id ?? crypto.randomUUID(), status: 'open', hypotheses: [],
      evidence: editor.sources.map(source => newEvidence(source)), plantStoryIds: editor.plantStoryIds,
      findings: [], suggestedSignalKey: editor.signalKey, createdAt: now,
      ...selected,
      title: editor.title.trim(), question: editor.question.trim(),
      openQuestions: editor.openQuestions.trim(), updatedAt: now,
    }
    onSave(record)
    setEditor(null)
    if (!selected) onSelect(record.id)
  }

  function update(changes: Partial<GardenInvestigation>) {
    if (selected) onSave({ ...selected, ...changes, updatedAt: new Date().toISOString() })
  }

  function addHypothesis(event: FormEvent) {
    event.preventDefault()
    if (!selected || !hypothesis.trim()) return
    const description = hypothesis.trim()
    update({ hypotheses: editingHypothesisId
      ? selected.hypotheses.map(item => item.id === editingHypothesisId ? { ...item, description } : item)
      : [...selected.hypotheses, { id: crypto.randomUUID(), description }],
    })
    setHypothesis('')
    setEditingHypothesisId(null)
  }

  function attachEvidence(source: KnowledgeRelationship, evidenceStance: InvestigationEvidence['stance'] = 'context',
    forHypothesis?: string, note?: string) {
    if (!selected || selected.evidence.some(item => investigationSourceKey(item.source) === investigationSourceKey(source) &&
      item.hypothesisId === forHypothesis && item.stance === evidenceStance)) return
    update({ evidence: [...selected.evidence, newEvidence(source, evidenceStance, forHypothesis, note)] })
  }

  function saveEvidence(event: FormEvent) {
    event.preventDefault()
    const source = sourceByKey.get(evidenceKey)
    if (!source || !selected || duplicateEvidence) return
    if (editingEvidenceId) {
      const entry = newEvidence(source, stance, hypothesisId || undefined, evidenceNote.trim() || undefined)
      update({ evidence: selected.evidence.map(item => item.id === editingEvidenceId ? { ...entry, id: item.id } : item) })
    } else {
      attachEvidence(source, stance, hypothesisId || undefined, evidenceNote.trim() || undefined)
    }
    resetEvidenceEditor()
  }

  function resetEvidenceEditor() {
    setEditingEvidenceId(null)
    setEvidenceKey('')
    setStance('context')
    setHypothesisId('')
    setEvidenceNote('')
  }

  function saveFindings(findings: InvestigationFinding[]) {
    const decision = findings.findLast(item => item.kind === 'conclusion' || item.kind === 'reopened')
    update({ findings, status: decision?.kind === 'conclusion' ? 'concluded' : 'open' })
  }

  function addFinding(event: FormEvent) {
    event.preventDefault()
    if (!selected || !finding.trim()) return
    const existing = selected.findings.find(item => item.id === editingFindingId)
    const entry: InvestigationFinding = {
      id: existing?.id ?? crypto.randomUUID(), recordedAt: existing?.recordedAt ?? new Date().toISOString(), kind: findingKind,
      body: finding.trim(), confidence: findingKind === 'conclusion' ? confidence : undefined,
    }
    saveFindings(existing ? selected.findings.map(item => item.id === entry.id ? entry : item) : [...selected.findings, entry])
    resetFindingEditor()
  }

  function resetFindingEditor() {
    setEditingFindingId(null)
    setFinding('')
    setFindingKind('finding')
    setConfidence('inconclusive')
  }

  function reopen() {
    if (!selected) return
    update({ status: 'open', findings: [...selected.findings, {
      id: crypto.randomUUID(), recordedAt: new Date().toISOString(), kind: 'reopened',
      body: 'Investigation reopened.',
    }] })
  }

  function sourceButton(source: KnowledgeRelationship, label?: string) {
    const match = sourceByKey.get(investigationSourceKey(source))
    if (!match) return <span>{label ?? source.label ?? 'Linked record'} · unavailable</span>
    return <button type="button" className="text-button"
      onClick={() => onOpenSource(source.targetType, source.targetId)}>{label ?? match.label}</button>
  }

  const plantOptions = sources.filter(source => source.targetType === 'plant-story')
  const evidenceQuery = evidenceSearch.trim().toLowerCase()
  const evidenceOptions = sources.filter(source =>
    `${source.label} ${source.group} ${source.date ?? ''} ${source.detail ?? ''}`.toLowerCase().includes(evidenceQuery))
  const duplicateEvidence = selected?.evidence.some(item => item.id !== editingEvidenceId && investigationSourceKey(item.source) === evidenceKey &&
    item.stance === stance && item.hypothesisId === (hypothesisId || undefined))
  const linkedTrials = (gardenData.gardenTrials ?? []).filter(trial => trial.relationships?.some(
    link => link.targetType === 'investigation' && link.targetId === selectedId,
  ))
  const comparisonGroups = new Map<string, typeof comparison.plants>()
  for (const plant of comparison.plants) {
    const place = plant.context.placeId ? sourceByKey.get(`growing-place:${plant.context.placeId}`)?.label : undefined
    const key = groupBy === 'crop' ? plant.crop : place ?? 'Place unknown'
    const group = comparisonGroups.get(key) ?? []
    group.push(plant)
    comparisonGroups.set(key, group)
  }

  return (
    <FunctionPageTemplate activePage="investigations" onNavigate={onNavigate} pageId="investigations-top"
      className="garden-category-page sprig-investigations-page" eyebrow="Sprig Investigations"
      title={selected?.title ?? 'Follow a garden question'}
      intro={selected?.question ?? 'Collect observations, weigh explanations and decide what to test.'}
      journeyBackLabel={journeyBackLabel} onJourneyBack={onBack}
      homeLabel={selected ? 'All investigations' : undefined}
      onHome={selected ? () => onSelect(null) : undefined}
      headerActions={!selected && !editor && (
        <button type="button" className="journal-add-button" onClick={() => setEditor(EMPTY_EDITOR)}>Start investigation</button>
      )}>
      {editor && (
        <section className="investigation-paper" aria-labelledby="investigation-editor-title">
          <h2 id="investigation-editor-title">{selected ? 'Edit the question' : 'Start an investigation'}</h2>
          <form className="investigation-fields" onSubmit={saveEditor}>
            <label>Title<input required value={editor.title} onChange={event => setEditor({ ...editor, title: event.target.value })} /></label>
            <label>Main question<textarea required rows={2} value={editor.question} onChange={event => setEditor({ ...editor, question: event.target.value })} /></label>
            <label>Other open questions <span>(optional)</span><textarea rows={2} value={editor.openQuestions}
              onChange={event => setEditor({ ...editor, openQuestions: event.target.value })} /></label>
            {editor.sources.length > 0 && (
              <div><h3>Starting evidence</h3><ul>{editor.sources.map(source =>
                <li key={investigationSourceKey(source)}>{source.label}{source.date ? ` · ${displayDate(source.date)}` : ''}</li>)}</ul></div>
            )}
            <div className="investigation-actions">
              <button type="submit" className="journal-add-button">Save investigation</button>
              <button type="button" className="secondary-button" onClick={() => setEditor(null)}>Cancel</button>
            </div>
          </form>
        </section>
      )}

      {!selected && !editor && <>
        <section className="investigation-paper">
          <h2>Saved investigations</h2>
          {investigations.length === 0 && <p>When something in the garden makes you curious, start with one question.</p>}
          {[...investigations].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(item => (
            <article className="investigation-row" key={item.id}>
              <h3>{item.title}</h3>
              <p>{item.question}</p>
              <p>{item.status === 'concluded' ? 'Concluded' : 'Open'} · {item.evidence.length} linked {item.evidence.length === 1 ? 'record' : 'records'}</p>
              <button type="button" className="open-detail-control" aria-label={`Open ${item.title}`} onClick={() => onSelect(item.id)}>Open</button>
            </article>
          ))}
        </section>
        {suggestions.length > 0 && (
          <section className="investigation-paper">
            <h2>Questions Sprig spotted</h2>
            <p>These suggestions come from wording in separate garden records. Review the sources before saving an investigation.</p>
            {suggestions.map(suggestion => (
              <article className="investigation-row" key={suggestion.key}>
                <h3>{suggestion.title}</h3><p>{suggestion.sources.length} linked records</p>
                <button type="button" className="secondary-button" onClick={() => setEditor(editorFromSuggestion(suggestion))}>Review suggestion</button>
              </article>
            ))}
          </section>
        )}
        <section className="investigation-paper">
          <h2>Start with an observation</h2>
          <p>Write down what you saw, attach a photograph or link what was growing. You can start an investigation from the saved note.</p>
          <button type="button" className="secondary-button" onClick={() => onNavigate('garden-notes')}>Open Garden Notes</button>
        </section>
      </>}

      {selected && <>
        <section className="investigation-paper">
          <h2>Question and possible explanations</h2>
          <p>{selected.status === 'concluded' ? 'Concluded' : 'Open investigation'}</p>
          {selected.openQuestions && <p className="investigation-prose">{selected.openQuestions}</p>}
          <div className="investigation-actions">
            {!editor && <button type="button" className="secondary-button" onClick={() => setEditor({
              ...EMPTY_EDITOR, title: selected.title, question: selected.question, openQuestions: selected.openQuestions,
            })}>Edit question</button>}
            {selected.status === 'concluded' && <button type="button" className="secondary-button" onClick={reopen}>Reopen investigation</button>}
            {hasGardenImportSource(gardenData, selected.importSource) && <button type="button" className="secondary-button"
              onClick={() => onOpenImportSource(selected.importSource!)}>View import source</button>}
            <button type="button" className="text-button" onClick={() => {
              if (window.confirm('Delete this investigation? Its source records and Garden Trials will be kept.')) onDelete(selected.id)
            }}>Delete investigation</button>
          </div>
          {selected.hypotheses.length > 0 && <ul>{selected.hypotheses.map(item => (
            <li key={item.id}>{item.description}{' '}
              <button type="button" className="text-button" aria-label={`Edit hypothesis: ${item.description}`}
                onClick={() => {
                  setEditingHypothesisId(item.id)
                  setHypothesis(item.description)
                }}>Edit</button>
              <button type="button" className="text-button" aria-label={`Delete hypothesis: ${item.description}`} onClick={() => {
                if (!window.confirm('Delete this hypothesis? Its linked evidence will be kept as general evidence.')) return
                update({
                  hypotheses: selected.hypotheses.filter(entry => entry.id !== item.id),
                  evidence: selected.evidence.map(entry => entry.hypothesisId === item.id ? { ...entry, hypothesisId: undefined } : entry),
                })
                if (hypothesisId === item.id) setHypothesisId('')
                if (editingHypothesisId === item.id) { setEditingHypothesisId(null); setHypothesis('') }
              }}>Delete</button>
            </li>
          ))}</ul>}
          <form className="investigation-fields" onSubmit={addHypothesis}>
            <label>Possible explanation<input required value={hypothesis} onChange={event => setHypothesis(event.target.value)} /></label>
            <div className="investigation-actions">
              <button className="secondary-button" type="submit" disabled={!hypothesis.trim()}>
                {editingHypothesisId ? 'Save hypothesis' : 'Add hypothesis'}
              </button>
              {editingHypothesisId && <button className="secondary-button" type="button" onClick={() => {
                setEditingHypothesisId(null)
                setHypothesis('')
              }}>Cancel hypothesis edit</button>}
            </div>
          </form>
        </section>

        <section className="investigation-paper">
          <h2>Evidence</h2>
          {selected.evidence.length === 0 && <p>Link a note, photo’s source record, Journal moment, Harvest, or other garden record.</p>}
          {selected.evidence.length > 0 && <ul className="investigation-records">{selected.evidence.map(item => {
            const explanation = selected.hypotheses.find(candidate => candidate.id === item.hypothesisId)
            const event = item.source.targetType === 'garden-event' && gardenData.events.find(entry => entry.id === item.source.targetId)
            return <li key={item.id}>
              <div>{sourceButton(item.source)} <span>· {STANCES[item.stance]}</span></div>
              {explanation && <p>{explanation.description}</p>}
              {item.note && <p className="investigation-prose">{item.note}</p>}
              {event && <ObservationWeatherContext event={event} events={gardenData.events} readings={gardenData.weatherReadings ?? []}
                places={gardenData.growingPlaces} plants={gardenData.plantStories}
                onOpenReading={id => onOpenSource('weather-reading', id)} onOpenEvent={id => onOpenSource('garden-event', id)} />}
              <button type="button" className="text-button" aria-label={`Edit evidence: ${item.source.label ?? 'linked record'}`} onClick={() => {
                setEditingEvidenceId(item.id)
                setEvidenceSearch('')
                setEvidenceKey(investigationSourceKey(item.source))
                setStance(item.stance)
                setHypothesisId(item.hypothesisId ?? '')
                setEvidenceNote(item.note ?? '')
              }}>Edit</button>
              <button type="button" className="text-button"
                aria-label={`Unlink ${item.source.label ?? 'evidence'}`}
                onClick={() => {
                  update({ evidence: selected.evidence.filter(entry => entry.id !== item.id) })
                  if (editingEvidenceId === item.id) resetEvidenceEditor()
                }}>Unlink</button>
            </li>
          })}</ul>}
          <details open={editingEvidenceId ? true : undefined}>
            <summary>{editingEvidenceId ? 'Edit linked evidence' : 'Link a garden record'}</summary>
            <form className="investigation-fields" onSubmit={saveEvidence}>
              <label>Find a record or weather reading<input type="search" value={evidenceSearch} onChange={event => {
                setEvidenceSearch(event.target.value)
                setEvidenceKey('')
              }} /></label>
              <label>Record<select required value={evidenceKey} onChange={event => setEvidenceKey(event.target.value)}>
                <option value="">{evidenceOptions.length ? 'Choose a record' : 'No matching records'}</option>
                {evidenceOptions.map(source => <option key={investigationSourceKey(source)} value={investigationSourceKey(source)}>
                  {source.group} · {source.label}{source.date ? ` · ${displayDate(source.date)}` : ''}
                </option>)}
              </select></label>
              <label>How does it fit?<select value={stance} onChange={event => setStance(event.target.value as InvestigationEvidence['stance'])}>
                {Object.entries(STANCES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></label>
              {selected.hypotheses.length > 0 && <label>About which hypothesis? <span>(optional)</span>
                <select value={hypothesisId} onChange={event => setHypothesisId(event.target.value)}>
                  <option value="">General evidence</option>
                  {selected.hypotheses.map(item => <option key={item.id} value={item.id}>{item.description}</option>)}
                </select></label>}
              <label>Why it matters <span>(optional)</span><textarea rows={2} value={evidenceNote}
                onChange={event => setEvidenceNote(event.target.value)} /></label>
              <div className="investigation-actions">
                <button type="submit" className="secondary-button" disabled={!sourceByKey.has(evidenceKey) || duplicateEvidence}>
                  {editingEvidenceId ? 'Save evidence' : 'Link evidence'}
                </button>
                {editingEvidenceId && <button type="button" className="text-button" onClick={resetEvidenceEditor}>Cancel evidence edit</button>}
              </div>
              {duplicateEvidence && <p role="status">This record is already linked in that role.</p>}
            </form>
          </details>
        </section>

        <section className="investigation-paper">
          <h2>Compare what happened</h2>
          <p>Choose Plant Stories across crops, places or setups. Sprig gathers dated records and keeps shared history visible.</p>
          <details>
            <summary>Choose plants ({selected.plantStoryIds.length})</summary>
            <label className="investigation-filter">Find a Plant Story<input type="search" value={plantFilter}
              onChange={event => setPlantFilter(event.target.value)} /></label>
            <div className="investigation-plant-choices">
              {plantOptions.filter(source => source.label.toLowerCase().includes(plantFilter.trim().toLowerCase())).map(source => (
                <label key={source.targetId}><input type="checkbox" checked={selected.plantStoryIds.includes(source.targetId)}
                  onChange={event => update({ plantStoryIds: event.target.checked
                    ? [...selected.plantStoryIds, source.targetId]
                    : selected.plantStoryIds.filter(id => id !== source.targetId) })} />{source.label}</label>
              ))}
            </div>
          </details>
          {comparison.plants.length > 0 && <>
            <label className="investigation-filter">Group by<select value={groupBy}
              onChange={event => setGroupBy(event.target.value as 'crop' | 'place')}>
              <option value="crop">Crop</option><option value="place">Growing Place</option>
            </select></label>
            <div className="investigation-groups">{Array.from(comparisonGroups, ([label, plants]) => (
              <div key={label}><h3>{label}</h3><ul className="investigation-records">{plants.map(plant => {
                const place = plant.context.placeId ? sourceByKey.get(`growing-place:${plant.context.placeId}`) : undefined
                const setups = plant.context.setupIds.map(id => sourceByKey.get(`growing-setup:${id}`)?.label).filter(Boolean)
                return <li key={plant.id}>
                  {sourceButton({ targetType: 'plant-story', targetId: plant.id })}
                  <p>{getInvestigationOutcomeLabel(plant.outcome)}{plant.outcomeDate ? ` · ${displayDate(plant.outcomeDate)}` : ''}</p>
                  <p>{plant.context.basis === 'current' ? 'Current context' : 'Context at outcome'} · {place?.label ?? 'Place unknown'}
                    {' · '}{setups.length ? setups.join(', ') : 'Setup unknown'}</p>
                </li>
              })}</ul></div>
            ))}</div>
            <h3>Dated evidence</h3>
            {comparison.timeline.length === 0 && <p>No directly linked Journal, Harvest or Garden Note records were found.</p>}
            <ul className="investigation-records">{comparison.timeline.slice(0, showAllTimeline ? undefined : 12).map(item => (
              <li key={investigationSourceKey(item)}>
                {sourceButton(item)} <span>· {item.date ? displayDate(item.date) : 'Date unknown'}</span>
                <p>{item.links.map(link => `${sourceByKey.get(`plant-story:${link.plantStoryId}`)?.label ?? 'Plant Story'}${link.inherited ? ' (shared history)' : ''}`).join(', ')}</p>
                {item.detail && <p className="investigation-prose">{item.detail}</p>}
                {item.context.length > 0 && <div className="investigation-actions">{item.context.map(source =>
                  <span key={investigationSourceKey(source)}>{sourceButton(source)}</span>)}</div>}
                <button type="button" className="text-button" disabled={selected.evidence.some(evidence =>
                  evidence.stance === 'context' && !evidence.hypothesisId &&
                  investigationSourceKey(evidence.source) === investigationSourceKey(item))}
                  onClick={() => attachEvidence(item)}>Keep as evidence</button>
              </li>
            ))}</ul>
            {comparison.timeline.length > 12 && <button type="button" className="secondary-button"
              onClick={() => setShowAllTimeline(current => !current)}>{showAllTimeline ? 'Show fewer records' : 'Show all records'}</button>}
            <p>These are recorded outcomes and conditions. A shared harvest belongs to the group, and a missing harvest does not establish failure.</p>
          </>}
        </section>

        <section className="investigation-paper">
          <h2>Findings and conclusions</h2>
          {selected.findings.length > 0 && <ol className="investigation-records">{selected.findings.map(item => <li key={item.id}>
            <strong>{item.kind === 'reopened' ? 'Reopened' : item.kind === 'conclusion' ? 'Conclusion' : 'Finding'}</strong>
            {' · '}{displayDate(item.recordedAt)}{item.confidence ? ` · ${CONFIDENCE[item.confidence]}` : ''}
            <p className="investigation-prose">{item.body}</p>
            {item.kind !== 'reopened' && <div className="investigation-actions">
              <button type="button" className="text-button" onClick={() => {
                setEditingFindingId(item.id)
                setFinding(item.body)
                setFindingKind(item.kind === 'conclusion' ? 'conclusion' : 'finding')
                setConfidence(item.confidence ?? 'inconclusive')
              }}>Edit {item.kind}</button>
              <button type="button" className="text-button" onClick={() => {
                if (!window.confirm(`Delete this ${item.kind}?`)) return
                saveFindings(selected.findings.filter(entry => entry.id !== item.id))
                if (editingFindingId === item.id) resetFindingEditor()
              }}>Delete {item.kind}</button>
            </div>}
          </li>)}</ol>}
          <form className="investigation-fields" onSubmit={addFinding}>
            <label>Entry type<select value={findingKind} onChange={event => setFindingKind(event.target.value as 'finding' | 'conclusion')}>
              <option value="finding">Finding</option><option value="conclusion">Conclusion</option>
            </select></label>
            {findingKind === 'conclusion' && <label>How certain are you?<select value={confidence}
              onChange={event => setConfidence(event.target.value as InvestigationFindingConfidence)}>
              {Object.entries(CONFIDENCE).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>}
            <label>What did you find?<textarea required rows={3} value={finding} onChange={event => setFinding(event.target.value)} /></label>
            <div className="investigation-actions"><button type="submit" className="secondary-button" disabled={!finding.trim()}>
              {findingKind === 'conclusion' ? 'Save conclusion' : editingFindingId ? 'Save finding' : 'Add finding'}
            </button>
              {editingFindingId && <button type="button" className="text-button" onClick={resetFindingEditor}>Cancel finding edit</button>}
            </div>
          </form>
        </section>

        <section className="investigation-paper">
          <h2>Test a deliberate change</h2>
          {linkedTrials.length > 0 && <ul>{linkedTrials.map(trial => <li key={trial.id}>
            {sourceButton({ targetType: 'garden-trial', targetId: trial.id })}
          </li>)}</ul>}
          <p>Carry the question and linked evidence into a Garden Trial, then choose what to change and what to keep comparable.</p>
          <button type="button" className="journal-add-button" onClick={() => onStartTrial(selected.id)}>Draft a Garden Trial</button>
        </section>
      </>}
    </FunctionPageTemplate>
  )
}
