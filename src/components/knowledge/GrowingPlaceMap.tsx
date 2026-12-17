import { useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import type { GrowingPlace } from '../../types'
import { FieldIllustration } from './SowingGuide'
import { localDay } from './fieldGuideUtils'
import MapFootprintControls, { areaFromCorners, footprintStyle } from './MapFootprintControls'

type Position = NonNullable<GrowingPlace['mapPosition']>
const initialPosition = (index: number, total: number): Position => {
  const columns = [19, 51, 81, 32, 66]
  const rowCount = Math.max(3, Math.ceil(total / columns.length))
  const row = Math.floor(index / columns.length)
  return {
    x: columns[index % columns.length],
    y: 15 + (row + (index % columns.length > 2 ? 0.45 : 0)) * 72 / rowCount,
  }
}
const icon = (kind: GrowingPlace['kind']) => kind === 'grow-bag' ? 13 : kind === 'pot' ? 14 : kind === 'vine' ? 15 : 12

interface Props {
  places: GrowingPlace[]
  initialPlaceId?: string
  onUpdate: (place: GrowingPlace) => void
  onOpen: (id: string) => void
  onPlantingAdvice: (id: string) => void
}

export default function GrowingPlaceMap({ places, initialPlaceId = '', onUpdate, onOpen, onPlantingAdvice }: Props) {
  const [editing, setEditing] = useState(false)
  const [showLabels, setShowLabels] = useState(false)
  const [outlining, setOutlining] = useState(false)
  const [firstCorner, setFirstCorner] = useState<Position>()
  const [selectedId, setSelectedId] = useState(initialPlaceId)
  const [undo, setUndo] = useState<{ id: string; position?: Position; footprint?: GrowingPlace['mapFootprint'] }[]>([])
  const [preview, setPreview] = useState<{ id: string; position: Position }>()
  const [moving, setMoving] = useState(false)
  const [location, setLocation] = useState('')
  const [date, setDate] = useState(localDay())
  const [notice, setNotice] = useState('')
  const board = useRef<HTMLDivElement>(null)
  const dragging = useRef<{ id: string; x: number; y: number } | null>(null)
  const selected = places.find(place => place.id === selectedId)
  const remember = (place: GrowingPlace, position: Position) => {
    setUndo(history => [...history, { id: place.id, position: place.mapPosition, footprint: place.mapFootprint }])
    onUpdate({ ...place, mapPosition: position })
    setNotice('Map arrangement saved.')
  }
  const getPosition = (event: PointerEvent) => {
    const bounds = board.current!.getBoundingClientRect()
    const clamp = (value: number) => Math.min(87, Math.max(13, Math.round(value)))
    return { x: clamp((event.clientX - bounds.left) * 100 / bounds.width), y: clamp((event.clientY - bounds.top) * 100 / bounds.height) }
  }

  return <section className="field-guide" aria-label="Garden map">
    <div className="field-heading"><div><p className="section-label">Growing Places</p><h3>Your garden map</h3><p>Arrange paddocks, yards and beds on one map. Open a place to view its planting layout.</p></div></div>
    <div className="field-actions"><button type="button" className="field-button" aria-pressed={editing} onClick={() => { setEditing(!editing); setOutlining(false) }}>{editing ? 'Done arranging' : 'Arrange map'}</button>
      <button type="button" className="field-button field-label-toggle" aria-pressed={showLabels} onClick={() => setShowLabels(!showLabels)}>Show all labels</button>
      {editing && <button type="button" className="field-button" disabled={!undo.length} onClick={() => {
        const change = undo.at(-1)
        const place = places.find(item => item.id === change?.id)
        if (place && change) {
          onUpdate({ ...place, mapPosition: change.position, mapFootprint: change.footprint })
          setNotice('Map arrangement restored.')
        }
        setUndo(history => history.slice(0, -1))
      }}>Undo arrangement</button>}</div>
    {outlining && <p>{firstCorner ? 'Tap the opposite corner of the area.' : 'Tap one corner of the area.'}</p>}
    <div className="field-map" ref={board} data-editing={editing} data-action={outlining ? 'outline' : undefined}
      data-show-labels={showLabels} style={{ minHeight: Math.max(420, Math.ceil(places.length / 4) * 115) }} onClick={event => {
        if (!outlining || !selected) return
        const bounds = event.currentTarget.getBoundingClientRect()
        const clamp = (value: number) => Math.max(5, Math.min(95, value))
        const point = { x: clamp((event.clientX - bounds.left) * 100 / bounds.width), y: clamp((event.clientY - bounds.top) * 100 / bounds.height) }
        if (!firstCorner) { setFirstCorner(point); return }
        const area = areaFromCorners(firstCorner, point, selected.mapFootprint?.shape ?? 'rectangle')
        setUndo(history => [...history, { id: selected.id, position: selected.mapPosition, footprint: selected.mapFootprint }])
        onUpdate({ ...selected, mapPosition: area.position, mapFootprint: area.footprint })
        setOutlining(false)
        setFirstCorner(undefined)
        setNotice('Area outline saved.')
      }}>
      {!places.length && <p>Add a Growing Place to start your map.</p>}
      <div className="field-map-path" aria-hidden="true" />
      {places.map((place, index) => {
        const position = preview?.id === place.id ? preview.position : place.mapPosition ?? initialPosition(index, places.length)
        return <button type="button" className="field-marker" key={place.id} aria-label={place.name} aria-pressed={selectedId === place.id}
          data-footprint={place.mapFootprint?.shape} style={{ left: `${position.x}%`, top: `${position.y}%`, ...(place.mapFootprint && footprintStyle(place.mapFootprint)) }}
          onClick={() => { setSelectedId(place.id); setMoving(false) }}
          onPointerDown={event => {
            if (!editing || event.button !== 0) return
            dragging.current = { id: place.id, x: event.clientX, y: event.clientY }
            event.currentTarget.setPointerCapture(event.pointerId)
          }}
          onPointerMove={event => {
            const drag = dragging.current
            if (drag?.id === place.id && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 5) setPreview({ id: place.id, position: getPosition(event) })
          }}
          onPointerUp={event => {
            const drag = dragging.current
            if (drag?.id === place.id && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 5) remember(place, getPosition(event))
            dragging.current = null
            setPreview(undefined)
          }}
          onPointerCancel={() => { dragging.current = null; setPreview(undefined) }}>
          <FieldIllustration tile={icon(place.kind)} /><span>{place.name}</span>
        </button>
      })}
    </div>
    {selected && <article className="field-crop">
      <h4>{selected.name}</h4>
      <div className="field-actions">
        <button type="button" className="field-button" onClick={() => onOpen(selected.id)}>Open Growing Place</button>
        <button type="button" className="field-button" onClick={() => onPlantingAdvice(selected.id)}>What can I plant here?</button>
        <button type="button" className="field-button" onClick={() => { setMoving(!moving); setLocation(''); setDate(localDay()) }}>Record a real move</button>
      </div>
      {editing && <div className="field-actions" aria-label="Move marker">
        {([['← Left', -5, 0], ['↑ Up', 0, -5], ['↓ Down', 0, 5], ['→ Right', 5, 0]] as const).map(([label, dx, dy]) => <button className="field-button" type="button" key={label} onClick={() => {
          const position = selected.mapPosition ?? initialPosition(places.indexOf(selected), places.length)
          const clamp = (value: number) => Math.min(87, Math.max(13, value))
          remember(selected, { x: clamp(position.x + dx), y: clamp(position.y + dy) })
        }}>{label}</button>)}
      </div>}
      {editing && <MapFootprintControls value={selected.mapFootprint} drawing={outlining}
        onDraw={() => { setOutlining(!outlining); setFirstCorner(undefined) }} onChange={footprint => {
        setUndo(history => [...history, { id: selected.id, position: selected.mapPosition, footprint: selected.mapFootprint }])
        onUpdate({ ...selected, mapFootprint: footprint })
        setNotice('Area shape saved.')
      }} />}
      {moving && <form onSubmit={event => {
        event.preventDefault()
        if (!location.trim()) return
        onUpdate({ ...selected, physicalMoves: [...(selected.physicalMoves ?? []), { id: crypto.randomUUID(), date, location: location.trim() }] })
        setMoving(false)
        setNotice('Physical move saved to this Growing Place.')
      }}>
        <p>The place and all its Plant Stories stay together.</p>
        <div className="field-controls"><label>New physical location<input value={location} required onChange={event => setLocation(event.target.value)} placeholder="East side of the house" /></label>
        <label>Move date<input type="date" value={date} required onChange={event => setDate(event.target.value)} /></label></div>
        <button type="submit" className="field-button">Save move</button>
      </form>}
      <PlaceMoveHistory place={selected} />
    </article>}
    <p role="status">{notice}</p>
  </section>
}

export function PlaceMoveHistory({ place }: { place: GrowingPlace }) {
  if (!place.physicalMoves?.length) return null
  return <div><h4>Physical location history</h4><ol>{[...place.physicalMoves].sort((a, b) => b.date.localeCompare(a.date)).map(move => <li key={move.id}><time dateTime={move.date}>{move.date}</time> · {move.location}</li>)}</ol></div>
}
