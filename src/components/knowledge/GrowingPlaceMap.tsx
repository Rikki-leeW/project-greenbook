import { useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import type { GrowingPlace, GardenPlan, PlantStory } from '../../types'
import {
  drawablePlaces, mapContainerKinds, mapFeatureTypes, mapSurfaceKinds, outlineForPlace,
  propertyAreaId, safeMapFeatures, usefulDrawing,
  type DrawablePlace, type GardenMapFeature, type MapFeatureKind, type MapGeometry, type MapPoint,
} from '../../data/gardenMap'
import MapViewport from './MapViewport'
import { localDay } from './fieldGuideUtils'
import MapFootprintControls, { areaFromCorners, footprintStyle } from './MapFootprintControls'

function initialPosition(index: number, total: number): MapPoint {
  const columns = [19, 51, 81, 32, 66]
  const rowCount = Math.max(3, Math.ceil(total / columns.length))
  return { x: columns[index % columns.length], y: 15 + (Math.floor(index / columns.length) + (index % columns.length > 2 ? .45 : 0)) * 72 / rowCount }
}
const symbols: Partial<Record<GrowingPlace['kind'], string>> = {
  'garden-bed': '▱', 'raised-bed': '▣', pot: '🪴', 'grow-bag': '♧', 'planter-box': '▰',
  greenhouse: '⌂', 'shade-house': '◒', deck: '▤', patio: '▦', balcony: '▧', courtyard: '▩',
  'rock-wall': '▥', 'retaining-wall': '▥', orchard: '♣', vine: '❧', indoor: '⌂',
}
function PlaceMark({ kind }: { kind: GrowingPlace['kind'] }) {
  let drawing
  if (kind === 'deck' || kind === 'patio') drawing = <>
    <path d="M4 5h16v13H4zM4 9h16M4 13h16M8 5v4m7 0v4m-5 0v5" />
    {kind === 'deck' && <path d="M4 18v3m16-3v3" />}
  </>
  else if (kind === 'raised-bed') drawing = <>
    <path d="M3 12l4-3h13l-3 3H3zm0 0v7h14v-7m0 7 3-3V9M6 15h8" />
    <path d="M9 10V5m0 3c-3 0-4-1-4-3 2 0 4 0 4 3Zm0 1c3 0 4-2 4-4-2 0-4 1-4 4Z" />
  </>
  else if (kind === 'garden-bed') drawing = <>
    <path d="M2 18c4-2 5 2 9 0s6-2 11 0M7 17v-5m0 2c-3 0-4-2-4-4 3 0 4 1 4 4Zm10 2v-7m0 4c-3 0-4-2-4-4 3 0 4 1 4 4Zm0 0c3 0 4-2 4-4-3 0-4 1-4 4Z" />
  </>
  else if (kind === 'rock-wall' || kind === 'retaining-wall') drawing = <path d="M3 8h18v12H3zM3 12h18M3 16h18M8 8v4m8 0v4m-9 0v4m6-4v4" />
  else if (kind === 'pot' || kind === 'grow-bag' || kind === 'planter-box') drawing = <>
    <path d={kind === 'grow-bag' ? 'M6 11h12l2 4v6H4v-6zM7 13c-3 0-4-2-3-4m13 4c3 0 4-2 3-4' : kind === 'planter-box' ? 'M3 12h18v8H3zM3 15h18' : 'M5 11h14v3H5zm1 3 2 7h8l2-7'} />
    <path d="M12 11V5m0 4c-4 0-5-2-5-4 3 0 5 1 5 4Zm0 0c4 0 5-2 5-4-3 0-5 1-5 4Z" />
  </>
  else return <span className="gom-place-glyph" aria-hidden="true">{symbols[kind] ?? '◇'}</span>
  return <svg className="gom-place-drawing" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{drawing}</svg>
}
type Draft = { place?: DrawablePlace; feature?: MapFeatureKind; redrawId?: string; redrawFeatureId?: string; name: string; points: MapPoint[] }
type Undo = { type: 'place'; place: GrowingPlace } | { type: 'features'; features: GardenMapFeature[] }
type Move = { id: string; x: number; y: number }
const draftGeometry = (draft: Draft): MapGeometry => draft.redrawId ? 'area' : draft.place ? drawablePlaces[draft.place][1] : mapFeatureTypes[draft.feature ?? 'landmark'][1]
const pointList = (points: readonly MapPoint[]) => points.map(p => p.x + ',' + p.y).join(' ')
const center = (points: readonly MapPoint[]) => ({
  x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
  y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
})
const tone = (kind: MapFeatureKind) => kind === 'shade-sail' || kind === 'canopy' ? '#665791' :
  kind === 'pool' || kind === 'pond' || kind === 'irrigation' ? '#227189' :
  kind === 'grazing' || kind === 'animal-run' ? '#765c35' : kind === 'area' ? '#587a50' : '#665542'

interface Props {
  places: GrowingPlace[]
  plants: PlantStory[]
  plans: GardenPlan[]
  mapFeatures?: GardenMapFeature[]
  initialPlaceId?: string
  onSaveFeatures: (features: GardenMapFeature[]) => void
  onCreatePlace: (place: GrowingPlace) => void
  onUpdate: (place: GrowingPlace) => void
  onOpen: (id: string) => void
  onPlantingAdvice: (id: string) => void
}
export default function GrowingPlaceMap({ places, plants, plans, mapFeatures, initialPlaceId = '', onSaveFeatures, onCreatePlace, onUpdate, onOpen, onPlantingAdvice }: Props) {
  const features = safeMapFeatures(mapFeatures)
  const areas = features.filter(f => f.kind === 'area')
  const [editing, setEditing] = useState(false)
  const [showLabels, setShowLabels] = useState(false)
  const [layer, setLayer] = useState<'all' | 'growing' | 'planned' | 'conditions'> ('all')
  const [areaId, setAreaId] = useState(() => {
    const place = places.find(p => p.id === initialPlaceId)
    return place ? propertyAreaId(place, places) ?? '' : ''
  })
  const [selectedId, setSelectedId] = useState(initialPlaceId)
  const [selectedFeatureId, setSelectedFeatureId] = useState('')
  const [tool, setTool] = useState('place:garden-bed')
  const [draft, setDraft] = useState<Draft>()
  const [corner, setCorner] = useState<MapPoint | null | undefined>()
  const [undo, setUndo] = useState<Undo[]>([])
  const [preview, setPreview] = useState<{ id: string; point: MapPoint }>()
  const [moving, setMoving] = useState(false)
  const [location, setLocation] = useState('')
  const [date, setDate] = useState(localDay())
  const [notice, setNotice] = useState('')
  const board = useRef<HTMLDivElement>(null)
  const dragging = useRef<Move | null>(null)
  const selected = places.find(p => p.id === selectedId)
  const currentArea = areas.find(a => a.id === areaId)
  const selectedFeature = features.find(f => f.id === selectedFeatureId)
  const growingIds = new Set(plants.filter(p => ['growing','harvesting'].includes(p.status) && p.currentQuantity !== 0).map(p => p.currentGrowingPlaceId ?? p.currentGrowingSpaceId))
  const plannedIds = new Set(plans.filter(p => p.status === 'planned').flatMap(p => p.growingPlaceIds ?? []))
  const conditionKinds = ['area','shade-sail','canopy','tree','water-tap','tap','tank','trough','irrigation','downhill','pond']
  const shownFeatures = features.filter(f => (!currentArea || f.id === currentArea.id || f.areaId === currentArea.id) &&
    (editing || layer === 'all' || (layer === 'conditions' && conditionKinds.includes(f.kind)) || f.kind === 'area'))
  const shownPlaces = places.filter(p => (!currentArea || propertyAreaId(p, places) === currentArea.id) &&
    (editing || layer === 'all' || layer === 'conditions' || (layer === 'growing' ? growingIds.has(p.id) : plannedIds.has(p.id))))
  const parents = places.filter(p => mapSurfaceKinds.has(p.kind) && p.id !== selected?.id)
  const geometry = draft && draftGeometry(draft)

  function remember(place: GrowingPlace, update: Partial<GrowingPlace>) {
    setUndo(history => [...history, { type:'place', place }])
    onUpdate({ ...place, ...update })
    setNotice('Map change saved. This does not record a physical move.')
  }
  function saveFeatures(next: GardenMapFeature[]) {
    setUndo(history => [...history, { type:'features', features }])
    onSaveFeatures(next)
    setNotice('Map drawing saved.')
  }
  function pointerPoint(event: MouseEvent | PointerEvent): MapPoint {
    const bounds = board.current!.getBoundingClientRect()
    return { x: Math.max(0, Math.min(100, (event.clientX - bounds.left) * 100 / bounds.width)),
      y: Math.max(0, Math.min(100, (event.clientY - bounds.top) * 100 / bounds.height)) }
  }
  function startDrawing() {
    setCorner(undefined)
    setMoving(false)
    const [kind, value] = tool.split(':')
    setDraft({ ...(kind === 'place' ? { place: value as DrawablePlace } : { feature: value as MapFeatureKind }), name:'', points: [] })
    setNotice('')
  }
  function finishDrawing() {
    if (!draft || !geometry || !draft.name.trim() || !usefulDrawing(draft.points, geometry)) return
    if (draft.redrawFeatureId) {
      saveFeatures(features.map(f => f.id === draft.redrawFeatureId ? { ...f, points: draft.points } : f))
    } else if (draft.redrawId) {
      const place = places.find(p => p.id === draft.redrawId), outline = outlineForPlace(draft.points)
      if (place && outline) remember(place, outline)
    } else if (draft.place) {
      const now = new Date().toISOString()
      const place: GrowingPlace = {
        id: crypto.randomUUID(), kind: draft.place, name: draft.name.trim(), createdAt: now, updatedAt: now,
        mapAreaId: currentArea?.id, ...(geometry === 'point' ? { mapPosition: draft.points[0] } : outlineForPlace(draft.points)),
      }
      onCreatePlace(place)
      setSelectedId(place.id); setSelectedFeatureId('')
      setNotice('Growing Place created. Set its conditions before relying on planting advice.')
    } else if (draft.feature) {
      const feature: GardenMapFeature = {
        id: crypto.randomUUID(), name: draft.name.trim(), kind: draft.feature, points: draft.points,
        areaId: draft.feature === 'area' ? undefined : currentArea?.id,
      }
      saveFeatures([...features, feature])
      setSelectedFeatureId(feature.id);setSelectedId('')
    }
    setDraft(undefined)
  }
  function boardClick(event: MouseEvent<HTMLDivElement>) {
    if (!draft && corner === undefined) return
    const p = pointerPoint(event)
    if (draft) {
      setDraft({ ...draft, points: geometry === 'point' ? [p] : [...draft.points, p] })
      return
    }
    if (corner === null) { setCorner(p);return }
    if (selected && corner) {
      const area = areaFromCorners(corner, p, selected.mapFootprint?.shape ?? 'rectangle')
      remember(selected, { mapPosition: area.position, mapFootprint: area.footprint })
    }
    setCorner(undefined)
  }
  const controls = <>
    <div className="field-actions">
      <label>Map view <select value={currentArea?.id ?? ''} onChange={event => {
        setAreaId(event.target.value); setSelectedId(''); setSelectedFeatureId('');setDraft(undefined);setCorner(undefined)
      }}><option value="">Whole property</option>{areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
      <label>Show on map <select disabled={editing} value={layer} onChange={event => setLayer(event.target.value as typeof layer)}>
        <option value="all">All features</option><option value="growing">Growing now</option><option value="planned">Planned</option><option value="conditions">Sun, water and terrain</option>
      </select></label>
      <button type="button" className="field-button" aria-pressed={editing} onClick={() => {
        setEditing(!editing);setDraft(undefined);setCorner(undefined)
      }}>{editing ? 'Done arranging' : 'Arrange map'}</button>
      <button type="button" className="field-button field-label-toggle" aria-pressed={showLabels} onClick={() => setShowLabels(!showLabels)}>Show all labels</button>
      {editing && <button type="button" className="field-button" disabled={!undo.length || !!draft} onClick={() => {
        const change = undo.at(-1)
        if (!change) return
        if (change.type === 'place') {
          const old = change.place
          const current = places.find(p => p.id === old.id)
          if (current) onUpdate({ ...current, mapPosition: old.mapPosition, mapFootprint: old.mapFootprint, mapAreaId: old.mapAreaId, mapParentPlaceId: old.mapParentPlaceId, mapDimensionsCm: old.mapDimensionsCm })
        } else onSaveFeatures(change.features)
        setUndo(history => history.slice(0, -1));setNotice('Map change undone.')
      }}>Undo map change</button>}
    </div>
    {editing && !draft && <div className="gom-map-object-menu">
      <label>Add to the map<select value={tool} onChange={event => setTool(event.target.value)}>
        <optgroup label="Growing places">{Object.entries(drawablePlaces).map(([kind, item]) => <option key={kind} value={'place:' + kind}>{item[0]}</option>)}</optgroup>
        <optgroup label="Map features">{Object.entries(mapFeatureTypes).map(([kind, item]) => <option key={kind} value={'feature:' + kind}>{item[0]}</option>)}</optgroup>
      </select></label>
      <button type="button" className="field-button" onClick={startDrawing}>Start drawing</button>
    </div>}
    {draft && <div className="gom-map-object-menu">
      <label>Name<input value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></label>
      <p>{geometry === 'point' ? 'Tap where it sits.' : geometry === 'line' ? 'Tap along its route in order.' : 'Tap each corner to draw the outline.'}</p>
      <button type="button" className="field-button" disabled={!draft.points.length} onClick={() => setDraft({ ...draft, points:draft.points.slice(0,-1) })}>Undo point</button>
      <button type="button" className="field-button" disabled={!geometry || !usefulDrawing(draft.points, geometry) || !draft.name.trim()} onClick={finishDrawing}>Save drawing</button>
      <button type="button" className="field-button" onClick={() => setDraft(undefined)}>Cancel</button>
    </div>}
    {corner !== undefined && <p>{corner ? 'Tap the opposite corner.' : 'Tap one corner.'}</p>}
  </>
  const selection = selected ? <article className="field-crop gom-map-short-panel" key={selected.id}>
    <h4>{selected.name}</h4>
    {mapSurfaceKinds.has(selected.kind) && <p>{places.filter(p => p.mapParentPlaceId === selected.id).length} containers placed on this surface.</p>}
    {selected.mapParentPlaceId && <p>On {places.find(p => p.id === selected.mapParentPlaceId)?.name ?? 'an unavailable surface'}.</p>}
    <div className="field-actions">
      <button type="button" className="field-button" onClick={() => onOpen(selected.id)}>Open Growing Place</button>
      <button type="button" className="field-button" onClick={() => onPlantingAdvice(selected.id)}>{mapSurfaceKinds.has(selected.kind) ? 'What can I grow in pots here?' : 'What can I plant here?'}</button>
      <button type="button" className="field-button" onClick={() => { setMoving(!moving);setLocation('');setDate(localDay()) }}>Record a real move</button>
    </div>
    {editing && !draft && <details className="field-map-options">
      <summary>Area, container placement and measurements</summary>
      <label>Named area or level <select value={selected.mapAreaId ?? ''} onChange={event => remember(selected, { mapAreaId: event.target.value || undefined })}>
        <option value="">Not assigned</option>{areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select></label>
      {mapContainerKinds.has(selected.kind) && <label>Place this container on <select value={selected.mapParentPlaceId ?? ''} onChange={event => remember(selected, { mapParentPlaceId: event.target.value || undefined })}>
        <option value="">No surface linked</option>{parents.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select></label>}
      <p>Actual dimensions are optional and don’t change the sketch scale.</p>
      <div className="field-controls">{(['length','width','depth'] as const).map(field => <label key={field}>{field[0].toUpperCase() + field.slice(1)} (cm)
        <input type="number" min="0.1" step="any" defaultValue={selected.mapDimensionsCm?.[field] ?? ''} onBlur={event => {
          const value = Number(event.target.value)
          const next = value > 0 && Number.isFinite(value) ? value : undefined
          if (next !== selected.mapDimensionsCm?.[field]) remember(selected, { mapDimensionsCm: { ...selected.mapDimensionsCm, [field]: next } })
        }} />
      </label>)}</div>
    </details>}
    {editing && !draft && <>
      <MapFootprintControls value={selected.mapFootprint} drawing={corner !== undefined}
        onDraw={() => setCorner(corner === undefined ? null : undefined)} onChange={mapFootprint => remember(selected, { mapFootprint })} />
      <button type="button" className="field-button" onClick={() => { setCorner(undefined);setDraft({ redrawId:selected.id, name:selected.name, points:[] }) }}>Draw custom outline</button>
    </>}
    {moving && <form onSubmit={event => {
      event.preventDefault()
      if (!location.trim()) return
      onUpdate({ ...selected, physicalMoves: [...(selected.physicalMoves ?? []), { id:crypto.randomUUID(),date,location:location.trim() }] })
      setMoving(false);setNotice('Physical move saved. Plant Stories stay with this place.')
    }}>
      <label>New physical location<input value={location} required onChange={event => setLocation(event.target.value)} /></label>
      <label>Move date<input type="date" value={date} required onChange={event => setDate(event.target.value)} /></label>
      <button type="submit" className="field-button">Save move</button>
    </form>}
    <PlaceMoveHistory place={selected} />
  </article> : selectedFeature ? <article className="field-crop gom-map-short-panel" key={selectedFeature.id}>
    <h4>{selectedFeature.name}</h4><p>{mapFeatureTypes[selectedFeature.kind][0]}{selectedFeature.notes ? ' · ' + selectedFeature.notes : ''}</p>
    {selectedFeature.kind === 'area' && <button type="button" className="field-button" onClick={() => setAreaId(selectedFeature.id)}>Open this area</button>}
    {editing && !draft && <form className="gom-map-object-menu" onSubmit={event => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      const name = String(form.get('name') ?? '').trim()
      if (!name) return
      saveFeatures(features.map(f => f.id === selectedFeature.id ? { ...f, name, notes: String(form.get('notes') ?? '').trim() || undefined } : f))
    }}>
      <label>Name<input name="name" defaultValue={selectedFeature.name} required /></label>
      <label>What have you observed here?<input name="notes" defaultValue={selectedFeature.notes} placeholder="e.g. Afternoon shade in summer" /></label>
      <button type="submit" className="field-button">Save feature details</button>
      <button type="button" className="field-button" onClick={() => setDraft({ redrawFeatureId:selectedFeature.id, feature:selectedFeature.kind, name:selectedFeature.name, points:[] })}>Redraw feature</button>
      <button type="button" className="field-button" onClick={() => {
        if (places.some(p => p.mapAreaId === selectedFeature.id) || features.some(f => f.areaId === selectedFeature.id)) {
          setNotice('Move the places and features out of this area before removing it.');return
        }
        if (!window.confirm('Remove this map feature? No Growing Places or Plant Stories will be deleted.')) return
        saveFeatures(features.filter(f => f.id !== selectedFeature.id));setSelectedFeatureId('')
      }}>Remove map feature</button>
    </form>}
  </article> : undefined

  return <section className="field-guide" aria-label="Garden map">
    <div className="field-heading"><div><p className="section-label">Growing Places</p><h3>Your garden map</h3><p>Sketch the whole property, then open a named area to find what grows there.</p></div></div>
    <MapViewport editing={editing} tools={controls} selection={selection} focus={currentArea?.points}>
      <div className="field-map" ref={board} data-editing={editing} data-action={draft || corner !== undefined ? 'outline' : undefined}
        data-show-labels={showLabels} style={{ minHeight: Math.max(525, Math.ceil(places.length / 4) * 102) }} onClick={boardClick}>
        {!places.length && !features.length && <p>Add a Growing Place or start drawing to make your map.</p>}
        <svg className="gom-map-vectors" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs><marker id="gom-map-downhill" markerWidth="4" markerHeight="4" refX="3.5" refY="2" orient="auto"><path d="M0 0 L4 2 L0 4 Z" fill="#665542" /></marker></defs>
          {shownFeatures.map(f => mapFeatureTypes[f.kind][1] === 'area' ? <polygon key={f.id} points={pointList(f.points)} fill={tone(f.kind)} fillOpacity=".14" stroke={tone(f.kind)} strokeWidth={f.id === selectedFeatureId ? '.65' : '.38'} strokeDasharray={f.kind === 'area' ? '1.2 .8' : undefined} /> :
            mapFeatureTypes[f.kind][1] === 'line' ? <polyline key={f.id} points={pointList(f.points)} fill="none" stroke={tone(f.kind)} strokeWidth={f.id === selectedFeatureId ? '.82' : '.52'} markerEnd={f.kind === 'downhill' ? 'url(#gom-map-downhill)' : undefined} strokeDasharray={f.kind === 'path' ? '1.1 .7' : undefined} /> : null)}
          {shownPlaces.map(place => {
            const outline = place.mapFootprint?.outline
            if (!outline?.length || !place.mapFootprint) return null
            const centerAt = preview?.id === place.id ? preview.point : place.mapPosition ?? initialPosition(places.indexOf(place), places.length)
            const bounds = place.mapFootprint
            const points = outline.map(p => ({ x: centerAt.x + (p.x / 100 - .5) * bounds.width, y: centerAt.y + (p.y / 100 - .5) * bounds.height }))
            return <polygon key={place.id} points={pointList(points)} fill="#749253" fillOpacity=".28" stroke="#4b643d" strokeWidth=".6" />
          })}
          {draft?.points.length ? <>
            <polyline points={pointList(draft.points)} fill="none" stroke="#305d3d" strokeWidth=".65" strokeDasharray="1 .7" />
            {draft.points.map((p,i) => <circle key={i} cx={p.x} cy={p.y} r=".8" fill="#254a32" />)}
          </> : null}
          {corner && <circle cx={corner.x} cy={corner.y} r=".7" fill="#254a32" />}
        </svg>
        {shownFeatures.map(f => {
          const p = center(f.points)
          return <button key={f.id} type="button" className="gom-map-feature-pin" style={{ left:p.x+'%',top:p.y+'%' }}
            aria-label={f.name + ', ' + mapFeatureTypes[f.kind][0]} aria-pressed={selectedFeatureId === f.id} onClick={() => {
              if (draft || corner !== undefined) return
              setSelectedFeatureId(f.id);setSelectedId('');setMoving(false)
            }}><span aria-hidden="true">{mapFeatureTypes[f.kind][2]}</span><small>{f.name}</small></button>
        })}
        {shownPlaces.map(place => {
          const p = preview?.id === place.id ? preview.point : place.mapPosition ?? initialPosition(places.indexOf(place), places.length)
          return <button type="button" className="field-marker" key={place.id} aria-label={place.name}
            aria-pressed={selectedId === place.id} data-footprint={place.mapFootprint?.shape} data-custom-outline={Boolean(place.mapFootprint?.outline)}
            style={{ left:p.x+'%',top:p.y+'%',...(place.mapFootprint && footprintStyle(place.mapFootprint)) }}
            onClick={() => { if (!draft && corner === undefined) {setSelectedId(place.id);setSelectedFeatureId('');setMoving(false)} }}
            onPointerDown={event => {
              if (!editing || draft || corner !== undefined || event.button !== 0) return
              dragging.current = { id:place.id,x:event.clientX,y:event.clientY }
              event.currentTarget.setPointerCapture(event.pointerId)
            }}
            onPointerMove={event => {
              const drag = dragging.current
              if (drag?.id === place.id && Math.hypot(event.clientX-drag.x,event.clientY-drag.y)>5) setPreview({ id:place.id, point:pointerPoint(event) })
            }}
            onPointerUp={event => {
              const drag = dragging.current
              if (drag?.id === place.id && Math.hypot(event.clientX-drag.x,event.clientY-drag.y)>5) remember(place, { mapPosition:pointerPoint(event) })
              dragging.current=null;setPreview(undefined)
            }}
            onPointerCancel={() => {dragging.current=null;setPreview(undefined)}}
            onKeyDown={event => {
              if (!editing || draft || corner !== undefined) return
              const direction: Record<string, MapPoint> = { ArrowLeft:{x:-2,y:0},ArrowRight:{x:2,y:0},ArrowUp:{x:0,y:-2},ArrowDown:{x:0,y:2} }
              const step = direction[event.key]
              if (!step) return
              event.preventDefault()
              remember(place,{mapPosition:{x:Math.max(0,Math.min(100,p.x+step.x)),y:Math.max(0,Math.min(100,p.y+step.y))}})
            }}>
            <PlaceMark kind={place.kind} /><span>{place.name}{layer === 'conditions' && place.sunlight ? ' · ' + place.sunlight.replaceAll('-', ' ') : ''}</span>
          </button>
        })}
      </div>
    </MapViewport>
    <p role="status">{notice}</p>
  </section>
}

export function PlaceMoveHistory({ place }: { place: GrowingPlace }) {
  if (!place.physicalMoves?.length) return null
  return <div><h4>Physical location history</h4><ol>{[...place.physicalMoves].sort((a, b) => b.date.localeCompare(a.date)).map(move => <li key={move.id}><time dateTime={move.date}>{move.date}</time> · {move.location}</li>)}</ol></div>
}
