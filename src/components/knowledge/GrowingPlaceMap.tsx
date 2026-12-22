import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { GrowingPlace, GardenPlan, PlantStory } from '../../types'
import {
  customMapChoices, customMapLabels, drivewayWidth, drawablePlaces, mapContainerKinds, mapFeatureTypes, mapPresetGroups, mapSurfaceKinds, outlineForPlace,
  propertyAreaId, safeMapFeatures, usefulDrawing,
  type DrawablePlace, type GardenMapFeature, type MapFeatureKind, type MapGeometry, type MapPoint,
} from '../../data/gardenMap'
import MapViewport from './MapViewport'
import MapPrintButton from './MapPrintButton'
import { boundaryForMap, mapBoundaryPatch } from '../../data/sharedMapBoundary'
import { localDay } from './fieldGuideUtils'
import MapFootprintControls from './MapFootprintControls'
import { areaFromCorners, footprintStyle } from '../../data/mapFootprint'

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
type DrawingSnapshot = { points: MapPoint[]; primitive?: 'rectangle' | 'round' }
type Draft = DrawingSnapshot & { drawingHistory?: DrawingSnapshot[]; previousMethod?: Draft['method']; place?: DrawablePlace; feature?: MapFeatureKind; redrawId?: string; redrawFeatureId?: string; redrawCanopyId?: string; existingPlaceId?: string; name: string; method?: 'trace' | 'points' | 'adjust' | 'rectangle' | 'oval' | 'straight'; color?: string }
type Undo = { type: 'place'; place: GrowingPlace } | { type: 'features'; features: GardenMapFeature[] }
type Move = { id: string; x: number; y: number }
const draftGeometry = (draft: Draft): MapGeometry => draft.existingPlaceId ? 'point' : draft.redrawId || draft.redrawCanopyId ? 'area' : draft.place ? drawablePlaces[draft.place][1] : mapFeatureTypes[draft.feature ?? 'landmark'][1]
const pointList = (points: readonly MapPoint[]) => points.map(p => p.x + ',' + p.y).join(' ')
const center = (points: readonly MapPoint[]) => ({
  x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
  y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
})
const ink = (value: string | undefined, fallback: string) => /^#[0-9a-f]{6}$/i.test(value ?? '') ? value! : fallback
const tone = (kind: MapFeatureKind) => kind === 'shade-sail' || kind === 'canopy' ? '#665791' :
  kind === 'pool' || kind === 'pond' || kind === 'spa' || kind === 'irrigation' ? '#227189' :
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
  onEditPlace: (place: GrowingPlace) => void
  onPlantingAdvice: (id: string) => void
}
export default function GrowingPlaceMap({ places, plants, plans, mapFeatures, initialPlaceId = '', onSaveFeatures, onCreatePlace, onUpdate, onOpen, onEditPlace, onPlantingAdvice }: Props) {
  const features = safeMapFeatures(mapFeatures)
  const areas = features.filter(f => f.kind === 'area')
  const [editing, setEditing] = useState(false)
  const [showLabels, setShowLabels] = useState(true)
  const [layer, setLayer] = useState<'all' | 'growing' | 'planned' | 'conditions'> ('all')
  const [areaId, setAreaId] = useState(() => {
    const place = places.find(p => p.id === initialPlaceId)
    return place ? propertyAreaId(place, places) ?? '' : ''
  })
  const [selectedId, setSelectedId] = useState(initialPlaceId)
  const [selectedFeatureId, setSelectedFeatureId] = useState('')
  const [labelMove, setLabelMove] = useState<string>()
  const [snapLines, setSnapLines] = useState(true)
  const [featureMove, setFeatureMove] = useState<{ id: string; place?: boolean }>()
  const [moveTarget, setMoveTarget] = useState<MapPoint>()
  const [showNested, setShowNested] = useState(() => Boolean(places.find(p => p.id === initialPlaceId)?.mapParentPlaceId))
  const [surfaceId, setSurfaceId] = useState<string>()
  const [tall, setTall] = useState(false)
  const gesture = useRef<({ pointer: number } & ({ kind: 'trace'; points: MapPoint[] } | { kind: 'tap'; x: number; y: number; moved: boolean })) | null>(null)
  const labelDrag = useRef<{ pointer: number; id: string; x: number; y: number }>(null)
  const [labelPreview, setLabelPreview] = useState<{ id: string; point: MapPoint }>()
  const vertex = useRef<{ pointer: number; index: number }>(null)
  const [tracePreview, setTracePreview] = useState<MapPoint[]>()
  const [draft, setDraft] = useState<Draft>()
  const [corner, setCorner] = useState<MapPoint | null | undefined>()
  const [undo, setUndo] = useState<Undo[]>([])
  const [preview, setPreview] = useState<{ id: string; point: MapPoint }>()
  const [moving, setMoving] = useState(false)
  const [location, setLocation] = useState('')
  const [date, setDate] = useState(localDay())
  const [notice, setNotice] = useState('')
  const [justCreatedPlaceId, setJustCreatedPlaceId] = useState<string>()
  const board = useRef<HTMLDivElement>(null)
  const dragging = useRef<Move | null>(null)
  const selected = places.find(p => p.id === selectedId)
  const currentArea = areas.find(a => a.id === areaId)
  const surface = places.find(p => p.id === surfaceId && !p.mapHidden && mapSurfaceKinds.has(p.kind))
  const selectedFeature = features.find(f => f.id === selectedFeatureId)
  const customChoices = customMapChoices(features)
  const growingIds = new Set(plants.filter(p => ['growing','harvesting'].includes(p.status) && p.currentQuantity !== 0).map(p => p.currentGrowingPlaceId ?? p.currentGrowingSpaceId))
  const plannedIds = new Set(plans.filter(p => p.status === 'planned').flatMap(p => p.growingPlaceIds ?? []))
  const conditionKinds = ['area','shade-sail','canopy','tree','water-tap','tap','tank','trough','irrigation','downhill','pond']
  const shownFeatures = features.filter(f =>
    (surface ? f.surfaceId === surface.id : !f.surfaceId && (!currentArea || f.id === currentArea.id || f.areaId === currentArea.id)) &&
    (editing || layer === 'all' || (layer === 'conditions' && conditionKinds.includes(f.kind)) ||
      f.kind === 'area' || f.kind === 'text' || f.kind === 'sketch'))
  const shownPlaces = places.filter(p => !p.mapHidden &&
    (surface ? p.id === surface.id || p.mapParentPlaceId === surface.id
      : showNested || editing || currentArea || !p.mapParentPlaceId || !places.some(parent => parent.id === p.mapParentPlaceId && !parent.mapHidden)) &&
    (!currentArea || propertyAreaId(p, places) === currentArea.id) &&
    (editing || layer === 'all' || layer === 'conditions' || (layer === 'growing' ? growingIds.has(p.id) : plannedIds.has(p.id))))
  const parents = places.filter(p => mapSurfaceKinds.has(p.kind) && p.id !== selected?.id)
  const geometry = draft && draftGeometry(draft)
  const canvasActive = Boolean(draft || corner !== undefined || labelMove || featureMove)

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
  function pointerPoint(event: PointerEvent): MapPoint {
    const bounds = board.current!.getBoundingClientRect()
    return { x: Math.max(0, Math.min(100, (event.clientX - bounds.left) * 100 / bounds.width)),
      y: Math.max(0, Math.min(100, (event.clientY - bounds.top) * 100 / bounds.height)) }
  }
  function drawPlaceOutline(place: GrowingPlace) {
    setCorner(undefined)
    setLabelMove(undefined)
    setNotice('')
    setDraft({ redrawId:place.id, name:place.name, points:[], method:'trace' })
  }
  function startDrawing(tool: string) {
    setCorner(undefined)
    setMoving(false)
    setLabelMove(undefined)
    const [kind, value] = tool.split(':')
    const custom = kind === 'custom' ? customChoices.find(f => f.id === value) : undefined
    const feature = custom?.kind ?? (kind === 'feature' ? value as MapFeatureKind : undefined)
    const place = kind === 'place' ? value as DrawablePlace : undefined
    setDraft({ feature, place, name: custom?.name ?? (place ? drawablePlaces[place][0] : feature && feature !== 'text' && !feature.startsWith('custom-') ? mapFeatureTypes[feature][0] : ''), color: custom?.color,
      points: [], method: feature === 'driveway' ? 'points' : 'trace' })
    setNotice('')
  }
  function startQuickAnnotation(kind: 'text' | 'sketch') {
    setEditing(true)
    setSelectedId('')
    setSelectedFeatureId('')
    startDrawing('feature:' + kind)
  }
  function withDrawing(drawing: Draft, snapshot: DrawingSnapshot): Draft {
    return { ...drawing, ...snapshot, drawingHistory: [...(drawing.drawingHistory ?? []), { points: drawing.points, primitive: drawing.primitive }] }
  }
  function draftOutline(drawing: Draft) {
    const outline = outlineForPlace(drawing.points)
    if (!outline || !drawing.primitive) return outline
    return { ...outline, mapFootprint: { ...outline.mapFootprint, shape: drawing.primitive, outline: undefined } }
  }
  function finishDrawing() {
    if (!draft || !geometry || !draft.name.trim() || !usefulDrawing(draft.points, geometry)) return
    if (draft.existingPlaceId) {
      const place = places.find(p => p.id === draft.existingPlaceId)
      if (place) {
        remember(place, { mapPosition: draft.points[0], mapHidden: undefined, ...(surface && mapContainerKinds.has(place.kind) ? { mapParentPlaceId: surface.id } : currentArea ? { mapAreaId: currentArea.id } : {}) })
        setSelectedId(place.id); setSelectedFeatureId('')
      }
    } else if (draft.redrawCanopyId) {
      saveFeatures(features.map(f => f.id === draft.redrawCanopyId ? { ...f, canopyPoints: draft.points } : f))
    } else if (draft.redrawFeatureId) {
      saveFeatures(features.map(f => f.id === draft.redrawFeatureId ? { ...f, points: draft.points } : f))
    } else if (draft.redrawId) {
      const place = places.find(p => p.id === draft.redrawId), outline = draftOutline(draft)
      if (place && outline) remember(place, { ...outline, ...mapBoundaryPatch(outline.mapFootprint) })
    } else if (draft.place) {
      const now = new Date().toISOString()
      const outline = geometry === 'area' ? draftOutline(draft) : undefined
      const place: GrowingPlace = {
        id: crypto.randomUUID(), kind: draft.place, name: draft.name.trim(), createdAt: now, updatedAt: now,
        mapAreaId: currentArea?.id, mapParentPlaceId: surface && mapContainerKinds.has(draft.place) ? surface.id : undefined, mapColor: draft.color, ...(geometry === 'point' ? { mapPosition: draft.points[0] } : outline ? { ...outline, ...mapBoundaryPatch(outline.mapFootprint) } : {}),
      }
      onCreatePlace(place)
      setSelectedId(place.id); setSelectedFeatureId('')
      setJustCreatedPlaceId(place.id)
      setNotice('')
    } else if (draft.feature) {
      const feature: GardenMapFeature = {
        id: crypto.randomUUID(), name: draft.name.trim(), kind: draft.feature, points: draft.points,
        color: draft.color,
        areaId: draft.feature === 'area' || surface ? undefined : currentArea?.id,
        surfaceId: surface?.id,
      }
      saveFeatures([...features, feature])
      setSelectedFeatureId(feature.id);setSelectedId('')
    }
    setDraft(undefined)
  }
  function snapPoint(point: MapPoint, anchor?: MapPoint): MapPoint {
    const rect = board.current?.getBoundingClientRect()
    if (!rect || !snapLines) return point
    const dx = anchor ? (point.x - anchor.x) * rect.width / 100 : 0
    const dy = anchor ? (point.y - anchor.y) * rect.height / 100 : 0
    const horizontal = !!anchor && Math.abs(dx) > 5 && Math.abs(dy) <= Math.abs(dx) * .18
    const vertical = !!anchor && Math.abs(dy) > 5 && Math.abs(dx) <= Math.abs(dy) * .18
    const edge = (value: number, extent: number) => value * extent / 100 <= 12 ? 0 : (100 - value) * extent / 100 <= 12 ? 100 : value
    return { x: vertical ? anchor!.x : edge(point.x, rect.width), y: horizontal ? anchor!.y : edge(point.y, rect.height) }
  }
  function applyMapMove() {
    if (!moveTarget || !featureMove) return
    const p = moveTarget
    const place = featureMove.place && places.find(p => p.id === featureMove.id)
    if (place) {
      const footprint = boundaryForMap(place)
      const w = (footprint?.width ?? 0) / 2, h = (footprint?.height ?? 0) / 2
      remember(place, { mapPosition: { x: Math.max(w, Math.min(100 - w, p.x)), y: Math.max(h, Math.min(100 - h, p.y)) } })
      setFeatureMove(undefined)
      return
    }
    const feature = features.find(f => f.id === featureMove.id)
    if (feature) {
      const anchor = center(feature.points)
      const bounds = [...feature.points, ...(feature.canopyPoints ?? [])]
      const delta = (axis: 'x' | 'y') => Math.max(-Math.min(...bounds.map(point => point[axis])),
        Math.min(100 - Math.max(...bounds.map(point => point[axis])), p[axis] - anchor[axis]))
      const dx = delta('x'), dy = delta('y')
      const shift = (point: MapPoint) => ({ x: Math.max(0, Math.min(100, point.x + dx)), y: Math.max(0, Math.min(100, point.y + dy)) })
      saveFeatures(features.map(f => f.id === feature.id ? { ...f, points: f.points.map(shift),
        labelPosition: f.labelPosition && shift(f.labelPosition), canopyPoints: f.canopyPoints?.map(shift) } : f))
    }
    setFeatureMove(undefined)
    return
  }
  function placeMapPoint(p: MapPoint) {
    if (featureMove) {
      setMoveTarget(p)
      return
    }
    if (labelMove) {
      saveFeatures(features.map(f => f.id === labelMove ? { ...f, labelPosition: p } : f))
      setLabelMove(undefined)
      return
    }
    if (draft) {
      if (geometry !== 'point' && draft.method !== 'points') return
      setDraft({ ...draft, points: geometry === 'point' ? [p] : [...draft.points, snapPoint(p, geometry === 'line' ? draft.points.at(-1) : undefined)] })
      return
    }
    if (corner === null) { setCorner(p);return }
    if (selected && corner) {
      const area = areaFromCorners(corner, p, boundaryForMap(selected)?.shape ?? 'rectangle')
      const { width, height, shape } = area.footprint
      const first = { x: area.position.x - width / 2, y: area.position.y - height / 2 }
      const last = { x: area.position.x + width / 2, y: area.position.y + height / 2 }
      const method = shape === 'round' ? 'oval' : 'rectangle'
      const drawing: Draft = { redrawId: selected.id, name: selected.name, method, points: [] }
      setDraft(withDrawing(drawing, { points: tracedShape([first, last], method), primitive: shape }))
    }
    setCorner(undefined)
  }
  function tracedShape(points: MapPoint[], method: Draft['method']): MapPoint[] {
    const first = points[0], last = points.at(-1)
    if (!first || !last) return []
    if (method === 'straight') {
      const snappedFirst = snapPoint(first)
      return [snappedFirst, snapPoint(last, snappedFirst)]
    }
    if (method === 'rectangle') return [first, { x:last.x, y:first.y }, last, { x:first.x, y:last.y }]
    if (method === 'oval') {
      const x = (first.x + last.x) / 2, y = (first.y + last.y) / 2
      const rx = Math.abs(first.x - last.x) / 2, ry = Math.abs(first.y - last.y) / 2
      return Array.from({ length:40 }, (_, i) => ({ x:x + rx * Math.cos(i / 40 * 2 * Math.PI), y:y + ry * Math.sin(i / 40 * 2 * Math.PI) }))
    }
    return points
  }
  function resizeFeature(feature: GardenMapFeature, axis: 'x' | 'y', raw: number) {
    const values = feature.points.map(p => p[axis])
    const lower = Math.min(...values), upper = Math.max(...values), middle = (lower + upper) / 2
    if (!Number.isFinite(raw) || upper - lower < 1) return
    const size = Math.max(1, Math.min(100, raw))
    const offset = Math.max(size / 2, Math.min(100 - size / 2, middle))
    const points = feature.points.map(p => ({ ...p, [axis]: offset + (p[axis] - middle) * size / (upper - lower) }))
    if (usefulDrawing(points,mapFeatureTypes[feature.kind][1])) saveFeatures(features.map(f => f.id === feature.id ? { ...f, points } : f))
  }
  function beginCanvasGesture(event: PointerEvent<HTMLDivElement>) {
    if (!canvasActive || !event.isPrimary || event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    if (gesture.current || draft?.method === 'adjust') return
    event.currentTarget.setPointerCapture(event.pointerId)
    if (draft && geometry !== 'point' && draft.method !== 'points') {
      const points = [pointerPoint(event)]
      gesture.current = { kind: 'trace', pointer: event.pointerId, points }
      setTracePreview(points)
    } else {
      gesture.current = { kind: 'tap', pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
    }
  }
  function moveCanvasGesture(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current
    if (active?.pointer !== event.pointerId) return
    event.stopPropagation()
    if (active.kind === 'tap') {
      if (Math.hypot(event.clientX - active.x, event.clientY - active.y) > 8) active.moved = true
      return
    }
    const point = pointerPoint(event)
    const last = active.points[active.points.length - 1]
    if (Math.hypot(point.x - last.x, point.y - last.y) < 0.65) return
    if (active.points.length >= 240) active.points = active.points.filter((_, index) => index % 2 === 0)
    active.points.push(point)
    setTracePreview(tracedShape([...active.points], draft?.method))
  }
  function finishCanvasGesture(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    const active = gesture.current
    if (active?.pointer !== event.pointerId) return
    event.stopPropagation()
    gesture.current = null
    setTracePreview(undefined)
    if (cancelled || !canvasActive) return
    if (active.kind === 'tap') {
      if (!active.moved && Math.hypot(event.clientX - active.x, event.clientY - active.y) <= 8) placeMapPoint(pointerPoint(event))
      return
    }
    if (!draft || !geometry) return
    const points = tracedShape([...active.points, pointerPoint(event)], draft.method)
    if (usefulDrawing(points, geometry)) {
      const primitive = draft.method === 'rectangle' ? 'rectangle' : draft.method === 'oval' ? 'round' : undefined
      setDraft(old => old ? withDrawing(old, { points, primitive }) : old)
    }
  }
  function editVertex(event: PointerEvent<HTMLButtonElement>) {
    const active = vertex.current
    if (active?.pointer !== event.pointerId) return
    const point = pointerPoint(event)
    setDraft(old => old ? { ...old, primitive: undefined, points: old.points.map((p, index) => index === active.index ? point : p) } : old)
  }
  const workspace = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!window.matchMedia('(max-width: 680px)').matches) return
    const task = requestAnimationFrame(() => workspace.current?.scrollIntoView({ block: 'start' }))
    return () => cancelAnimationFrame(task)
  }, [])
  const emptyMap = !places.length && !features.length
  const selectedBounds = useMemo(() => {
    if (selectedFeature) return selectedFeature.points
    if (!selected) return undefined
    const center = selected.mapPosition ?? initialPosition(places.indexOf(selected), places.length)
    const footprint = boundaryForMap(selected)
    const dx = (footprint?.width ?? 9) / 2, dy = (footprint?.height ?? 9) / 2
    return [{ x: center.x - dx, y: center.y - dy }, { x: center.x + dx, y: center.y + dy }]
  }, [selected, selectedFeature, places])
  const firstPlace = emptyMap && !editing ? <button type="button" className="field-button gom-map-first-place"
    onClick={() => { setEditing(true); startDrawing('place:garden-bed') }}>Draw your first growing place</button> : undefined
  const contextual = !editing && selected ? <div className="gom-map-context">
    <strong>{selected.name}</strong>
    <button type="button" className="field-button" onClick={() => onOpen(selected.id)}>Open Growing Place</button>
    <button type="button" className="field-button" onClick={() => onPlantingAdvice(selected.id)}>{mapSurfaceKinds.has(selected.kind) ? 'What can I grow in pots here?' : 'What can I plant here?'}</button>
  </div> : undefined
  const drawingPoints = tracePreview ?? draft?.points ?? []
  const controls = <>
    <div className="field-actions">
      <label>Map view <select value={currentArea?.id ?? ''} onChange={event => {
        setAreaId(event.target.value);setSurfaceId(undefined); setSelectedId(''); setSelectedFeatureId('');setDraft(undefined);setCorner(undefined);setLabelMove(undefined);setFeatureMove(undefined)
      }}><option value="">Whole property</option>{areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
      <label>Show on map <select title={editing ? "Finish arranging to change the map filter" : undefined} disabled={editing} value={layer} onChange={event => setLayer(event.target.value as typeof layer)}>
        <option value="all">All features</option><option value="growing">Growing now</option><option value="planned">Planned</option><option value="conditions">Sun, water and terrain</option>
      </select></label>
      {editing && <small>Finish arranging to change the map filter.</small>}
      <button type="button" className="field-button" aria-pressed={editing} onClick={() => {
        setEditing(!editing);setDraft(undefined);setCorner(undefined);setLabelMove(undefined);setFeatureMove(undefined)
      }}>{editing ? 'Done arranging' : 'Arrange map'}</button>
      <button type="button" className="field-button field-label-toggle" onClick={() => setShowLabels(visible => !visible)}>{showLabels ? 'Hide map names' : 'Show map names'}</button>
      {surface && <button type="button" className="field-button" onClick={() => {
        setSurfaceId(undefined); setSelectedFeatureId(''); setDraft(undefined); setCorner(undefined); setLabelMove(undefined); setFeatureMove(undefined)
      }}>Back from {surface.name}</button>}
      {!surface && !currentArea && !editing && <button type="button" className="field-button" aria-pressed={showNested} onClick={() => setShowNested(!showNested)}>{showNested ? 'Hide pots on surfaces' : 'Show pots on surfaces'}</button>}
      <MapPrintButton getMap={() => board.current} title={surface?.name ?? currentArea?.name ?? 'Whole garden map'} focus={currentArea?.points} disabled={!!draft || corner !== undefined || !!labelMove || !!featureMove} />
      <button type="button" className="field-button" aria-pressed={tall} onClick={() => setTall(!tall)}>{tall ? 'Standard map height' : 'Taller map'}</button>

    </div>
    {!draft && corner === undefined && !labelMove && !featureMove && <div className="field-actions" aria-label="Map annotation tools">
      <button type="button" className="field-button" onClick={() => startQuickAnnotation('text')}>Add text</button>
      <button type="button" className="field-button" onClick={() => startQuickAnnotation('sketch')}>Sketch</button>
      <small>Add labels or draw freehand without changing a boundary.</small>
    </div>}
    {editing && !draft && corner === undefined && !labelMove && !featureMove && <div className="gom-map-object-menu">
      {selected && <button type="button" className="field-button" onClick={() => drawPlaceOutline(selected)}>Draw outline for {selected.name}</button>}
      {!!places.length && <label>Place an existing Growing Place<select value="" onChange={event => {
        const place = places.find(p => p.id === event.target.value)
        if (place) setDraft({ existingPlaceId: place.id, name: place.name, points: [] })
      }}><option value="">Choose a saved place</option>{[...places].sort((a, b) => a.name.localeCompare(b.name, 'en-AU')).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
    </div>}
    {draft && <div className="gom-map-object-menu">
      {draft.existingPlaceId ? <strong>Place {draft.name}</strong> : <label>{draft.feature === 'text' ? 'Map text' : 'Name'}<input value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></label>}
      {!draft.redrawId && !draft.redrawFeatureId && !draft.redrawCanopyId && !draft.existingPlaceId && <label>Colour<input type="color" value={ink(draft.color, draft.feature ? tone(draft.feature) : '#4b643d')} onChange={event => setDraft({ ...draft, color: event.target.value })} /></label>}
      {geometry !== 'point' && draft.method !== 'adjust' && <label>Drawing tool<select value={draft.method ?? 'trace'} onChange={event => {
        const method = event.target.value as Draft['method']
        setDraft(method === 'points' && draft.points.length ? { ...withDrawing(draft, { points: [] }), primitive: undefined, method } : { ...draft, method })
      }}>
        <option value="trace">Draw</option><option value="points">Tap points</option>
        {geometry === 'area' && <><option value="rectangle">Rectangle</option><option value="oval">Oval or circle</option></>}
        {geometry === 'line' && <option value="straight">Straight line</option>}
      </select></label>}
      {(draft.method === 'straight' || draft.method === 'points') && <label className="gom-map-snap">
        <input type="checkbox" checked={snapLines} onChange={event => setSnapLines(event.target.checked)} />
        {geometry === 'line' ? 'Snap to edges and straight angles' : 'Snap to map edges'}
      </label>}
      <p>{draft.method === 'adjust' ? 'Drag an outline point, then save. Use arrow keys when a point has focus.' : geometry === 'point' ? 'Tap where it sits.' : draft.method === 'points' ? geometry === 'line' ? 'Tap along the route. Leave the ends open, then tap Finish line below the map.' : 'Tap around the edge. Save drawing closes the outline for you.' : draft.method === 'rectangle' || draft.method === 'oval' || draft.method === 'straight' ? 'Press and drag from one end to the other, then release.' : 'Press and drag to draw the shape, then release. Draw again to replace this draft.'}</p>
      {geometry !== 'point' && draft.method !== 'points' && draft.method !== 'adjust' && draft.points.length > 1 && <button type="button" className="field-button"
        onClick={() => setDraft({ ...draft, previousMethod: draft.method ?? 'trace', method: 'adjust' })}>Adjust drawing points</button>}
      {draft.method === 'adjust' && draft.previousMethod && <button type="button" className="field-button"
        onClick={() => setDraft({ ...draft, method: draft.previousMethod, previousMethod: undefined })}>Done adjusting points</button>}

    </div>}
    {corner !== undefined && <div className="gom-map-object-menu"><p>{corner ? 'Tap the opposite corner.' : 'Tap one corner.'}</p><button type="button" className="field-button" onClick={() => setCorner(undefined)}>Cancel outline</button></div>}
    {labelMove && <div className="gom-map-object-menu"><p>Tap where the label should go. The outline stays put.</p><button type="button" className="field-button" onClick={() => setLabelMove(undefined)}>Cancel moving label</button></div>}
  </>
  const undoButton = <>{editing && <button type="button" className="field-button" aria-label="Undo map change" disabled={!undo.length || !!draft || corner !== undefined || !!labelMove || !!featureMove} onClick={() => {
        const change = undo.at(-1)
        if (!change) return
        if (change.type === 'place') {
          const old = change.place
          const current = places.find(p => p.id === old.id)
          if (current) onUpdate({ ...current, name: old.name, mapPosition: old.mapPosition, mapFootprint: old.mapFootprint, mapAreaId: old.mapAreaId, mapParentPlaceId: old.mapParentPlaceId, mapDimensionsCm: old.mapDimensionsCm, mapColor: old.mapColor, mapHidden: old.mapHidden, layoutBoundary: old.layoutBoundary })
        } else onSaveFeatures(change.features)
        setUndo(history => history.slice(0, -1));setNotice('Map change undone.')
      }}>Undo</button>}</>
  const selectedBoundary = selected && boundaryForMap(selected)
  const sizeFeature = selectedFeature && mapFeatureTypes[selectedFeature.kind][1] === 'area' ? selectedFeature : undefined
  const addPicker = editing && !canvasActive && <div className="gom-map-item-picker">
      <label>Add to the map<select value="" onChange={event => { if (event.target.value) startDrawing(event.target.value) }}>
        <option value="">Choose what to add</option>
        <optgroup label="Make your own">
          {Object.entries(customMapLabels).map(([kind, label]) =>
            <option key={kind} value={'feature:' + kind}>{label}</option>)}
        </optgroup>
        <optgroup label="Growing places">{Object.entries(drawablePlaces).sort(([, a], [, b]) => a[0].localeCompare(b[0], 'en-AU')).map(([kind, item]) => <option key={kind} value={'place:' + kind}>{item[0]}</option>)}</optgroup>
        {customChoices.length > 0 && <optgroup label="Your custom features">{customChoices.map(item =>
          <option key={item.id} value={'custom:' + item.id}>{item.name}</option>)}</optgroup>}
        {mapPresetGroups(!surface).map(group => <optgroup key={group.label} label={group.label}>
          {group.kinds.map(kind => <option key={kind} value={'feature:' + kind}>{mapFeatureTypes[kind][0]}</option>)}
        </optgroup>)}
      </select></label>
  </div>
  const picker = editing && (shownPlaces.length > 0 || shownFeatures.length > 0) && <label className="gom-map-item-picker">
    Edit a map item<select value={selected ? 'p:' + selected.id : selectedFeature ? 'f:' + selectedFeature.id : ''} onChange={event => {
      const value = event.target.value
      setSelectedId(value.startsWith('p:') ? value.slice(2) : '')
      setSelectedFeatureId(value.startsWith('f:') ? value.slice(2) : '')
      setMoving(false)
    }}>
      <option value="">Choose an item</option>
      {shownPlaces.map(item => <option key={'p:' + item.id} value={'p:' + item.id}>{item.name}</option>)}
      {shownFeatures.map(item => <option key={'f:' + item.id} value={'f:' + item.id}>{item.name}</option>)}
    </select>
  </label>
  const quickTools = draft ? <div className="field-actions">
      <button type="button" className="field-button" disabled={!geometry || !usefulDrawing(draft.points, geometry) || !draft.name.trim()} onClick={finishDrawing}>{draft.feature === 'text' ? 'Save text' : draft.feature === 'sketch' ? 'Save sketch' : geometry === 'line' ? 'Finish line' : 'Save drawing'}</button>
      {draft.method === 'points' && <button type="button" className="field-button" disabled={!draft.points.length} onClick={() => setDraft({ ...draft, points:draft.points.slice(0,-1) })}>Undo point</button>}
      {geometry !== 'point' && draft.method !== 'points' && draft.method !== 'adjust' && <button type="button" className="field-button" disabled={!draft.drawingHistory?.length} onClick={() => {
        const previous = draft.drawingHistory?.at(-1)
        if (previous) setDraft({ ...draft, ...previous, drawingHistory: draft.drawingHistory?.slice(0,-1) })
      }}>Undo drawing</button>}
    <button type="button" className="field-button" onClick={() => setDraft(undefined)}>Cancel</button>
  </div> : featureMove ? <div className="field-actions">
    <p>Tap a new centre, then confirm.</p>
    <button type="button" className="field-button" disabled={!moveTarget} onClick={applyMapMove}>Place here</button>
    <button type="button" className="field-button" onClick={() => setFeatureMove(undefined)}>Cancel move</button>
  </div> : editing && !labelMove && corner === undefined && (selected || selectedFeature) ? <div>
    {selected && <button type="button" className="field-button"
      onClick={() => { setMoveTarget(undefined); setFeatureMove({ id: selected.id, place: true }) }}>Move {selected.name} on map</button>}
    {selectedFeature && selectedFeature.kind !== 'area' && <button type="button" className="field-button"
      onClick={() => { setMoveTarget(undefined); setFeatureMove({ id: selectedFeature.id }) }}>Move {selectedFeature.name} on map</button>}
    {selectedFeature?.kind === 'driveway' && <div className="gom-map-size-row">
      <span>Driveway width</span>
      {[-1, 1].map(delta => <button key={delta} type="button" className="field-button" aria-label={delta < 0 ? 'Narrower driveway' : 'Wider driveway'}
        disabled={delta < 0 ? drivewayWidth(selectedFeature) <= 1 : drivewayWidth(selectedFeature) >= 14}
        onClick={() => saveFeatures(features.map(item => item.id === selectedFeature.id ? { ...item, lineWidth: drivewayWidth(item) + delta } : item))}>
        {delta < 0 ? '-' : '+'}
      </button>)}
    </div>}
    {(selectedBoundary || sizeFeature) && <div className="gom-map-size-controls" aria-label="Sketch size">
      {(['x', 'y'] as const).map(axis => {
        const dimension = axis === 'x' ? 'width' : 'height'
        const coordinates = sizeFeature?.points.map(point => point[axis])
        const size = selectedBoundary?.[dimension] ?? (coordinates ? Math.max(...coordinates) - Math.min(...coordinates) : 0)
        function resize(delta: number) {
          const next = Math.max(1, Math.min(100, Math.round(size + delta)))
          if (selected && selectedBoundary) remember(selected, mapBoundaryPatch({ ...selectedBoundary, [dimension]: next }))
          else if (sizeFeature) resizeFeature(sizeFeature, axis, next)
        }
        return <div key={axis} className="gom-map-size-row">
          <span>{axis === 'x' ? 'Width' : 'Height'}</span>
          <button type="button" className="field-button" aria-label={'Decrease sketch ' + dimension} disabled={size <= 1} onClick={() => resize(-2)}>-</button>
          <button type="button" className="field-button" aria-label={'Increase sketch ' + dimension} disabled={size >= 100} onClick={() => resize(2)}>+</button>
        </div>
      })}
    </div>}
    {picker}
  </div> : editing && !canvasActive ? picker : undefined
  const selection = selected ? <article className="field-crop gom-map-short-panel" key={selected.id}>
    <h4>{selected.name}</h4>
    {justCreatedPlaceId === selected.id ? <p role="status"><strong>Place saved.</strong> Add sunlight, measurements or notes now, or come back later.</p>
      : <p>Open this place to edit its sunlight, measurements and notes, or see what’s growing.</p>}
    {mapSurfaceKinds.has(selected.kind) && <p>{places.filter(p => p.mapParentPlaceId === selected.id).length} containers placed on this surface.</p>}
    {selected.mapParentPlaceId && <p>On {places.find(p => p.id === selected.mapParentPlaceId)?.name ?? 'an unavailable surface'}.</p>}
    <div className="field-actions">
      {justCreatedPlaceId === selected.id && <button type="button" className="field-button" onClick={() => {
        setJustCreatedPlaceId(undefined); onEditPlace(selected)
      }}>Add details</button>}
      <button type="button" className="field-button" onClick={() => onOpen(selected.id)}>Open Growing Place</button>
      {mapSurfaceKinds.has(selected.kind) && surface?.id !== selected.id && <button type="button" className="field-button" onClick={() => {
        setSurfaceId(selected.id);setAreaId('');setDraft(undefined);setCorner(undefined);setLabelMove(undefined);setFeatureMove(undefined)
      }}>See pots on this surface</button>}
      <button type="button" className="field-button" onClick={() => onPlantingAdvice(selected.id)}>{mapSurfaceKinds.has(selected.kind) ? 'What can I grow in pots here?' : 'What can I plant here?'}</button>
      <button type="button" className="field-button" onClick={() => { setMoving(!moving);setLocation('');setDate(localDay()) }}>Record a real move</button>
    </div>
    {editing && !draft && <details className="field-map-options" open>
      <summary>Area, container placement and measurements</summary>
      <form className="gom-map-object-menu" onSubmit={event => {
        event.preventDefault()
        const name = String(new FormData(event.currentTarget).get('place-name') ?? '').trim()
        if (name && name !== selected.name) remember(selected, { name })
      }}>
        <label>Growing Place name<input key={selected.name} name="place-name" defaultValue={selected.name} required /></label>
        <button type="submit" className="field-button">Save place name</button>
      </form>
      <label>Map colour<input type="color" value={ink(selected.mapColor, '#4b643d')} onChange={event => remember(selected, { mapColor: event.target.value })} /></label>
      {selected.mapColor && <button type="button" className="field-button" onClick={() => remember(selected, { mapColor: undefined })}>Reset map colour</button>}
      <label>Named area or level <select value={selected.mapAreaId ?? ''} onChange={event => remember(selected, { mapAreaId: event.target.value || undefined })}>
        <option value="">Not assigned</option>{areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select></label>
      {mapContainerKinds.has(selected.kind) && <label>Place this container on <select value={selected.mapParentPlaceId ?? ''} onChange={event => remember(selected, { mapParentPlaceId: event.target.value || undefined })}>
        <option value="">No surface linked</option>{parents.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select></label>}
      <p>Actual planting dimensions are optional and do not change the sketch scale. For a round pot or bag, measure the inside diameter instead of length and width.</p>
      <div className="field-controls">{(mapContainerKinds.has(selected.kind) ? ['length','width','depth','diameter'] as const : ['length','width','depth'] as const)
        .map(field => <label key={field}>{field === 'diameter' ? 'Inside diameter' : field[0].toUpperCase() + field.slice(1)} (cm)
        <input type="number" min="0.1" step="any" defaultValue={selected.mapDimensionsCm?.[field] ?? ''} onBlur={event => {
          const value = Number(event.target.value)
          const next = value > 0 && Number.isFinite(value) ? value : undefined
          if (next !== selected.mapDimensionsCm?.[field]) remember(selected, { mapDimensionsCm: { ...selected.mapDimensionsCm, [field]: next } })
        }} />
      </label>)}</div>
    </details>}
    {editing && !draft && <>
      <button type="button" className="field-button" onClick={() => {
        remember(selected, { mapHidden:true })
        setSelectedId('')
        if (surfaceId === selected.id) setSurfaceId(undefined)
      }}>Remove from map only</button>
      <MapFootprintControls expanded value={boundaryForMap(selected)} drawing={corner !== undefined}
        presetLabel={boundaryForMap(selected)?.shape === 'round' ? 'Set oval with two corners' : 'Set rectangle with two corners'}
        onDraw={() => setCorner(corner === undefined ? null : undefined)} onChange={mapFootprint => remember(selected, mapBoundaryPatch(mapFootprint))} />
      <button type="button" className="field-button" onClick={() => drawPlaceOutline(selected)}>Draw outline</button>
      {boundaryForMap(selected)?.outline && <button type="button" className="field-button" onClick={() => {
        const footprint = boundaryForMap(selected)!
        const pos = selected.mapPosition ?? initialPosition(places.indexOf(selected), places.length)
        setCorner(undefined)
        setDraft({ redrawId:selected.id, name:selected.name, method:'adjust', points:footprint.outline!.map(p => ({
          x:pos.x + (p.x / 100 - .5) * footprint.width,
          y:pos.y + (p.y / 100 - .5) * footprint.height,
        })) })
      }}>Adjust outline points</button>}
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
      saveFeatures(features.map(f => f.id === selectedFeature.id ? { ...f, name, notes: String(form.get('notes') ?? '').trim() || undefined, color: ink(String(form.get('color') ?? ''), tone(f.kind)) } : f))
    }}>
      <label>{selectedFeature.kind === 'text' ? 'Map text' : 'Name'}<input name="name" defaultValue={selectedFeature.name} required /></label>
      <label>Colour<input name="color" type="color" defaultValue={ink(selectedFeature.color, tone(selectedFeature.kind))} /></label>
      <button type="button" className="field-button" onClick={() => setLabelMove(selectedFeature.id)}>Move label</button>
      {mapFeatureTypes[selectedFeature.kind][1] === 'area' && <div className="field-controls">
        {(['x','y'] as const).map(axis => {
          const coordinates = selectedFeature.points.map(p => p[axis])
          const size = Math.round(Math.max(...coordinates) - Math.min(...coordinates))
          return <label key={axis + '-' + size}>{axis === 'x' ? 'Map width (%)' : 'Map height (%)'}
            <input type="number" min="1" max="100" defaultValue={size} onBlur={event => {
              const next = event.currentTarget.valueAsNumber
              if (next !== size) resizeFeature(selectedFeature, axis, next)
            }} />
          </label>
        })}
      </div>}
      {selectedFeature.labelPosition && <button type="button" className="field-button" onClick={() => saveFeatures(features.map(f => f.id === selectedFeature.id ? { ...f, labelPosition: undefined } : f))}>Reset label position</button>}
      <label>What have you observed here?<input name="notes" defaultValue={selectedFeature.notes} placeholder="e.g. Afternoon shade in summer" /></label>
      <button type="submit" className="field-button">Save feature details</button>
      <button type="button" className="field-button" onClick={() => { setLabelMove(undefined); setDraft({ redrawFeatureId:selectedFeature.id, feature:selectedFeature.kind, name:selectedFeature.name, points:[] }) }}>Redraw feature</button>
      {selectedFeature.kind === 'tree' && <>
        <button type="button" className="field-button" onClick={() => {
          setLabelMove(undefined)
          setDraft({ redrawCanopyId:selectedFeature.id, name:selectedFeature.name, points:[], method:'oval' })
        }}>{selectedFeature.canopyPoints?.length ? 'Redraw tree canopy' : 'Draw tree canopy'}</button>
        {selectedFeature.canopyPoints?.length ? <>
          <button type="button" className="field-button" onClick={() => {
            setLabelMove(undefined)
            setDraft({ redrawCanopyId:selectedFeature.id, name:selectedFeature.name, points:selectedFeature.canopyPoints!, method:'adjust' })
          }}>Adjust canopy points</button>
          <button type="button" className="field-button" onClick={() => saveFeatures(features.map(f => f.id === selectedFeature.id ? { ...f, canopyPoints:undefined } : f))}>Remove canopy only</button>
        </> : null}
      </>}
      {mapFeatureTypes[selectedFeature.kind][1] !== 'point' && <button type="button" className="field-button" onClick={() => {
        setLabelMove(undefined)
        setDraft({ redrawFeatureId:selectedFeature.id, feature:selectedFeature.kind, name:selectedFeature.name, method:'adjust', points:selectedFeature.points })
      }}>Adjust outline points</button>}
      <button type="button" className="field-button" onClick={() => {
        if (places.some(p => p.mapAreaId === selectedFeature.id) || features.some(f => f.areaId === selectedFeature.id)) {
          setNotice('Move the places and features out of this area before removing it.');return
        }
        if (!window.confirm('Remove this map feature? No Growing Places or Plant Stories will be deleted.')) return
        saveFeatures(features.filter(f => f.id !== selectedFeature.id));setSelectedFeatureId('')
      }}>Remove map feature</button>
    </form>}
  </article> : undefined

  return <section ref={workspace} className="field-guide gom-property-map" aria-label="Garden map">
    <div className="field-heading"><div><p className="section-label">Growing Places</p><h3>Your garden map</h3><p>Sketch the whole property, then open a named area to find what grows there.</p></div></div>
    <MapViewport editing={editing} tools={controls} fixedTools={editing && !canvasActive ? undoButton : undefined} quickTools={quickTools || addPicker ? <>{addPicker}{quickTools}</> : undefined} selection={canvasActive ? undefined : selection} naming={Boolean(draft && !draft.name.trim())} focus={currentArea?.points} selectionBounds={selectedBounds} contextual={contextual} primary={firstPlace}>
      <div className="field-map" ref={board} data-editing={editing} data-action={canvasActive ? 'outline' : undefined}
        data-show-labels={showLabels} data-tall={tall}
        onPointerDown={beginCanvasGesture} onPointerMove={moveCanvasGesture} onPointerUp={event => finishCanvasGesture(event)}
        onPointerCancel={event => finishCanvasGesture(event, true)} onLostPointerCapture={event => finishCanvasGesture(event, true)}>
        {emptyMap && !editing && <p>You can draw here or use Add Place in Growing to start with a form.</p>}
        <svg className="gom-map-vectors" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs><marker id="gom-map-downhill" markerWidth="4" markerHeight="4" refX="3.5" refY="2" orient="auto"><path d="M0 0 L4 2 L0 4 Z" fill="#665542" /></marker></defs>
          {shownFeatures.map(f => f.kind === 'tree' && f.canopyPoints?.length
            ? <polygon key={'canopy-'+f.id} points={pointList(f.canopyPoints)} fill={ink(f.color, '#547747')} fillOpacity=".18" stroke={ink(f.color, '#547747')} strokeWidth=".38" /> : null)}
          {shownFeatures.map(f => f.labelPosition && mapFeatureTypes[f.kind][1] === 'point' && f.kind !== 'text'
            ? <circle key={'anchor-'+f.id} cx={f.points[0].x} cy={f.points[0].y} r=".7" fill={ink(f.color, tone(f.kind))} /> : null)}
          {shownFeatures.map(f => mapFeatureTypes[f.kind][1] === 'area' ? <polygon key={f.id} points={pointList(f.points)} fill={ink(f.color, tone(f.kind))} fillOpacity=".14" stroke={ink(f.color, tone(f.kind))} strokeWidth={f.id === selectedFeatureId ? '.65' : '.38'} strokeDasharray={f.kind === 'area' ? '1.2 .8' : undefined} /> :
            mapFeatureTypes[f.kind][1] === 'line' ? <polyline key={f.id} points={pointList(f.points)} fill="none" stroke={ink(f.color, tone(f.kind))} strokeWidth={f.kind === 'farm-road' ? (f.id === selectedFeatureId ? '1.45' : '1.2')
            : f.kind === 'driveway' ? drivewayWidth(f) : f.id === selectedFeatureId ? '.82' : '.52'}
            strokeLinejoin="round" strokeLinecap="round" markerEnd={f.kind === 'downhill' ? 'url(#gom-map-downhill)' : undefined} strokeDasharray={f.kind === 'path' ? '1.1 .7' : undefined} /> : null)}
          {shownPlaces.map(place => {
            const bounds = boundaryForMap(place)
            const outline = bounds?.outline
            if (!outline?.length || !bounds) return null
            const centerAt = preview?.id === place.id ? preview.point : place.mapPosition ?? initialPosition(places.indexOf(place), places.length)
            const points = outline.map(p => ({ x: centerAt.x + (p.x / 100 - .5) * bounds.width, y: centerAt.y + (p.y / 100 - .5) * bounds.height }))
            return <polygon key={place.id} points={pointList(points)} fill={ink(place.mapColor, '#749253')} fillOpacity=".24" stroke={ink(place.mapColor, '#4b643d')} strokeWidth=".6" />
          })}
          {drawingPoints.length ? <>
            {geometry === 'area' && (!tracePreview || draft?.method === 'oval' || draft?.method === 'rectangle') && drawingPoints.length > 2
              ? <polygon points={pointList(drawingPoints)} fill="#305d3d" fillOpacity=".13" stroke="#305d3d" strokeWidth=".65" strokeDasharray="1 .7" />
              : <polyline points={pointList(drawingPoints)} fill="none" stroke="#305d3d" strokeWidth={draft?.feature === 'driveway' ? 3 : .65} strokeOpacity={draft?.feature === 'driveway' ? .65 : undefined} strokeLinejoin="round" strokeLinecap={draft?.feature === 'driveway' ? 'butt' : 'round'} />}
            {(geometry === 'point' || draft?.method === 'points') && drawingPoints.map((p,i) => <circle key={i} cx={p.x} cy={p.y} r=".8" fill="#254a32" />)}
          </> : null}
          {corner && <circle cx={corner.x} cy={corner.y} r=".7" fill="#254a32" />}
          {tracePreview?.length === 2 && draft?.method === 'straight' && <g fill="none" stroke="#456b4c" strokeWidth=".2" opacity=".65">
            <path d={`M0 ${tracePreview[1].y} H100 M${tracePreview[1].x} 0 V100`} />
          </g>}
          {featureMove && moveTarget && <g stroke="#305d3d" fill="white" strokeWidth=".55">
            <circle cx={moveTarget.x} cy={moveTarget.y} r="2.1" />
            <path d={`M ${moveTarget.x - 5} ${moveTarget.y} h10 M ${moveTarget.x} ${moveTarget.y - 5} v10`} />
          </g>}
        </svg>
        {draft?.method === 'adjust' && draft.points.map((p, index) => <button type="button" className="gom-map-vertex"
          key={index} aria-label={'Outline point ' + (index + 1)} style={{ left:p.x+'%', top:p.y+'%' }}
          onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0) return
            event.preventDefault(); event.stopPropagation(); event.currentTarget.focus({ preventScroll: true })
            event.currentTarget.setPointerCapture(event.pointerId); vertex.current = { pointer:event.pointerId, index }
          }}
          onPointerMove={editVertex} onPointerUp={event => { editVertex(event); vertex.current = null }}
          onPointerCancel={() => { vertex.current = null }} onLostPointerCapture={() => { vertex.current = null }}
          onKeyDown={event => {
            const step: Record<string, MapPoint> = { ArrowLeft:{x:-1,y:0}, ArrowRight:{x:1,y:0}, ArrowUp:{x:0,y:-1}, ArrowDown:{x:0,y:1} }
            const move = step[event.key]
            if (!move) return
            event.preventDefault()
            setDraft({ ...draft, primitive: undefined, points: draft.points.map((point, i) => i === index ? { x: Math.min(100,Math.max(0,point.x+move.x)), y: Math.min(100,Math.max(0,point.y+move.y)) } : point) })
          }} />)}
        {shownFeatures.map(f => {
          if (f.kind === 'sketch' && !editing && !showLabels && f.id !== selectedFeatureId) return null
          const p = labelPreview?.id === f.id ? labelPreview.point : f.labelPosition ?? center(f.points)
          return <button key={f.id} type="button" className="gom-map-feature-pin" style={{ left:p.x+'%',top:p.y+'%',color:ink(f.color, '#293b29'),borderColor:ink(f.color, '#647759'), pointerEvents: canvasActive ? 'none' : undefined }}
            aria-label={f.name + ', ' + mapFeatureTypes[f.kind][0]} aria-pressed={selectedFeatureId === f.id} tabIndex={canvasActive ? -1 : undefined}
            onPointerDown={event => {
              if (!editing || draft || corner !== undefined || labelMove || event.button !== 0) return
              labelDrag.current = { pointer:event.pointerId, id:f.id, x:event.clientX, y:event.clientY }
              event.currentTarget.setPointerCapture(event.pointerId)
            }}
            onPointerMove={event => {
              const active = labelDrag.current
              if (active?.pointer === event.pointerId && active.id === f.id && Math.hypot(event.clientX-active.x,event.clientY-active.y)>5) {
                setLabelPreview({ id:f.id, point:pointerPoint(event) })
              }
            }}
            onPointerUp={event => {
              const active = labelDrag.current
              labelDrag.current = null; setLabelPreview(undefined)
              if (active?.pointer === event.pointerId && active.id === f.id && Math.hypot(event.clientX-active.x,event.clientY-active.y)>5) {
                saveFeatures(features.map(item => item.id === f.id ? { ...item, labelPosition:pointerPoint(event) } : item))
              }
            }}
            onPointerCancel={() => { labelDrag.current=null;setLabelPreview(undefined) }}
            onLostPointerCapture={() => { labelDrag.current=null;setLabelPreview(undefined) }}
            onClick={() => {
              if (draft || corner !== undefined || labelMove) return
              setSelectedFeatureId(f.id);setSelectedId('');setMoving(false)
            }}>{mapFeatureTypes[f.kind][2] && <span aria-hidden="true">{mapFeatureTypes[f.kind][2]}</span>}<small>{f.name}</small></button>
        })}
        {shownPlaces.map(place => {
          const p = preview?.id === place.id ? preview.point : place.mapPosition ?? initialPosition(places.indexOf(place), places.length)
          const footprint = boundaryForMap(place)
          return <button type="button" className="field-marker" key={place.id} aria-label={place.name}
            aria-pressed={selectedId === place.id} data-footprint={footprint?.shape} data-custom-outline={Boolean(footprint?.outline)}
            tabIndex={canvasActive ? -1 : undefined}
            style={{ left:p.x+'%',top:p.y+'%',pointerEvents:canvasActive ? 'none' : undefined,...(place.mapColor ? { color: ink(place.mapColor, '#38583e'), borderColor: ink(place.mapColor, '#38583e') } : {}),...(footprint && footprintStyle(footprint)), ...(footprint && !footprint.outline && place.mapColor ? { backgroundColor: ink(place.mapColor, '#38583e') + '2c' } : {}) }}
            onClick={() => { if (!draft && corner === undefined && !labelMove && !featureMove) {setSelectedId(place.id);setSelectedFeatureId('');setMoving(false)} }}
            onPointerDown={event => {
              if (!editing || draft || corner !== undefined || labelMove || event.button !== 0) return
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
              if (!editing || draft || corner !== undefined || labelMove) return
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
