import { useCallback, useImperativeHandle, useRef, useState, type Ref } from 'react'
import type { GrowingPlace, LayoutBoundary as Boundary, PlantStory } from '../../types'
import LayoutBoundary from './LayoutBoundary'
import LayoutMapFeatures from './LayoutMapFeatures'
import MapPrintButton from './MapPrintButton'
import { FieldIllustration } from './SowingGuide'
import { plantIllustrationTile } from './fieldGuideUtils'
import MapFootprintControls from './MapFootprintControls'
import { areaFromCorners, defaultFootprint, footprintStyle } from '../../data/mapFootprint'
import { boundaryForLayout, layoutBoundaryPatch } from '../../data/sharedMapBoundary'
import { usefulDrawing } from '../../data/gardenMap'
import './field-guide.css'

type Marker = NonNullable<GrowingPlace['layoutMarkers']>[number]
type Stroke = NonNullable<GrowingPlace['layoutStrokes']>[number]
type Point = { x: number; y: number }
export type GrowingPlaceLayoutHandle = { placeStory: (id: string) => void }
const storyName = (plant: PlantStory) => plant.displayName || plant.variety || plant.plantName || 'Plant Story'
const markerLabels = { plant: '', orchard: '', forage: '', trellis: 'Trellis', building: 'Building', round: 'Round feature', text: '' }

interface Props {
  ref?: Ref<GrowingPlaceLayoutHandle>
  place: GrowingPlace
  plants: PlantStory[]
  onSave: (place: GrowingPlace, newStories?: PlantStory[]) => void
  onOpenPlant: (id: string) => void
}

export default function GrowingPlaceLayout({ ref, place, plants, onSave, onOpenPlant }: Props) {
  const savedBoundary = boundaryForLayout(place)
  const [editing, setEditing] = useState(false)
  const [featureEditing, setFeatureEditing] = useState(false)
  const [annotationKind, setAnnotationKind] = useState<'text' | 'sketch'>()
  const [boardElement, setBoardElement] = useState<HTMLDivElement | null>(null)
  const [chosenStory, setChosenStory] = useState('')
  const [storySearch, setStorySearch] = useState('')
  const [storyPage, setStoryPage] = useState(0)
  const [keyboardPosition, setKeyboardPosition] = useState<Point>()
  const [hoveredDrop, setHoveredDrop] = useState<{ id: string; x: number; y: number; over: boolean }>()
  const storyDrag = useRef<{ id: string; pointer: number; x: number; y: number }>(null)
  const skipStoryClick = useRef(false)
  const layout = useRef<HTMLElement>(null)
  const [boundaryDraft, setBoundaryDraft] = useState<Boundary>()
  const [boundaryTool, setBoundaryTool] = useState<'draw' | 'points' | 'shapes'>('draw')
  const [drawingHistory, setDrawingHistory] = useState<Boundary[]>([])
  const [previousBoundary, setPreviousBoundary] = useState<Pick<GrowingPlace, 'layoutBoundary' | 'mapFootprint'>>()
  const traceBoundary = boundaryTool === 'draw' && !!boundaryDraft
  const [spreadDraft, setSpreadDraft] = useState<NonNullable<Marker['spread']>>()
  const [selectedId, setSelectedId] = useState('')
  const [action, setAction] = useState<'add' | 'move' | 'duplicate' | 'draw' | 'row' | 'outline'>()
  const [outlineStart, setOutlineStart] = useState<{ x: number; y: number }>()
  const [showLabels, setShowLabels] = useState(true)
  const [copyStories, setCopyStories] = useState(false)
  const [grouping, setGrouping] = useState(false)
  const [groupIds, setGroupIds] = useState<string[]>([])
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
  const attachBoard = useCallback((element: HTMLDivElement | null) => {
    board.current = element
    setBoardElement(element)
  }, [])
  const [kind, setKind] = useState<Marker['kind']>('plant')
  const [label, setLabel] = useState('')
  const [plantId, setPlantId] = useState('')
  const [amount, setAmount] = useState(1)
  const [direction, setDirection] = useState<'across' | 'down'>('across')
  const [undo, setUndo] = useState<Marker[]>()
  const [lastRemovedMarker, setLastRemovedMarker] = useState('')
  const [notice, setNotice] = useState('')
  const markers = place.layoutMarkers ?? []
  const strokes = place.layoutStrokes ?? []
  const selected = markers.find(marker => marker.id === selectedId)
  const linked = plants.find(plant => plant.id === plantId)
  const selectedPlant = plants.find(plant => plant.id === selected?.plantId)
  const selectedRow = selected?.rowId ? markers.filter(marker => marker.rowId === selected.rowId) : []
  const markerName = (marker: Marker) => plants.find(plant => plant.id === marker.plantId)?.displayName || marker.label
  const save = (next: Marker[], stories: PlantStory[] = []) => {
    setUndo(markers)
    setLastRemovedMarker('')
    onSave({ ...place, layoutMarkers: next }, stories)
    setNotice(stories.length ? 'Layout and Plant Stories saved.' : 'Layout saved.')
  }
  const withinBoard = (x: number, y: number) => {
    const rect = board.current?.getBoundingClientRect()
    return !!rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom
  }
  const bounded = (value: number) => Math.max(0, Math.min(100, value))
  function undoMarkerChange() {
    if (!undo) return
    onSave({ ...place, layoutMarkers: undo })
    setUndo(undefined)
    setLastRemovedMarker('')
    setAction(undefined)
    setNotice('Previous layout restored. Plant Stories are kept.')
  }
  function removeSelectedMarker() {
    if (!selected) return
    const name = markerName(selected)
    save(markers.filter(marker => marker.id !== selected.id))
    setSelectedId('')
    setAction(undefined)
    setLastRemovedMarker(name)
    setNotice(name + ' removed from the map only. Plant Stories are kept.')
  }
  function placeExistingStory(id: string, point: Point) {
    const plant = plants.find(p => p.id === id)
    if (!plant) return
    const already = markers.find(marker => marker.plantId === id)
    const name = storyName(plant)
    const marker: Marker = already ? {
      ...already, ...point,
      ...(already.spread?.length ? { spread: already.spread.map(p => ({
        x:bounded(p.x + point.x - already.x), y:bounded(p.y + point.y - already.y),
      })) } : {}),
    } : { ...point, id:crypto.randomUUID(), label:name, kind:'plant', plantId:id }
    save(already ? markers.map(m => m.id === already.id ? marker : m) : [...markers, marker])
    setSelectedId(marker.id)
    setChosenStory('')
    setKeyboardPosition(undefined)
    setNotice(already ? name + ' marker moved. The Plant Story stays here.' : name + ' is on the map and stays in Plant Stories.')
  }
  function chooseExistingStory(id: string, scroll = false) {
    const plant = plants.find(p => p.id === id)
    if (!plant || boundaryDraft || spreadDraft) return
    setFeatureEditing(false)
    setAction(undefined)
    setGrouping(false)
    setGroupIds([])
    setChosenStory(id)
    setKeyboardPosition(undefined)
    setNotice('Choose where to place ' + storyName(plant) + '.')
    if (scroll) layout.current?.scrollIntoView({ block:'start' })
    board.current?.focus({ preventScroll:true })
  }
  useImperativeHandle(ref, () => ({ placeStory: id => chooseExistingStory(id, true) }))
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
    const rowId = count > 1 ? crypto.randomUUID() : undefined
    const name = (kind === 'plant' && (linked?.displayName || linked?.plantName)) || label.trim() || markerLabels[kind]
    const newMarkers = Array.from({ length: count }, (_, i): Marker => {
      if (kind === 'forage') {
        const story = { ...createStory(name), quantity: undefined, notes: forageMix.trim() || undefined }
        stories.push(story)
        return { id: crypto.randomUUID(), label: name, plantId: story.id, kind, x, y, footprint: defaultFootprint, color }
      }
      if (kind === 'orchard') {
        const variety = treeVariety.trim() || undefined
        const displayName = [name, variety].filter(Boolean).join(' · ')
        const story = { ...createStory(name), variety, displayName, quantity: trees, currentQuantity: trees }
        stories.push(story)
        return { id: crypto.randomUUID(), label: displayName, plantId: story.id, kind, x, y, footprint: defaultFootprint, color }
      }
      const story = kind === 'plant' && !linked ? createStory(name, undefined, seedBatch) : linked
      if (story && !linked) stories.push(story)
      return {
        id: crypto.randomUUID(), label: name, plantId: kind === 'plant' ? story?.id : undefined, kind,
        seedBatch: seedBatch || undefined, rowId,
        color,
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
    const copy = { ...marker, ...point, id: crypto.randomUUID(), plantId: story?.id, seedBatch: undefined, rowId: undefined, spread: undefined }
    save([...markers, copy], story ? [story] : [])
    setSelectedId(copy.id)
    setAction(undefined)
  }
  function reuseRow(point: { x: number; y: number }) {
    if (selectedRow.length < 2) return
    const minX = Math.min(...selectedRow.map(marker => marker.x))
    const minY = Math.min(...selectedRow.map(marker => marker.y))
    const width = Math.max(...selectedRow.map(marker => marker.x)) - minX
    const height = Math.max(...selectedRow.map(marker => marker.y)) - minY
    const x = Math.min(point.x, 89 - width)
    const y = Math.min(point.y, 89 - height)
    const rowId = crypto.randomUUID()
    const stories: PlantStory[] = []
    const copies = selectedRow.map(marker => {
      const label = markerName(marker)
      const story = copyStories ? createStory(label, plants.find(plant => plant.id === marker.plantId)) : undefined
      if (story) stories.push(story)
      return { ...marker, label, id: crypto.randomUUID(), rowId, plantId: story?.id, spread: undefined, x: x + marker.x - minX, y: y + marker.y - minY }
    })
    save([...markers, ...copies], stories)
    setSelectedId(copies[0].id)
    setCopyStories(false)
    setAction(undefined)
  }
  function groupExistingRow() {
    if (groupIds.length < 2) return
    const rowId = crypto.randomUUID()
    save(markers.map(marker => groupIds.includes(marker.id) ? { ...marker, rowId } : marker))
    setSelectedId(groupIds[0])
    setGroupIds([])
    setGrouping(false)
  }
  function undoBoundaryDrawing() {
    const before = drawingHistory.at(-1)
    if (!before) return
    setBoundaryDraft(before)
    setDrawingHistory(history => history.slice(0, -1))
    setNotice('Drawing undone. Saved boundary unchanged.')
  }
  function closeBoundaryEditor() {
    setBoundaryDraft(undefined)
    setDrawingHistory([])
    setStrokePreview(undefined)
    drawing.current = null
  }
  function openFeatureEditor(kind?: 'text' | 'sketch') {
    setAnnotationKind(kind)
    setFeatureEditing(kind ? true : !featureEditing)
    setEditing(false)
    setAction(undefined)
    setGrouping(false)
    setGroupIds([])
    setChosenStory('')
    setKeyboardPosition(undefined)
  }
  function toggleAction(next: typeof action) {
    setAction(action === next ? undefined : next)
  }

  const chosenPlant = plants.find(story => story.id === chosenStory)
  const draggedPlant = plants.find(story => story.id === hoveredDrop?.id)
  const nameCount = new Map<string, number>()
  for (const story of plants) nameCount.set(storyName(story), (nameCount.get(storyName(story)) ?? 0) + 1)
  const nameSequence = new Map<string, number>()
  const storyLabels = new Map(plants.map(plant => {
    const name = storyName(plant), number = (nameSequence.get(name) ?? 0) + 1
    nameSequence.set(name, number)
    const date = plant.sownDate || plant.plantedDate || plant.enteredDate?.slice(0, 10)
    return [plant.id, (nameCount.get(name) ?? 0) > 1 ? name + ' (' + number + (date ? ', ' + date : '') + ')' : name]
  }))
  const filteredStories = plants.filter(plant => storyLabels.get(plant.id)?.toLowerCase().includes(storySearch.trim().toLowerCase()))
  const pageCount = Math.max(1, Math.ceil(filteredStories.length / 8))
  const visiblePage = Math.min(storyPage, pageCount - 1)
  const trayStories = filteredStories.slice(visiblePage * 8, (visiblePage + 1) * 8)

  return <section ref={layout} id="sprig-place-layout" className="field-guide" aria-label="Planting layout">
    <div className="field-heading"><div><p className="section-label">Inside {place.name}</p><h3>Planting layout</h3></div></div>
    <div className="field-actions">
      {!boundaryDraft && !spreadDraft && !featureEditing && <button type="button" className="field-button" aria-pressed={editing} onClick={() => { setEditing(!editing); setAction(undefined); setGrouping(false); setGroupIds([]); setChosenStory(''); setKeyboardPosition(undefined) }}>{editing ? 'Done editing' : 'Edit layout'}</button>}
      {!boundaryDraft && !spreadDraft && !featureEditing && <button type="button" className="field-button" onClick={() => {
        setEditing(false)
        setAction(undefined)
        setGrouping(false)
        setGroupIds([])
        setBoundaryTool('draw')
        setDrawingHistory([])
        setNotice('')
        setChosenStory('')
        setKeyboardPosition(undefined)
        setBoundaryDraft(savedBoundary ?? { shape: 'rectangle' })
      }}>Draw boundary</button>}
      {!boundaryDraft && !spreadDraft && !featureEditing && <>
        <button type="button" className="field-button" onClick={() => openFeatureEditor('text')}>Add text</button>
        <button type="button" className="field-button" onClick={() => openFeatureEditor('sketch')}>Sketch</button>
      </>}
      {!boundaryDraft && !spreadDraft && <button type="button" className="field-button" aria-pressed={featureEditing}
        onClick={() => openFeatureEditor()}>{featureEditing ? 'Done editing features' : 'Map features'}</button>}

      {!boundaryDraft && !spreadDraft && !featureEditing && previousBoundary && <button type="button" className="field-button" onClick={() => {
        onSave({ ...place, ...previousBoundary })
        setPreviousBoundary(undefined)
        setNotice('Previous boundary restored on both maps.')
      }}>Undo last boundary change</button>}
      <MapPrintButton getMap={() => board.current} title={place.name + ' planting layout'} disabled={featureEditing || !!boundaryDraft || !!spreadDraft || !!action || !!chosenStory || !!hoveredDrop} />
      <button type="button" className="field-button field-label-toggle" onClick={() => setShowLabels(visible => !visible)}>{showLabels ? 'Hide map names' : 'Show map names'}</button>
      {(editing || !!undo) && !spreadDraft && !boundaryDraft && !chosenStory && !featureEditing && <button type="button" className="field-button" disabled={!undo} onClick={undoMarkerChange}>Undo marker changes</button>}
    </div>
    {boundaryDraft && <div className="field-boundary-tools">
      <div className="field-actions" aria-label="Boundary drawing tools">
        <button type="button" className="field-button" aria-pressed={traceBoundary} onClick={() => {
          setBoundaryTool('draw'); setNotice('')
        }}>Draw</button>
        <button type="button" className="field-button" aria-pressed={boundaryTool === 'points'} onClick={() => {
          setBoundaryTool('points')
          setNotice('')
          if (boundaryDraft.shape !== 'custom') {
            const points = boundaryDraft.shape === 'triangle' ? [{x:50,y:5},{x:95,y:94},{x:5,y:94}] :
              boundaryDraft.shape === 'circle' ? Array.from({length:12},(_,i)=>({x:50+46*Math.cos(i*Math.PI/6), y:50+46*Math.sin(i*Math.PI/6)})) :
              [{x:4,y:4},{x:96,y:4},{x:96,y:96},{x:4,y:96}]
            setBoundaryDraft({shape:'custom',points})
          }
        }}>Edit points</button>
        <button type="button" className="field-button" aria-pressed={boundaryTool === 'shapes'} onClick={() => {
          setBoundaryTool('shapes'); setNotice('')
        }}>Shapes</button>
      </div>
      {boundaryTool === 'shapes' && <label>Boundary shape <select value={boundaryDraft.shape} onChange={event => {
        const shape = event.target.value as Boundary['shape']
        if (shape !== 'custom') setBoundaryDraft({ shape })
      }}>
        {boundaryDraft.shape === 'custom' && <option value="custom" disabled>Current drawing</option>}
        <option value="rectangle">Rectangle</option><option value="square">Square</option>
        <option value="circle">Circle</option><option value="triangle">Triangle</option>
      </select></label>}
      {traceBoundary && <p>Draw around the edge in one stroke. Lift to finish, or draw again to replace the draft.</p>}
      {boundaryTool === 'points' && <p>Drag a handle to adjust the edge, or tap to add a point. On a freehand outline, only some handles are shown; the full line is kept.</p>}
      <div className="field-actions">
        <button type="button" className="field-button" disabled={JSON.stringify(boundaryDraft) === JSON.stringify(savedBoundary ?? { shape:'rectangle' }) ||
          (boundaryDraft.shape === 'custom' && !usefulDrawing(boundaryDraft.points, 'area'))} onClick={() => {
          onSave({ ...place, ...layoutBoundaryPatch(place, boundaryDraft) })
          setPreviousBoundary({ mapFootprint:place.mapFootprint, layoutBoundary:place.layoutBoundary })
          closeBoundaryEditor()
          setNotice('Boundary saved on both maps.')
        }}>Save boundary</button>
        <button type="button" className="field-button" disabled={!drawingHistory.length} onClick={undoBoundaryDrawing}>Undo drawing</button>
        {boundaryTool === 'points' && boundaryDraft.shape === 'custom' && <button type="button" className="field-button" disabled={!boundaryDraft.points.length}
          onClick={() => setBoundaryDraft({ shape:'custom', points:boundaryDraft.points.slice(0,-1) })}>Remove last point</button>}
        <button type="button" className="field-button" onClick={() => {
          closeBoundaryEditor()
          setNotice('Drawing cancelled. Saved boundary unchanged.')
        }}>Cancel</button>
      </div>
    </div>}
    {spreadDraft && selected && <div className="field-boundary-tools">
      <p>Tap at least three points around the area {markerName(selected)} covers. Drag a point to adjust it.</p>
      <div className="field-actions">
        <button type="button" className="field-button" disabled={spreadDraft.length < 3} onClick={() => {
          save(markers.map(marker => marker.id === selected.id ? { ...marker, spread: spreadDraft } : marker))
          setSpreadDraft(undefined)
        }}>Save spread</button>
        <button type="button" className="field-button" disabled={!spreadDraft.length} onClick={() => setSpreadDraft(spreadDraft.slice(0, -1))}>Remove last point</button>
        <button type="button" className="field-button" onClick={() => setSpreadDraft(undefined)}>Cancel</button>
      </div>
    </div>}
    {editing && !grouping && !spreadDraft && !chosenStory && <>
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
        action === 'row' ? 'Tap an open spot to place the copied row once.' :
        action === 'outline' ? (outlineStart ? 'Tap the opposite corner of the area.' : 'Tap one corner of the area.') :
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
      {markers.filter(marker => marker.kind === 'plant' && !marker.rowId && !marker.seedBatch).length > 1 &&
        <button type="button" className="field-button" onClick={() => { setGrouping(true); setAction(undefined) }}>Group existing row</button>}
    </>}
    {grouping && <div className="field-actions">
      <span>Tap the ungrouped plants in the row.</span>
      <button type="button" className="field-button" disabled={groupIds.length < 2} onClick={groupExistingRow}>Save row</button>
      <button type="button" className="field-button" onClick={() => { setGrouping(false); setGroupIds([]) }}>Cancel</button>
    </div>}
    <LayoutMapFeatures boardElement={boardElement} features={place.layoutMapFeatures ?? []}
      editing={featureEditing && !boundaryDraft && !spreadDraft}
      initialAnnotation={annotationKind} showLabels={showLabels}
      onSave={layoutMapFeatures => onSave({ ...place, layoutMapFeatures })} />
    {!featureEditing && !boundaryDraft && !spreadDraft && !grouping && !!plants.length && <div className="field-story-tray">
      <p id="sprig-story-placement-help"><strong>Plant Stories already here</strong><br />Drag a name onto the map, or tap a name and then tap its spot.</p>
      {plants.length > 8 && <label>Find a Plant Story <input type="search" value={storySearch} onChange={event => {
        setStorySearch(event.target.value); setStoryPage(0)
      }} /></label>}
      <div className="field-story-tray-names" role="group" aria-label="Plant Stories already here">
        {trayStories.map(plant => {
          const label = storyLabels.get(plant.id) ?? storyName(plant)
          const mapped = markers.some(marker => marker.plantId === plant.id)
          return <button type="button" key={plant.id} className="field-button field-story-chip" aria-pressed={chosenStory === plant.id}
            aria-label={(mapped ? 'Move ' : 'Place ') + label + ' on the map'}
            onDragStart={event => event.preventDefault()}
            onPointerDown={event => {
              if (!event.isPrimary || event.button !== 0) return
              skipStoryClick.current = false
              storyDrag.current = { id:plant.id, pointer:event.pointerId, x:event.clientX, y:event.clientY }
              event.currentTarget.setPointerCapture(event.pointerId)
            }}
            onPointerMove={event => {
              const start = storyDrag.current
              if (!start || start.id !== plant.id || start.pointer !== event.pointerId ||
                Math.hypot(event.clientX-start.x,event.clientY-start.y)<6) return
              skipStoryClick.current = true
              setHoveredDrop({ id:plant.id, x:event.clientX, y:event.clientY, over:withinBoard(event.clientX,event.clientY) })
            }}
            onPointerUp={event => {
              const start = storyDrag.current
              if (start?.pointer !== event.pointerId) return
              storyDrag.current = null
              setHoveredDrop(undefined)
              if (!skipStoryClick.current) return
              if (withinBoard(event.clientX,event.clientY)) {
                setAction(undefined)
                placeExistingStory(plant.id, position(event.clientX,event.clientY,5))
                return
              }
              setNotice('No change. Drop the Plant Story on the map to place it.')
            }}
            onPointerCancel={() => { storyDrag.current=null; setHoveredDrop(undefined) }}
            onLostPointerCapture={() => { storyDrag.current=null; setHoveredDrop(undefined) }}
            onClick={event => { if (!skipStoryClick.current || event.detail === 0) chooseExistingStory(plant.id) }}
          >{label}{mapped && <small>On map</small>}</button>
        })}
      </div>
      {!trayStories.length && <p>No matching Plant Stories.</p>}
      {pageCount > 1 && <div className="field-actions">
        <button type="button" className="field-button" disabled={visiblePage === 0} onClick={() => setStoryPage(visiblePage - 1)}>Previous names</button>
        <span>{visiblePage + 1} of {pageCount}</span>
        <button type="button" className="field-button" disabled={visiblePage === pageCount - 1} onClick={() => setStoryPage(visiblePage + 1)}>More names</button>
      </div>}
    </div>}
    {chosenPlant && <div className="field-actions"><strong>Placing {storyName(chosenPlant)}:</strong>
      <span>Tap its spot, or use arrows and Enter.</span>
      <button type="button" className="field-button" onClick={() => { setChosenStory(''); setKeyboardPosition(undefined); setNotice('Placement cancelled.') }}>Cancel placement</button>
    </div>}
    {!featureEditing && !grouping && !boundaryDraft && !spreadDraft && !chosenStory && !action && !hoveredDrop && (!!markers.length || (lastRemovedMarker && undo)) && <div
      className="field-actions field-story-selection-bar" aria-label="Marker controls above the map">
      {selected ? <>
        <strong>On the map: {markerName(selected)}</strong>
        <button type="button" className="field-button" onClick={removeSelectedMarker}>Remove marker</button>
        {selected.plantId && <small>Keeps the Plant Story.</small>}
      </> : lastRemovedMarker && undo ? <>
        <span>{lastRemovedMarker} removed from the map.</span>
        <button type="button" className="field-button" onClick={undoMarkerChange}>Undo removal</button>
      </> : <><span>Select a marker on the map.</span><button type="button" className="field-button" disabled>Remove marker</button></>}
    </div>}
    {draggedPlant && hoveredDrop && <div className="field-story-ghost" aria-hidden="true" style={{ left:hoveredDrop.x, top:hoveredDrop.y }}>
      {storyName(draggedPlant)}
    </div>}
    <div className="field-bed field-planting-map" ref={attachBoard} data-editing={editing}
      data-action={chosenStory ? 'place-story' : boundaryDraft && traceBoundary ? 'draw' : action}
      data-drop-target={hoveredDrop?.over}
      data-show-labels={showLabels} tabIndex={chosenStory ? 0 : -1} role="region" aria-label="Planting map"
      aria-describedby={plants.length ? 'sprig-story-placement-help' : undefined}
      onClickCapture={event => {
        if (!chosenStory || boundaryDraft || spreadDraft) return
        event.stopPropagation()
        placeExistingStory(chosenStory, position(event.clientX,event.clientY,5))
      }}
      onKeyDown={event => {
        if (!chosenStory || event.target !== event.currentTarget) return
        const point = keyboardPosition ?? { x:50, y:50 }
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault(); placeExistingStory(chosenStory, point); return
        }
        if (event.key === 'Escape') {
          event.preventDefault(); setChosenStory(''); setKeyboardPosition(undefined); return
        }
        const step: Record<string, Point> = { ArrowLeft:{x:-5,y:0}, ArrowRight:{x:5,y:0}, ArrowUp:{x:0,y:-5}, ArrowDown:{x:0,y:5} }
        const change = step[event.key]
        if (!change) return
        event.preventDefault()
        setKeyboardPosition({ x:bounded(point.x + change.x), y:bounded(point.y + change.y) })
      }}
      data-boundary={!!(boundaryDraft ?? savedBoundary)}
      onPointerDown={event => {
        if ((action !== 'draw' && !(boundaryDraft && traceBoundary)) || !event.isPrimary || event.button !== 0) return
        event.preventDefault()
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
        if (Math.hypot(point.x - last.x, point.y - last.y) < (traceBoundary ? .65 : .25)) return
        if (traceBoundary && active.stroke.points.length >= 240) active.stroke.points = active.stroke.points.filter((_, index) => index % 2 === 0)
        active.stroke.points.push(point)
        setStrokePreview({ ...active.stroke })
      }}
      onPointerUp={event => {
        const active = drawing.current
        if (active?.pointer !== event.pointerId) return
        if (boundaryDraft && traceBoundary) {
          const point = position(event.clientX,event.clientY,0)
          const last = active.stroke.points.at(-1)!
          const points = Math.hypot(last.x-point.x,last.y-point.y) >= .5 ? [...active.stroke.points,point] : active.stroke.points
          if (usefulDrawing(points,'area')) {
            setDrawingHistory(history => [...history.slice(-9),boundaryDraft])
            setBoundaryDraft({ shape:'custom', points })
            setNotice('Drawing ready. Save, redraw, or undo the whole stroke.')
          } else {
            setNotice('Draw around the area to make a boundary. The previous outline is unchanged.')
          }
        } else if (active.stroke.points.length > 1) {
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
      if (!editing || !action || (action !== 'outline' && event.target !== event.currentTarget)) return
      if (action === 'outline' && selected) {
        const point = position(event.clientX, event.clientY, 5)
        if (!outlineStart) { setOutlineStart(point); return }
        const area = areaFromCorners(outlineStart, point, selected.footprint?.shape ?? 'rectangle')
        save(markers.map(marker => marker.id === selected.id ? { ...marker, ...area.position, footprint: area.footprint } : marker))
        setAction(undefined)
        setOutlineStart(undefined)
        return
      }
      const point = position(event.clientX, event.clientY)
      if (action === 'add') addAt(point.x, point.y)
      if (action === 'move' && selected) moveMarker(selected.id, point)
      if (action === 'duplicate' && selected) duplicateAt(selected, point)
      if (action === 'row') reuseRow(point)
    }}>
      {(boundaryDraft ?? savedBoundary) && <LayoutBoundary value={(boundaryDraft ?? savedBoundary)!}
        colour={place.mapColor} handleLimit={14} onChange={boundaryDraft && boundaryTool === 'points' ? setBoundaryDraft : undefined} />}
      {spreadDraft && <LayoutBoundary spread value={{ shape: 'custom', points: spreadDraft }}
        onChange={value => { if (value.shape === 'custom') setSpreadDraft(value.points) }} />}
      {!boundaryDraft && !spreadDraft && <svg className="field-spreads" viewBox="0 0 100 100" preserveAspectRatio="none">
        {markers.map(marker => {
          if (!marker.spread?.length) return null
          const story = plants.find(plant => plant.id === marker.plantId)
          const interactive = !!story && !editing
          return <polygon key={marker.id} data-selected={marker.id === selectedId} data-interactive={interactive}
            points={marker.spread.map(({ x, y }) => `${x},${y}`).join(' ')}
            role={interactive ? 'button' : undefined} tabIndex={interactive ? 0 : undefined}
            aria-label={interactive ? `Open Plant Story for ${markerName(marker)} spread` : undefined}
            onClick={interactive ? () => onOpenPlant(story.id) : undefined}
            onKeyDown={interactive ? event => {
              if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpenPlant(story.id) }
            } : undefined} />
        })}
      </svg>}
      {!markers.length && !strokes.length && !boundaryDraft && !chosenStory && action !== 'draw' && !hoveredDrop && !featureEditing && !place.layoutMapFeatures?.length && <p>{plants.length ? 'Drag a Plant Story here to show where it grows.' : 'Place plants and supports wherever they grow.'}</p>}
      {chosenStory && keyboardPosition && <span aria-hidden="true" className="field-story-aim" style={{ left:keyboardPosition.x+'%', top:keyboardPosition.y+'%' }}>+</span>}
      <svg className="field-drawing" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {(strokePreview ? [...strokes, strokePreview] : strokes).map(stroke => <polyline key={stroke.id}
          points={stroke.points.map(({ x, y }) => `${x},${y}`).join(' ')} fill="none" stroke={stroke.color}
          strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}
      </svg>
      {markers.map(marker => <button type="button" key={marker.id} className="field-marker" disabled={!!spreadDraft} aria-label={markerName(marker)} aria-pressed={grouping ? groupIds.includes(marker.id) : selectedId === marker.id}
        data-footprint={marker.footprint?.shape} data-marker-kind={marker.kind}
        style={{ left: `${preview?.id === marker.id ? preview.x : marker.x}%`, top: `${preview?.id === marker.id ? preview.y : marker.y}%`, ...(marker.footprint && footprintStyle(marker.footprint)), ...(marker.color ? { borderColor: marker.color } : {}) }}
        onClick={() => {
          if (grouping) {
            if (marker.kind === 'plant' && !marker.rowId && !marker.seedBatch) {
              setGroupIds(ids => ids.includes(marker.id) ? ids.filter(id => id !== marker.id) : [...ids, marker.id])
            }
            return
          }
          setSelectedId(marker.id)
          setAction(undefined)
        }}
        onPointerDown={event => {
          if (!editing || grouping || action || !event.isPrimary || event.button !== 0) return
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
        <span style={marker.color ? { color: marker.color, background: '#fffaf0' } : undefined}>{markerName(marker)}{marker.kind === 'orchard' ? ' · Orchard block' : marker.kind === 'forage' ? ' · Forage patch' : ''}</span>
      </button>)}
    </div>
    {selected && !featureEditing && !grouping && !boundaryDraft && !spreadDraft && <div className="field-actions" aria-label={`Selected marker: ${markerName(selected)}`}>
      {selected.seedBatch && <span>Scattered seed batch{selectedPlant?.quantity ? ` · about ${selectedPlant.quantity} seeds` : ''}</span>}
      {selected.kind === 'orchard' && selectedPlant && <span>{selectedPlant.currentQuantity ?? selectedPlant.quantity} trees in this block. To track a tree separately, open the story and choose Separate this planting.</span>}
      {selected.kind === 'plant' && !selectedPlant && <span>Marker only</span>}
      {selectedPlant && <button type="button" className="field-button" onClick={() => onOpenPlant(selectedPlant.id)}>Open Plant Story</button>}
      {selectedPlant && <small>Open the story to edit this plant, add photos or see its history.</small>}
      {selectedPlant && selected.kind === 'plant' && !selected.seedBatch && <div className="field-spread-control"><button type="button" className="field-button" onClick={() => {
        setAction(undefined)
        setSpreadDraft(selected.spread ?? [])
      }}>{selected.spread ? 'Edit spread area' : 'Add spread area'}</button>
        <small>Show where vines, runners or groundcovers extend from the planting spot.</small>
      </div>}
      {editing && <>
        {selected.spread && <button type="button" className="field-button" onClick={() => {
          save(markers.map(marker => marker.id === selected.id ? { ...marker, spread: undefined } : marker))
          setAction(undefined)
        }}>Remove spread area</button>}
        {selectedRow.length > 1 && <details className="field-map-options">
          <summary>Reuse row layout</summary>
          <label className="field-check"><input type="checkbox" checked={copyStories} onChange={event => setCopyStories(event.target.checked)} /> Create new Plant Stories for the copied row</label>
          <button type="button" className="field-button" aria-pressed={action === 'row'} onClick={() => toggleAction('row')}>Choose a spot for the row</button>
        </details>}
        {(selected.kind === 'orchard' || selected.kind === 'forage' || selected.kind === 'plant') && <MapFootprintControls value={selected.footprint}
          drawing={action === 'outline'} onDraw={() => { setOutlineStart(undefined); toggleAction('outline') }}
          onChange={footprint => save(markers.map(marker => marker.id === selected.id ? { ...marker, footprint } : marker))} />}
        {selected.kind === 'plant' && !selectedPlant && <button type="button" className="field-button" onClick={() => {
          const story = createStory(selected.label)
          save(markers.map(marker => marker.id === selected.id ? { ...marker, plantId: story.id } : marker), [story])
          setAction(undefined)
        }}>Create Plant Story</button>}
        {!selected.seedBatch && selected.kind !== 'orchard' && selected.kind !== 'forage' && <button type="button" className="field-button" aria-pressed={action === 'duplicate'} onClick={() => toggleAction('duplicate')}>{selected.kind === 'plant' ? 'Duplicate plant' : 'Duplicate marker'}</button>}
        {(selected.kind === 'building' || selected.kind === 'round') && <label>Feature size <input type="range" min="32" max="96" value={selected.size ?? 48} onChange={event =>
          save(markers.map(marker => marker.id === selected.id ? { ...marker, size: Number(event.target.value) } : marker))} /></label>}
        <label>Selected marker colour <input type="color" value={selected.color ?? '#355840'} onChange={event =>
          save(markers.map(marker => marker.id === selected.id ? { ...marker, color: event.target.value } : marker))} /></label>
        <button type="button" className="field-button" aria-pressed={action === 'move'} onClick={() => toggleAction('move')}>Move marker</button>
        {([['Left', -4, 0], ['Right', 4, 0], ['Up', 0, -4], ['Down', 0, 4]] as const).map(([name, dx, dy]) =>
          <button key={name} type="button" className="field-button" onClick={() => save(markers.map(marker => marker.id === selected.id
            ? { ...marker, x: clamp(marker.x + dx), y: clamp(marker.y + dy) }
            : marker))}>{name}</button>)}
        <button type="button" className="field-button" onClick={removeSelectedMarker}>Remove marker</button>
      </>}
    </div>}
    <p role="status">{notice}</p>
  </section>
}
