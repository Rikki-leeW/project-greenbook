import { useState } from 'react'
import type { MouseEvent } from 'react'
import type { GrowingPlace, PlantStory } from '../../types'
import { FieldIllustration, plantIllustrationTile } from './SowingGuide'
import './field-guide.css'

type Marker = NonNullable<GrowingPlace['layoutMarkers']>[number]

interface Props {
  place: GrowingPlace
  plants: PlantStory[]
  onSave: (place: GrowingPlace) => void
  onOpenPlant: (id: string) => void
}

export default function GrowingPlaceLayout({ place, plants, onSave, onOpenPlant }: Props) {
  const [editing, setEditing] = useState(false)
  const [selectedId, setSelectedId] = useState('')
  const [moving, setMoving] = useState(false)
  const [kind, setKind] = useState<Marker['kind']>('plant')
  const [label, setLabel] = useState('')
  const [plantId, setPlantId] = useState('')
  const [amount, setAmount] = useState(1)
  const [direction, setDirection] = useState<'across' | 'down'>('across')
  const [undo, setUndo] = useState<Marker[]>()
  const [notice, setNotice] = useState('')
  const markers = place.layoutMarkers ?? []
  const selected = markers.find(marker => marker.id === selectedId)
  const linked = plants.find(plant => plant.id === plantId)
  const selectedPlant = plants.find(plant => plant.id === selected?.plantId)
  const markerName = (marker: Marker) => plants.find(plant => plant.id === marker.plantId)?.displayName || marker.label
  const save = (next: Marker[]) => {
    setUndo(markers)
    onSave({ ...place, layoutMarkers: next })
    setNotice('Layout saved.')
  }
  const position = (event: MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const clamp = (value: number) => Math.min(89, Math.max(11, Math.round(value)))
    return { x: clamp((event.clientX - rect.left) / rect.width * 100), y: clamp((event.clientY - rect.top) / rect.height * 100) }
  }
  const canAdd = kind === 'trellis' || !!(label.trim() || linked)
  function addAt(x: number, y: number) {
    if (!canAdd) return
    const count = kind === 'trellis' ? 1 : Math.max(1, Math.min(6, Math.floor(amount) || 1))
    const spacing = 15
    const start = Math.min(direction === 'across' ? x : y, 89 - (count - 1) * spacing)
    const newMarkers = Array.from({ length: count }, (_, i): Marker => ({
      id: crypto.randomUUID(),
      label: kind === 'trellis' ? label.trim() || 'Trellis' : linked?.displayName || linked?.plantName || label.trim(),
      plantId: kind === 'plant' ? linked?.id : undefined,
      kind,
      x: count > 1 && direction === 'across' ? start + i * spacing : x,
      y: count > 1 && direction === 'down' ? start + i * spacing : y,
    }))
    save([...markers, ...newMarkers])
    setSelectedId(newMarkers[0].id)
  }

  return <section id="sprig-place-layout" className="field-guide" aria-label="Planting layout">
    <div className="field-heading"><div><p className="section-label">Inside {place.name}</p><h3>Planting layout</h3></div></div>
    <div className="field-actions">
      <button type="button" className="field-button" aria-pressed={editing} onClick={() => { setEditing(!editing); setMoving(false) }}>{editing ? 'Done editing' : 'Edit layout'}</button>
      {editing && <button type="button" className="field-button" disabled={!undo} onClick={() => {
        if (!undo) return
        onSave({ ...place, layoutMarkers: undo })
        setUndo(undefined)
        setMoving(false)
        setNotice('Previous layout restored.')
      }}>Undo layout change</button>}
    </div>
    {editing && <>
      <div className="field-controls">
        <label>Marker type<select value={kind} onChange={event => { setKind(event.target.value === 'trellis' ? 'trellis' : 'plant'); setMoving(false) }}><option value="plant">Plant</option><option value="trellis">Trellis</option></select></label>
        {kind === 'plant' && plants.length > 0 && <label>Plant Story<select value={plantId} onChange={event => setPlantId(event.target.value)}>
          <option value="">Use a custom label</option>
          {plants.map(plant => <option key={plant.id} value={plant.id}>{plant.displayName || plant.plantName}</option>)}
        </select></label>}
        {(kind === 'trellis' || !linked) && <label>Marker name<input value={label} onChange={event => setLabel(event.target.value)} placeholder={kind === 'trellis' ? 'Trellis' : 'e.g. Cucumber'} /></label>}
        {kind === 'plant' && <>
          <label>Plants to place<input type="number" min="1" max="6" value={amount} onChange={event => setAmount(Number(event.target.value))} /></label>
          {amount > 1 && <label>Row direction<select value={direction} onChange={event => setDirection(event.target.value === 'down' ? 'down' : 'across')}><option value="across">Across</option><option value="down">Down</option></select></label>}
        </>}
      </div>
      <p>{moving ? 'Tap an open spot to move the selected marker.' : 'Tap an open spot in the bed to place a marker or row.'}</p>
      <button type="button" className="field-button" disabled={!canAdd || moving} onClick={() => addAt(25, 45)}>Place in bed</button>
    </>}
    <div className="field-bed" data-editing={editing} onClick={event => {
      if (!editing || event.target !== event.currentTarget) return
      const point = position(event)
      if (moving && selected) {
        save(markers.map(marker => marker.id === selected.id ? { ...marker, ...point } : marker))
        setMoving(false)
      } else addAt(point.x, point.y)
    }}>
      {!markers.length && <p>Place plants and supports wherever they grow.</p>}
      {markers.map(marker => <button type="button" key={marker.id} className="field-marker" aria-pressed={selectedId === marker.id}
        style={{ left: `${marker.x}%`, top: `${marker.y}%` }} onClick={() => { setSelectedId(marker.id); setMoving(false) }}>
        <FieldIllustration tile={marker.kind === 'trellis' ? 15 : plantIllustrationTile(plants.find(plant => plant.id === marker.plantId)?.plantName ?? marker.label)} /><span>{markerName(marker)}</span>
      </button>)}
    </div>
    {selected && <div className="field-actions" aria-label={`Selected marker: ${markerName(selected)}`}>
      {selectedPlant && <button type="button" className="field-button" onClick={() => onOpenPlant(selectedPlant.id)}>Open Plant Story</button>}
      {editing && <>
        <button type="button" className="field-button" aria-pressed={moving} onClick={() => setMoving(!moving)}>Move marker</button>
        {([['Left', -4, 0], ['Right', 4, 0], ['Up', 0, -4], ['Down', 0, 4]] as const).map(([name, dx, dy]) =>
          <button key={name} type="button" className="field-button" onClick={() => save(markers.map(marker => marker.id === selected.id
            ? { ...marker, x: Math.min(89, Math.max(11, marker.x + dx)), y: Math.min(89, Math.max(11, marker.y + dy)) }
            : marker))}>{name}</button>)}
        <button type="button" className="field-button" onClick={() => { save(markers.filter(marker => marker.id !== selected.id)); setMoving(false) }}>Remove marker</button>
      </>}
    </div>}
    <p role="status">{notice}</p>
  </section>
}
