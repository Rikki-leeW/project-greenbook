import { useRef, useState } from 'react'
import type { GrowingPlace, PlantStory } from '../../types'
import { FieldIllustration, plantIllustrationTile } from './SowingGuide'
import './field-guide.css'

type Marker = NonNullable<GrowingPlace['layoutMarkers']>[number]
type Stroke = NonNullable<GrowingPlace['layoutStrokes']>[number]
const markerLabels = { plant: '', orchard: '', forage: '', trellis: 'Trellis', building: 'Building', round: 'Round feature', text: '' }

interface Props {
  place: GrowingPlace
  plants: PlantStory[]
  onSave: (place: GrowingPlace, newStories?: PlantStory[]) => void
  onOpenPlant: (id: string) => void
}

export default function GrowingPlaceLayout({ place, plants, onSave, onOpenPlant }: Props) {
  const [editing, setEditing] = useState(false)
  const [selectedId, setSelectedId] = useState('')
  const [action, setAction] = useState<'add' | 'move' | 'duplicate' | 'draw'>()
  const [color, setColor] = useState('#355840')
  const [strokePreview, setStrokePreview] = useState<Stroke>()
  const drawing = useRef<{ pointer: number; stroke: Stroke }>(null)
  const [scattered, setScattered] = useState(false)
  const [seedCount, setSeedCount] = useState('')
  const [treeCount, setTreeCount] = useState('')
  const [forageMix, setForageMix] = useState('')
  const [treeVariety, setTreeVariety] = useState('')
  const [preview, setPreview] = useState<{ id: string; x: number; y: number }>()
  const drag = useRef<{ id: string; pointer: number; x: number; y: number }>(null)
  const board = useRef<HTMLDivElement>(null)
  const [kind, setKind] = useState<Marker['kind']>('plant')
  const [label, setLabel] = useState('')
  const [plantId, setPlantId] = useState('')
  const [amount, setAmount] = useState(1)
  const [direction, setDirection] = useState<'across' | 'down'>('across')
  const [undo, setUndo] = useState<Marker[]>()
  const [notice, setNotice] = useState('')
  const markers = place.layoutMarkers ?? []
  const strokes = place.layoutStrokes ?? []
  const selected = markers.find(marker => marker.id === selectedId)
  const linked = plants.find(plant => plant.id === plantId)
  const selectedPlant = plants.find(plant => plant.id === selected?.plantId)
  const markerName = (marker: Marker) => plants.find(plant => plant.id === marker.plantId)?.displayName || marker.label
  const save = (next: Marker[], stories: PlantStory[] = []) => {
    setUndo(markers)
    onSave({ ...place, layoutMarkers: next }, stories)
    setNotice(stories.length ? 'Layout and Plant Stories saved.' : 'Layout saved.')
  }
  const clamp = (value: number) => Math.min(89, Math.max(11, Math.round(value)))
  const position = (clientX: number, clientY: number, margin = 11) => {
    const rect = board.current!.getBoundingClientRect()
    const fit = (value: number) => Math.min(100 - margin, Math.max(margin, value))
    return { x: fit((clientX - rect.left) / rect.width * 100), y: fit((clientY - rect.top) / rect.height * 100) }
  }
  const trees = Number(treeCount)
  const canAdd = kind === 'orchard' ? !!label.trim() && Number.isSafeInteger(trees) && trees > 0 :
    kind === 'plant' ? !!(label.trim() || linked) : (kind !== 'text' && kind !== 'forage') || !!label.trim()
  const seedBatch = kind === 'plant' && !linked && scattered
  const count = kind === 'plant' && !seedBatch ? Math.max(1, Math.min(6, Math.floor(amount) || 1)) : 1
  const spacing = 15
  function createStory(name: string, original?: PlantStory, isSeedBatch = false): PlantStory {
    const quantity = Number(seedCount)
    const now = new Date()
    return {
      id: crypto.randomUUID(), plantName: original?.plantName || name, variety: original?.variety,
      displayName: name, basedOnPlantStoryId: original?.id,
      startMethod: isSeedBatch ? 'seed' : original?.startMethod ?? 'other',
      seedSowingLocation: isSeedBatch ? 'direct' : undefined,
      sownDate: isSeedBatch ? now.toLocaleDateString('sv-SE') : undefined,
      quantity: isSeedBatch ? (Number.isSafeInteger(quantity) && quantity > 0 ? quantity : undefined) : 1,
      plantedDate: '', enteredDate: now.toISOString(), status: 'growing', currentGrowingPlaceId: place.id,
    }
  }
  function addAt(x: number, y: number) {
    if (!canAdd) return
    const start = Math.min(direction === 'across' ? x : y, 89 - (count - 1) * spacing)
    const stories: PlantStory[] = []
    const name = (kind === 'plant' && (linked?.displayName || linked?.plantName)) || label.trim() || markerLabels[kind]
    const newMarkers = Array.from({ length: count }, (_, i): Marker => {
      if (kind === 'forage') {
        const story = { ...createStory(name), quantity: undefined, notes: forageMix.trim() || undefined }
        stories.push(story)
        return { id: crypto.randomUUID(), label: name, plantId: story.id, kind, x, y }
      }
      if (kind === 'orchard') {
        const variety = treeVariety.trim() || undefined
        const displayName = [name, variety].filter(Boolean).join(' · ')
        const story = { ...createStory(name), variety, displayName, quantity: trees, currentQuantity: trees }
        stories.push(story)
        return { id: crypto.randomUUID(), label: displayName, plantId: story.id, kind, x, y }
      }
      const story = kind === 'plant' && !linked ? createStory(name, undefined, seedBatch) : linked
      if (story && !linked) stories.push(story)
      return {
        id: crypto.randomUUID(), label: name, plantId: kind === 'plant' ? story?.id : undefined, kind,
        seedBatch: seedBatch || undefined,
        color: kind === 'text' ? color : undefined,
        x: count > 1 && direction === 'across' ? start + i * spacing : x,
        y: count > 1 && direction === 'down' ? start + i * spacing : y,
      }
    })
    save([...markers, ...newMarkers], stories)
    setSelectedId(newMarkers[0].id)
    setAction(undefined)
  }
  function placeInFreeSpace() {
    const coordinates = [12, 27, 42, 57, 72, 87]
    for (const y of coordinates) {
      for (const x of coordinates) {
        const end = (direction === 'across' ? x : y) + (count - 1) * spacing
        if (end > 89) continue
        const spots = Array.from({ length: count }, (_, i) => ({
          x: x + (direction === 'across' ? i * spacing : 0),
          y: y + (direction === 'down' ? i * spacing : 0),
        }))
        if (spots.some(spot => markers.some(marker => Math.hypot(marker.x - spot.x, marker.y - spot.y) < 12))) continue
        addAt(x, y)
        return
      }
    }
    setNotice('No clear space for this placement. Move a marker, use a smaller row, or choose a spot.')
  }
  function moveMarker(id: string, point: { x: number; y: number }) {
    save(markers.map(marker => marker.id === id ? { ...marker, ...point } : marker))
    setAction(undefined)
  }
  function duplicateAt(marker: Marker, point: { x: number; y: number }) {
    const story = marker.kind === 'plant' ? createStory(markerName(marker), selectedPlant) : undefined
    const copy = { ...marker, ...point, id: crypto.randomUUID(), plantId: story?.id, seedBatch: undefined }
    save([...markers, copy], story ? [story] : [])
    setSelectedId(copy.id)
    setAction(undefined)
  }
  function toggleAction(next: typeof action) {
    setAction(action === next ? undefined : next)
  }

  return <section id="sprig-place-layout" className="field-guide" aria-label="Planting layout">
    <div className="field-heading"><div><p className="section-label">Inside {place.name}</p><h3>Planting layout</h3></div></div>
    <div className="field-actions">
      <button type="button" className="field-button" aria-pressed={editing} onClick={() => { setEditing(!editing); setAction(undefined) }}>{editing ? 'Done editing' : 'Edit layout'}</button>
      {editing && <button type="button" className="field-button" disabled={!undo} onClick={() => {
        if (!undo) return
        onSave({ ...place, layoutMarkers: undo })
        setUndo(undefined)
        setAction(undefined)
        setNotice('Previous layout restored. Plant Stories are kept.')
      }}>Undo marker changes</button>}
    </div>
    {editing && <>
      <div className="field-controls">
        <label>Marker type<select value={kind} onChange={event => { setKind(event.target.value as Marker['kind']); setLabel(''); setAction(undefined) }}><option value="plant">Plant</option><option value="orchard">Orchard block</option><option value="forage">Forage patch</option><option value="trellis">Trellis</option><option value="building">Building</option><option value="round">Round feature</option><option value="text">Text</option></select></label>
        {kind === 'plant' && plants.length > 0 && <label>Plant Story<select value={plantId} onChange={event => { setPlantId(event.target.value); setAction(undefined) }}>
          <option value="">Create new Plant Story</option>
          {plants.map(plant => <option key={plant.id} value={plant.id}>{plant.displayName || plant.plantName}</option>)}
        </select></label>}
        {(kind !== 'plant' || !linked) && <label>{kind === 'forage' ? 'Patch name' : kind === 'orchard' ? 'Tree crop' : kind === 'plant' ? 'Plant name' : kind === 'text' ? 'Map text' : 'Marker name'}<input value={label} onChange={event => setLabel(event.target.value)} placeholder={kind === 'forage' ? 'e.g. Chook forage mix' : kind === 'orchard' ? 'e.g. Mango' : kind === 'plant' ? 'e.g. Cucumber' : kind === 'round' ? 'e.g. Bird bath' : markerLabels[kind]} /></label>}
        {kind === 'forage' && <label>Crops in the mix (optional)<input value={forageMix} onChange={event => setForageMix(event.target.value)} placeholder="e.g. Oats and clover" /></label>}
        {kind === 'orchard' && <>
          <label>Variety (optional)<input value={treeVariety} onChange={event => setTreeVariety(event.target.value)} placeholder="e.g. Kensington Pride" /></label>
          <label>Number of trees<input type="number" min="1" step="1" value={treeCount} onChange={event => setTreeCount(event.target.value)} /></label>
        </>}
        <label>Text and drawing colour<input type="color" value={color} onChange={event => setColor(event.target.value)} /></label>
                {kind === 'plant' && !linked && <label className="field-check"><input type="checkbox" checked={scattered} onChange={event => { setScattered(event.target.checked); setAction(undefined) }} /> Scattered seeds (one batch sown today)</label>}
        {kind === 'plant' && !linked && scattered && <label>Approximate seed count (optional)<input type="number" min="1" step="1" value={seedCount} onChange={event => setSeedCount(event.target.value)} /></label>}
        {kind === 'plant' && (linked || !scattered) && <>
          <label>Plants to place<input type="number" min="1" max="6" value={amount} onChange={event => setAmount(Number(event.target.value))} /></label>
          {amount > 1 && <label>Row direction<select value={direction} onChange={event => setDirection(event.target.value === 'down' ? 'down' : 'across')}><option value="across">Across</option><option value="down">Down</option></select></label>}
        </>}
      </div>
      <p>{action === 'move' ? 'Tap an open spot to move the selected marker.' :
        action === 'duplicate' ? 'Tap an open spot to place one copy.' :
        action === 'add' ? 'Tap an open spot to place once.' :
        action === 'draw' ? 'Drag a finger or mouse across the map to draw.' :
        'Select a marker to see its Plant Story. Drag to move it, or choose where to place a new marker.'}</p>
      <div className="field-actions">
        <button type="button" className="field-button" disabled={!canAdd} onClick={placeInFreeSpace}>Place in bed</button>
        <button type="button" className="field-button" disabled={!canAdd} aria-pressed={action === 'add'} onClick={() => toggleAction('add')}>Choose a spot</button>
        <button type="button" className="field-button" aria-pressed={action === 'draw'} onClick={() => toggleAction('draw')}>Draw on map</button>
        {strokes.length > 0 && <button type="button" className="field-button" onClick={() => {
          onSave({ ...place, layoutStrokes: strokes.slice(0, -1) })
          setNotice('Last drawing stroke removed.')
        }}>Undo last stroke</button>}
      </div>
      {kind === 'plant' && <p>{linked ? 'Markers placed here link to the selected Plant Story.' :
        scattered ? 'One marker represents the whole batch. You can edit its Plant Story later.' :
        'Each new plant gets its own editable Plant Story.'}</p>}
      {kind === 'forage' && <p>One marker and one editable Plant Story for the whole patch.</p>}
      {kind === 'orchard' && <p>Place one marker and one editable Plant Story for the whole block. Record each variety you manage separately as its own block.</p>}
    </>}
    <div className="field-bed" ref={board} data-editing={editing} data-action={action}
      onPointerDown={event => {
        if (action !== 'draw' || !event.isPrimary || event.button !== 0) return
        const stroke = { id: crypto.randomUUID(), color, points: [position(event.clientX, event.clientY, 0)] }
        drawing.current = { pointer: event.pointerId, stroke }
        setStrokePreview(stroke)
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={event => {
        const active = drawing.current
        if (active?.pointer !== event.pointerId || active.stroke.points.length >= 2048) return
        const point = position(event.clientX, event.clientY, 0)
        const last = active.stroke.points.at(-1)!
        if (Math.hypot(point.x - last.x, point.y - last.y) < .25) return
        active.stroke.points.push(point)
        setStrokePreview({ ...active.stroke })
      }}
      onPointerUp={event => {
        const active = drawing.current
        if (active?.pointer !== event.pointerId) return
        if (active.stroke.points.length > 1) {
          onSave({ ...place, layoutStrokes: [...strokes, active.stroke] })
          setNotice('Drawing saved.')
        }
        drawing.current = null
        setStrokePreview(undefined)
      }}
      onLostPointerCapture={event => {
        if (drawing.current?.pointer !== event.pointerId) return
        drawing.current = null
        setStrokePreview(undefined)
      }}
      onClick={event => {
      if (!editing || !action || event.target !== event.currentTarget) return
      const point = position(event.clientX, event.clientY)
      if (action === 'add') addAt(point.x, point.y)
      if (action === 'move' && selected) moveMarker(selected.id, point)
      if (action === 'duplicate' && selected) duplicateAt(selected, point)
    }}>
      {!markers.length && !strokes.length && action !== 'draw' && <p>Place plants and supports wherever they grow.</p>}
      <svg className="field-drawing" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {(strokePreview ? [...strokes, strokePreview] : strokes).map(stroke => <polyline key={stroke.id}
          points={stroke.points.map(({ x, y }) => `${x},${y}`).join(' ')} fill="none" stroke={stroke.color}
          strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}
      </svg>
      {markers.map(marker => <button type="button" key={marker.id} className="field-marker" aria-pressed={selectedId === marker.id}
        style={{ left: `${preview?.id === marker.id ? preview.x : marker.x}%`, top: `${preview?.id === marker.id ? preview.y : marker.y}%` }}
        onClick={() => { setSelectedId(marker.id); setAction(undefined) }}
        onPointerDown={event => {
          if (!editing || action || !event.isPrimary || event.button !== 0) return
          drag.current = { id: marker.id, pointer: event.pointerId, x: event.clientX, y: event.clientY }
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={event => {
          const start = drag.current
          if (start?.pointer !== event.pointerId || start.id !== marker.id || Math.hypot(event.clientX-start.x, event.clientY-start.y) < 5) return
          setPreview({ id: marker.id, ...position(event.clientX, event.clientY) })
        }}
        onPointerUp={event => {
          const start = drag.current
          if (start?.pointer !== event.pointerId) return
          drag.current = null
          setPreview(undefined)
          if (Math.hypot(event.clientX-start.x, event.clientY-start.y) >= 5) {
            moveMarker(marker.id, position(event.clientX, event.clientY))
            setSelectedId(marker.id)
          }
        }}
        onLostPointerCapture={() => { drag.current = null; setPreview(undefined) }}>
        {(marker.kind === 'building' || marker.kind === 'round') ? <span aria-hidden="true" className={marker.kind === 'round' ? 'field-round-feature' : 'field-building'} style={{ width: `${marker.size ?? 48}px` }} /> :
          marker.kind === 'text' ? null :
          <FieldIllustration tile={marker.kind === 'trellis' ? 15 : plantIllustrationTile(plants.find(plant => plant.id === marker.plantId)?.plantName ?? marker.label)} />}
        <span style={marker.kind === 'text' ? { color: marker.color, background: '#fffaf0' } : undefined}>{markerName(marker)}{marker.kind === 'orchard' ? ' · Orchard block' : marker.kind === 'forage' ? ' · Forage patch' : ''}</span>
      </button>)}
    </div>
    {selected && <div className="field-actions" aria-label={`Selected marker: ${markerName(selected)}`}>
      {selected.seedBatch && <span>Scattered seed batch{selectedPlant?.quantity ? ` · about ${selectedPlant.quantity} seeds` : ''}</span>}
      {selected.kind === 'orchard' && selectedPlant && <span>{selectedPlant.currentQuantity ?? selectedPlant.quantity} trees in this block. To track a tree separately, open the story and choose Separate this planting.</span>}
      {selected.kind === 'plant' && !selectedPlant && <span>Marker only</span>}
      {selectedPlant && <button type="button" className="field-button" onClick={() => onOpenPlant(selectedPlant.id)}>Open Plant Story</button>}
      {editing && <>
        {selected.kind === 'plant' && !selectedPlant && <button type="button" className="field-button" onClick={() => {
          const story = createStory(selected.label)
          save(markers.map(marker => marker.id === selected.id ? { ...marker, plantId: story.id } : marker), [story])
          setAction(undefined)
        }}>Create Plant Story</button>}
        {!selected.seedBatch && selected.kind !== 'orchard' && selected.kind !== 'forage' && <button type="button" className="field-button" aria-pressed={action === 'duplicate'} onClick={() => toggleAction('duplicate')}>{selected.kind === 'plant' ? 'Duplicate plant' : 'Duplicate marker'}</button>}
        {(selected.kind === 'building' || selected.kind === 'round') && <label>Feature size <input type="range" min="32" max="96" value={selected.size ?? 48} onChange={event =>
          save(markers.map(marker => marker.id === selected.id ? { ...marker, size: Number(event.target.value) } : marker))} /></label>}
        {selected.kind === 'text' && <label>Selected text colour <input type="color" value={selected.color ?? '#355840'} onChange={event =>
          save(markers.map(marker => marker.id === selected.id ? { ...marker, color: event.target.value } : marker))} /></label>}
        <button type="button" className="field-button" aria-pressed={action === 'move'} onClick={() => toggleAction('move')}>Move marker</button>
        {([['Left', -4, 0], ['Right', 4, 0], ['Up', 0, -4], ['Down', 0, 4]] as const).map(([name, dx, dy]) =>
          <button key={name} type="button" className="field-button" onClick={() => save(markers.map(marker => marker.id === selected.id
            ? { ...marker, x: clamp(marker.x + dx), y: clamp(marker.y + dy) }
            : marker))}>{name}</button>)}
        <button type="button" className="field-button" onClick={() => { save(markers.filter(marker => marker.id !== selected.id)); setAction(undefined) }}>Remove marker</button>
      </>}
    </div>}
    <p role="status">{notice}</p>
  </section>
}
