import { useId, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { customMapChoices, customMapLabels, drivewayWidth, mapFeatureTypes, mapPresetGroups, safeMapFeatures, usefulDrawing, type GardenMapFeature, type MapFeatureKind, type MapPoint } from '../../data/gardenMap'
import './LayoutMapFeatures.css'

type Props = {
  boardElement: HTMLDivElement | null
  features: GardenMapFeature[]
  onSave: (next: GardenMapFeature[]) => void
  editing: boolean
  initialAnnotation?: 'text' | 'sketch'
  showLabels?: boolean
}
type DrawMethod = 'draw' | 'rectangle' | 'oval' | 'straight'
type Stage = { feature: GardenMapFeature; operation?: 'draw' | 'canopy' | 'move' | 'label'; method?: DrawMethod; history: GardenMapFeature[] }
type Pen = { id: number; points: MapPoint[] }
const ink = (value?: string) => value && /^#[a-f\d]{6}$/i.test(value) ? value : '#486443'
const clamp = (n: number) => Math.max(0, Math.min(100, n))
const middle = (points: MapPoint[]) => ({
  x: (Math.min(...points.map(point => point.x)) + Math.max(...points.map(point => point.x))) / 2,
  y: (Math.min(...points.map(point => point.y)) + Math.max(...points.map(point => point.y))) / 2,
})
const vertices = (points: MapPoint[]) => points.map(point => point.x + ',' + point.y).join(' ')
function traceShape(points: MapPoint[], method?: DrawMethod) {
  const first = points[0], last = points.at(-1)
  if (!first || !last || method === 'draw' || !method) return points
  if (method === 'straight') return [first, last]
  if (method === 'rectangle') return [first, { x: first.x, y: last.y }, last, { x: last.x, y: first.y }]
  const x = (first.x + last.x) / 2, y = (first.y + last.y) / 2
  const rx = Math.abs(first.x - last.x) / 2, ry = Math.abs(first.y - last.y) / 2
  return Array.from({ length: 36 }, (_, index) => {
    const angle = index / 36 * 2 * Math.PI
    return { x: x + rx * Math.cos(angle), y: y + ry * Math.sin(angle) }
  })
}
function moveFeature(feature: GardenMapFeature, target: MapPoint) {
  const points = feature.points.concat(feature.canopyPoints ?? [], feature.labelPosition ? [feature.labelPosition] : [])
  const anchor = middle(feature.points)
  const xs = points.map(point => point.x), ys = points.map(point => point.y)
  const dx = Math.min(100 - Math.max(...xs), Math.max(-Math.min(...xs), target.x - anchor.x))
  const dy = Math.min(100 - Math.max(...ys), Math.max(-Math.min(...ys), target.y - anchor.y))
  const move = (point: MapPoint) => ({ x: point.x + dx, y: point.y + dy })
  return {
    ...feature, points: feature.points.map(move), canopyPoints: feature.canopyPoints?.map(move),
    labelPosition: feature.labelPosition && move(feature.labelPosition),
  }
}

function newFeature(kind: MapFeatureKind): Stage {
  return { feature: { id: crypto.randomUUID(), kind, name: kind === 'text' ? '' : mapFeatureTypes[kind][0], points: [] }, operation: 'draw', history: [] }
}

export default function LayoutMapFeatures({ boardElement, features, onSave, editing, initialAnnotation, showLabels }: Props) {
  const [draft, setDraft] = useState<Stage>()
  const [undo, setUndo] = useState<GardenMapFeature[]>()
  const [preview, setPreview] = useState<MapPoint[]>()
  const [notice, setNotice] = useState('')
  const [editorWasOn, setEditorWasOn] = useState(editing)
  const pen = useRef<Pen | null>(null)
  const arrowId = useId()
  const current = editing ? draft : undefined
  const records = safeMapFeatures(features)
  const customChoices = customMapChoices(records)
  const saved = current && records.find(feature => feature.id === current.feature.id)
  const kind = current && mapFeatureTypes[current.feature.kind]
  const geometry = kind?.[1]
  const drawing = current?.operation === 'draw' || current?.operation === 'canopy'
  const drawingGeometry = current?.operation === 'canopy' ? 'area' : geometry
  const active = Boolean(current?.operation)

  if (editorWasOn !== editing) {
    setEditorWasOn(editing)
    setDraft(editing && initialAnnotation ? newFeature(initialAnnotation) : undefined)
    setNotice('')
    setPreview(undefined)
  }

  function create(kind: MapFeatureKind, name?: string) {
    setNotice('')
    const next = newFeature(kind)
    setDraft(name !== undefined || kind.startsWith('custom-') ? { ...next, feature: { ...next.feature, name: name ?? '' } } : next)
  }
  function save(next: GardenMapFeature[], message: string) {
    setUndo(records)
    onSave(next)
    setDraft(undefined)
    setNotice(message)
  }
  function update(patch: Partial<GardenMapFeature>) {
    setDraft(previous => previous ? { ...previous, feature: { ...previous.feature, ...patch } } : previous)
  }
  function saveDraft() {
    if (!current || !geometry || !usefulDrawing(current.feature.points, geometry)) return
    const name = current.feature.name.trim()
    if (!name) return
    const feature = { ...current.feature, name }
    save(saved ? records.map(item => item.id === feature.id ? feature : item) : [...records, feature], 'Feature saved on this growing place.')
  }
  function locate(event: PointerEvent<HTMLDivElement>): MapPoint {
    const rect = event.currentTarget.getBoundingClientRect()
    return { x: clamp(100 * (event.clientX - rect.left) / rect.width), y: clamp(100 * (event.clientY - rect.top) / rect.height) }
  }
  function begin(event: PointerEvent<HTMLDivElement>) {
    if (!active || !event.isPrimary || event.button !== 0) return
    if (drawing && drawingGeometry !== 'point') event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    pen.current = { id: event.pointerId, points: [locate(event)] }
    if (drawing && drawingGeometry !== 'point') setPreview(pen.current.points)
  }
  function draw(event: PointerEvent<HTMLDivElement>) {
    const running = pen.current
    if (!running || running.id !== event.pointerId || !drawing || drawingGeometry === 'point') return
    const point = locate(event), last = running.points.at(-1)!
    if (Math.hypot(point.x - last.x, point.y - last.y) < .6) return
    running.points = (running.points.length >= 180 ? running.points.filter((_, index) => index % 2 === 0) : running.points).concat(point)
    setPreview(traceShape(running.points, current?.method))
  }
  function finish(event: PointerEvent<HTMLDivElement>, cancel = false) {
    const running = pen.current
    if (!running || running.id !== event.pointerId) return
    pen.current = null
    setPreview(undefined)
    if (cancel || !current || !geometry) return
    const point = locate(event)
    if (current.operation === 'move' || current.operation === 'label') {
      setDraft({ ...current, operation: undefined, feature: current.operation === 'move' ? moveFeature(current.feature, point) : { ...current.feature, labelPosition: point } })
    } else {
      const points = drawingGeometry === 'point' ? [point] : traceShape(running.points.concat(point), current.method)
      if (drawingGeometry && usefulDrawing(points, drawingGeometry)) setDraft({
        ...current,
        feature: current.operation === 'canopy' ? { ...current.feature, canopyPoints: points } : { ...current.feature, points },
        history: [...current.history, current.feature],
        operation: drawingGeometry === 'point' ? undefined : current.operation,
      })
    }
  }
  const displayed = current ? records.filter(item => item.id !== current.feature.id).concat(current.feature.points.length ? [current.feature] : []) : records
  const layer = boardElement ? createPortal(<>
    <div className="place-features-layer" role="group" aria-label="Layout map features">
      <svg className="place-features-geometry" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
        <defs><marker id={arrowId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="context-stroke" />
        </marker></defs>
        {displayed.map(feature => {
          const color = ink(feature.color), shape = mapFeatureTypes[feature.kind][1]
          const width = feature.kind === 'farm-road' ? 1.65 : feature.kind === 'driveway' ? 1.05 : .5
          return <g key={feature.id} stroke={color} strokeWidth={width + (feature.id === current?.feature.id ? .3 : 0)}>
            {shape === 'line' && <polyline points={vertices(feature.points)} fill="none"
              strokeWidth={feature.kind === 'driveway' ? drivewayWidth(feature) : undefined}
              strokeOpacity={feature.kind === 'driveway' ? .65 : undefined}
              strokeLinecap={feature.kind === 'driveway' ? 'butt' : undefined}
              strokeDasharray={feature.kind === 'path' || feature.kind === 'irrigation' ? '1.4 1' : undefined}
              markerEnd={feature.kind === 'downhill' ? 'url(#' + arrowId + ')' : undefined} />}
            {shape === 'area' && <polygon points={vertices(feature.points)} fill={color} fillOpacity={.15} />}
            {shape === 'point' && feature.kind !== 'text' && <circle cx={feature.points[0].x} cy={feature.points[0].y} r=".8" fill={color} />}
            {feature.canopyPoints && <polygon points={vertices(feature.canopyPoints)} fill={color} fillOpacity={.15} />}
          </g>
        })}
        {preview && active && (drawingGeometry === 'area' && current?.method && current.method !== 'draw'
          ? <polygon points={vertices(preview)} fill={ink(current.feature.color)} fillOpacity=".1" stroke={ink(current.feature.color)} strokeWidth=".8" />
          : <polyline points={vertices(preview)} fill="none" stroke={ink(current?.feature.color)} strokeWidth=".8" />)}
      </svg>
      {displayed.map(feature => {
        if (feature.kind === 'sketch' && !editing && !showLabels) return null
        const label = mapFeatureTypes[feature.kind]
        const spot = feature.labelPosition ?? (label[1] === 'point' ? feature.points[0] : middle(feature.points))
        return <span key={feature.id} className="place-feature-label" style={{ left: clamp(spot.x) + '%', top: clamp(spot.y) + '%', color: ink(feature.color) }}>
          {label[2]} {feature.name}
        </span>
      })}
    </div>
    {active && <div className="place-features-input" aria-hidden="true" onPointerDown={begin} onPointerMove={draw}
      onPointerUp={event => finish(event)} onPointerCancel={event => finish(event, true)} onLostPointerCapture={event => finish(event, true)}
      onClick={event => event.stopPropagation()} />}
  </>, boardElement) : null

  return <>
    {editing && <section className="place-features-editor" aria-label="Features on this growing place">
      <div className="field-actions">
        {!current && <>
          <button type="button" className="field-button" onClick={() => create('text')}>Add text</button>
          <button type="button" className="field-button" onClick={() => create('sketch')}>Sketch</button>
        </>}
        <label>Add a map feature <select value="" onChange={event => {
          const value = event.target.value
          const prior = value.startsWith('custom:') && customChoices.find(item => item.id === value.slice(7))
          if (prior) create(prior.kind, prior.name)
          else if (value) create(value as MapFeatureKind)
        }}>
          <option value="">Choose what to add</option>
          {customChoices.length > 0 && <optgroup label="Your custom features">{customChoices.map(item =>
            <option key={item.id} value={'custom:' + item.id}>{item.name}</option>)}</optgroup>}
          <optgroup label="Make your own">{Object.entries(customMapLabels).map(([kind, label]) =>
            <option key={kind} value={kind}>{label}</option>)}</optgroup>
          {mapPresetGroups().map(group => <optgroup key={group.label} label={group.label}>
            {group.kinds.map(kind => <option key={kind} value={kind}>{mapFeatureTypes[kind][0]}</option>)}
          </optgroup>)}
        </select></label>
        {records.length > 0 && <label>Edit a map feature <select value={saved?.id ?? ''} onChange={event => {
          const existing = records.find(item => item.id === event.target.value)
          setNotice('')
          setDraft(existing ? { feature: existing, history: [] } : undefined)
        }}>
          <option value="">Choose a saved feature</option>
          {records.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>}
        {!current && undo && <button type="button" className="field-button" onClick={() => {
          onSave(undo); setUndo(undefined); setNotice('Feature change undone.')
        }}>Undo feature change</button>}
      </div>
      {current && <>
        <div className="field-controls">
          <label>{current.feature.kind === 'text' ? 'Map text' : 'Name'}<input value={current.feature.name} onChange={event => update({ name: event.target.value })} /></label>
          {current.feature.kind === 'driveway' && <label>Driveway width on map<input type="range" min="1" max="14"
            value={drivewayWidth(current.feature)} onChange={event => update({ lineWidth: Number(event.target.value) })} /></label>}
          <label>Colour<input type="color" value={ink(current.feature.color)} onChange={event => update({ color: event.target.value })} /></label>
          {drawing && drawingGeometry !== 'point' && <label>Drawing tool <select value={current.method ?? 'draw'}
            onChange={event => setDraft({ ...current, method: event.target.value as DrawMethod })}>
            <option value="draw">Draw</option>
            {drawingGeometry === 'area' && <><option value="rectangle">Rectangle</option><option value="oval">Oval or circle</option></>}
            {drawingGeometry === 'line' && <option value="straight">Straight line</option>}
          </select></label>}
        </div>
        <p>{current.operation === 'label' ? 'Tap the layout to place the label. The drawing stays put.'
          : current.operation === 'move' ? 'Tap where you want the feature to sit.'
            : drawing ? drawingGeometry === 'point' ? 'Tap the layout where it belongs.'
              : current.operation === 'canopy' ? 'Press and drag around the tree shade, then release to preview the canopy.'
                : 'Press and drag on the layout to draw. Release to preview the drawing.'
              : 'Save to keep your changes on this growing place.'}</p>
        <div className="field-actions">
          {current.feature.points.length > 0 && current.operation === 'draw' && geometry !== 'point' && <button type="button" className="field-button"
            onClick={() => setDraft({ ...current, operation: undefined })}>Done drawing</button>}
          {current.feature.points.length > 0 && !current.operation && <>
            <button type="button" className="field-button" onClick={() => setDraft({ ...current, operation: 'move' })}>Move feature</button>
            <button type="button" className="field-button" onClick={() => setDraft({ ...current, operation: 'label' })}>Move label</button>
            {geometry !== 'point' && <button type="button" className="field-button" onClick={() => setDraft({ ...current, operation: 'draw', method: 'draw' })}>Redraw feature</button>}
          </>}
          {current.feature.kind === 'tree' && current.feature.points.length > 0 && (!current.operation || current.operation === 'canopy') && <>
            {!current.operation && <button type="button" className="field-button" onClick={() => setDraft({ ...current, operation: 'canopy', method: 'draw' })}>
              {current.feature.canopyPoints?.length ? 'Redraw canopy' : 'Draw canopy'}</button>}
            {current.operation === 'canopy' && <button type="button" className="field-button" onClick={() => setDraft({ ...current, operation: undefined })}>Done drawing canopy</button>}
            {current.feature.canopyPoints?.length ? <button type="button" className="field-button" onClick={() => setDraft({
              ...current, feature: { ...current.feature, canopyPoints: undefined }, history: [...current.history, current.feature],
            })}>Remove canopy</button> : null}
          </>}
          {current.history.length > 0 && <button type="button" className="field-button" onClick={() => {
            const previous = current.history.at(-1)!
            const feature = { ...current.feature, points: previous.points, canopyPoints: previous.canopyPoints }
            setDraft({ ...current, feature, history: current.history.slice(0, -1), operation: feature.points.length ? current.operation : 'draw' })
          }}>Undo drawing</button>}
          <button type="button" className="field-button" disabled={!current.feature.name.trim() || !geometry ||
            !usefulDrawing(current.feature.points, geometry) || current.operation === 'move' || current.operation === 'label'}
            onClick={saveDraft}>{current.feature.kind === 'text' ? 'Save text' : current.feature.kind === 'sketch' ? 'Save sketch' : 'Save feature'}</button>
          <button type="button" className="field-button" onClick={() => { setDraft(undefined); setNotice('Feature edits discarded.') }}>Cancel</button>
          {saved && <button type="button" className="field-button" onClick={() => save(records.filter(item => item.id !== saved.id),
            'Feature removed from this layout. Plant records were not changed.')}>Remove feature</button>}
        </div>
      </>}
      <p className="place-features-notice" role="status">{notice}</p>
    </section>}
    {layer}
  </>
}
