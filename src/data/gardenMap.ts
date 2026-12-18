import type { GrowingPlace } from '../types'
export type MapPoint = { x: number; y: number }
export type MapGeometry = 'point' | 'line' | 'area'
export const mapFeatureTypes = {
  area: ['Named area or level', 'area', '▧'],
  path: ['Path or track', 'line', '⋯'],
  driveway: ['Driveway', 'line', '↔'],
  'farm-road': ['Farm road or vehicle track', 'line', '≋'],
  fence: ['Fence', 'line', '╫'],
  steps: ['Steps', 'line', '≋'],
  'retaining-wall': ['Retaining wall', 'line', '▤'],
  downhill: ['Downhill direction', 'line', '↘'],
  irrigation: ['Irrigation run', 'line', '≈'],
  'shade-sail': ['Shade sail', 'area', '◒'],
  canopy: ['Tree canopy', 'area', '♣'],
  tree: ['Large tree', 'point', '♣'],
  pool: ['Pool', 'area', '≈'],
  pond: ['Pond', 'area', '≈'],
  'bird-bath': ['Bird bath', 'point', '◉'],
  house: ['House or farmhouse', 'area', '⌂'],
  'granny-flat': ['Granny flat or guesthouse', 'area', '⌂'],
  carport: ['Garage or carport', 'area', '▥'],
  pergola: ['Pergola or gazebo', 'area', '▤'],
  spa: ['Spa or hot tub', 'area', '◉'],
  shed: ['Shed or building', 'area', '⌂'],
  greenhouse: ['Greenhouse landmark', 'area', '⌂'],
  tap: ['Water tap', 'point', '◈'],
  tank: ['Water tank', 'point', '◉'],
  compost: ['Compost bay', 'point', '▤'],
  gate: ['Gate', 'point', 'Π'],
  'animal-run': ['Animal run, pen or yards', 'area', '▥'],
  grazing: ['Grazing paddock', 'area', '▥'],
  'animal-shelter': ['Animal shelter', 'area', '⌂'],
  trough: ['Water trough', 'point', '▱'],
  text: ['Text note', 'point', ''],
  sketch: ['Freehand line', 'line', ''],
  'custom-area': ['Custom area', 'area', ''],
  'custom-line': ['Custom line', 'line', ''],
  'custom-spot': ['Custom marker', 'point', ''],
  landmark: ['Other landmark', 'point', '◇'],
} as const satisfies Record<string, readonly [string, MapGeometry, string]>
export type MapFeatureKind = keyof typeof mapFeatureTypes
export interface GardenMapFeature {
  id: string
  name: string
  kind: MapFeatureKind
  points: MapPoint[]
  areaId?: string
  surfaceId?: string
  notes?: string
  color?: string
  labelPosition?: MapPoint
  canopyPoints?: MapPoint[]
  lineWidth?: number
}
export const mapSurfaceKinds = new Set<GrowingPlace['kind']>(['deck', 'patio', 'balcony', 'courtyard'])
export const mapContainerKinds = new Set<GrowingPlace['kind']>(['pot', 'grow-bag', 'planter-box', 'windowsill'])
export const drawablePlaces = {
  'garden-area': ['Garden Area', 'area'],
  'garden-bed': ['Garden Bed', 'area'],
  'raised-bed': ['Raised Bed', 'area'],
  'pot': ['Pot', 'point'],
  'grow-bag': ['Grow Bag', 'point'],
  'planter-box': ['Planter Box', 'area'],
  'greenhouse': ['Greenhouse', 'area'],
  'cold-frame': ['Cold Frame', 'area'],
  'shade-house': ['Shade House', 'area'],
  'deck': ['Deck', 'area'],
  'patio': ['Patio', 'area'],
  'balcony': ['Balcony', 'area'],
  'courtyard': ['Courtyard', 'area'],
  'grass-area': ['Grass Area', 'area'],
  'retaining-wall': ['Retaining Wall', 'area'],
  'rock-wall': ['Rock Wall', 'area'],
  'orchard': ['Orchard', 'area'],
  'food-forest': ['Food Forest', 'area'],
  'herb-garden': ['Herb Garden', 'area'],
  'flower-garden': ['Flower Garden', 'area'],
  'vine': ['Vine Area', 'area'],
  'compost-area': ['Compost Area', 'area'],
  'nursery-area': ['Nursery Area', 'area'],
  'indoor': ['Indoor', 'area'],
  'windowsill': ['Windowsill', 'point'],
  'other': ['Something Else', 'point'],
} as const satisfies Record<GrowingPlace['kind'], readonly [string, MapGeometry]>
export const growingPlaceKinds = Object.entries(drawablePlaces).map(([value, [label]]) => ({ value: value as GrowingPlace['kind'], label }))
export type DrawablePlace = keyof typeof drawablePlaces
export const minPoints = (g: MapGeometry) => g === 'point' ? 1 : g === 'line' ? 2 : 3
export function usefulDrawing(points: readonly MapPoint[], geometry: MapGeometry) {
  if (points.length < minPoints(geometry) || points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return false
  if (geometry === 'point') return true
  if (geometry === 'line') return points.some(p => Math.hypot(p.x - points[0].x, p.y - points[0].y) >= 1)
  return Math.abs(points.reduce((sum, p, i) => {
    const next = points[(i + 1) % points.length]
    return sum + p.x * next.y - next.x * p.y
  }, 0)) >= 2
}
export function outlineForPlace(points: readonly MapPoint[]) {
  if (!usefulDrawing(points, 'area')) return undefined
  const xs = points.map(p => p.x), ys = points.map(p => p.y)
  const x = Math.min(...xs), y = Math.min(...ys)
  const width = Math.max(...xs) - x, height = Math.max(...ys) - y
  return {
    mapPosition: { x: x + width / 2, y: y + height / 2 },
    mapFootprint: { shape: 'rectangle' as const, width, height, outline: points.map(p => ({ x: (p.x - x) / width * 100, y: (p.y - y) / height * 100 })) },
  }
}
export function propertyAreaId(place: GrowingPlace, places: readonly GrowingPlace[]) {
  const parent = places.find(p => p.id === place.mapParentPlaceId && mapSurfaceKinds.has(p.kind))
  return parent?.mapAreaId ?? place.mapAreaId
}
export function safeMapFeatures(features?: readonly GardenMapFeature[]): GardenMapFeature[] {
  const list: readonly GardenMapFeature[] = Array.isArray(features) ? features : []
  return list.filter(f =>
    f && typeof f.id === 'string' && typeof f.name === 'string' &&
    Object.hasOwn(mapFeatureTypes, f.kind) && Array.isArray(f.points) &&
    f.points.length > 0 && f.points.every((p: MapPoint) => p && Number.isFinite(p.x) && Number.isFinite(p.y)))
}

export function drivewayWidth(feature: GardenMapFeature) {
  return Number.isFinite(feature.lineWidth) ? Math.min(14, Math.max(1, feature.lineWidth!)) : 3
}

export function customMapChoices(features: readonly GardenMapFeature[]) {
  const seen = new Set<string>()
  return features.filter(feature => {
    if (!feature.kind.startsWith('custom-')) return false
    const key = feature.kind + ':' + feature.name.trim().toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function fitCamera(w: number, h: number, cw: number, ch: number) {
  const scale = Math.min(1, w / cw, h / ch)
  return { scale, x: (w - cw * scale) / 2, y: (h - ch * scale) / 2 }
}
