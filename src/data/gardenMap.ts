import type { GrowingPlace } from '../types'
export type MapPoint = { x: number; y: number }
export type MapGeometry = 'point' | 'line' | 'area'
export const mapFeatureTypes = {
  area: ['Named area or level', 'area', '▧'],
  path: ['Path or track', 'line', '⋯'],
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
  landmark: ['Other landmark', 'point', '◇'],
} as const satisfies Record<string, readonly [string, MapGeometry, string]>
export type MapFeatureKind = keyof typeof mapFeatureTypes
export interface GardenMapFeature {
  id: string
  name: string
  kind: MapFeatureKind
  points: MapPoint[]
  areaId?: string
  notes?: string
}
export const mapSurfaceKinds = new Set<GrowingPlace['kind']>(['deck', 'patio', 'balcony', 'courtyard'])
export const mapContainerKinds = new Set<GrowingPlace['kind']>(['pot', 'grow-bag', 'planter-box', 'windowsill'])
export const drawablePlaces = {
  'garden-bed': ['Ground bed', 'area'], 'raised-bed': ['Raised bed', 'area'], pot: ['Pot', 'point'],
  'grow-bag': ['Grow bag', 'point'], deck: ['Deck', 'area'], patio: ['Patio', 'area'],
  orchard: ['Orchard', 'area'], 'nursery-area': ['Nursery area', 'area'],
} as const satisfies Partial<Record<GrowingPlace['kind'], readonly [string, MapGeometry]>>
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

export function fitCamera(w: number, h: number, cw: number, ch: number) {
  const scale = Math.min(1, w / cw, h / ch)
  return { scale, x: (w - cw * scale) / 2, y: (h - ch * scale) / 2 }
}
