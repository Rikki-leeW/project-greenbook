import type { GrowingPlace, LayoutBoundary, MapFootprint } from '../types'

type BoundaryFields = Pick<GrowingPlace, 'mapFootprint' | 'layoutBoundary'>
const defaultSize = { width: 28, height: 22 }
const triangle = [{ x: 50, y: 5 }, { x: 95, y: 94 }, { x: 5, y: 94 }]

function footprintFromLayout(boundary: LayoutBoundary, existing?: MapFootprint): MapFootprint {
  const size = existing ?? defaultSize
  const equalSides = boundary.shape === 'circle' || boundary.shape === 'square'
  const side = Math.min(size.width, size.height)
  const points = boundary.shape === 'triangle' ? triangle : boundary.shape === 'custom' ? boundary.points : undefined
  return {
    shape: boundary.shape === 'circle' ? 'round' : 'rectangle',
    width: equalSides ? side : size.width,
    height: equalSides ? side : size.height,
    ...(points ? { outline: points.map(point => ({ ...point })) } : {}),
  }
}

function layoutFromFootprint(footprint: MapFootprint): LayoutBoundary {
  if (footprint.outline?.length && footprint.outline.length >= 3) {
    return { shape: 'custom', points: footprint.outline.map(point => ({ ...point })) }
  }
  if (footprint.shape === 'round') {
    if (footprint.width === footprint.height) return { shape: 'circle' }
    const diameter = Math.max(footprint.width, footprint.height)
    return diameter > 0 ? { shape: 'custom', points: Array.from({ length: 32 }, (_, index) => {
      const angle = index / 32 * 2 * Math.PI
      return { x: 50 + 46 * footprint.width / diameter * Math.cos(angle), y: 50 + 46 * footprint.height / diameter * Math.sin(angle) }
    }) } : { shape: 'circle' }
  }
  return { shape: footprint.width === footprint.height ? 'square' : 'rectangle' }
}

// Historic records can contain different outlines for the two views. Use the
// local view's version first, and do not persist a conversion just by viewing.
export function boundaryForMap(place: GrowingPlace): MapFootprint | undefined {
  return place.mapFootprint ?? (place.layoutBoundary && footprintFromLayout(place.layoutBoundary))
}

export function boundaryForLayout(place: GrowingPlace): LayoutBoundary | undefined {
  return place.layoutBoundary ?? (place.mapFootprint && layoutFromFootprint(place.mapFootprint))
}

export function mapBoundaryPatch(mapFootprint?: MapFootprint): BoundaryFields {
  return { mapFootprint, layoutBoundary: mapFootprint && layoutFromFootprint(mapFootprint) }
}

export function layoutBoundaryPatch(place: GrowingPlace, layoutBoundary: LayoutBoundary): BoundaryFields {
  return { layoutBoundary, mapFootprint: footprintFromLayout(layoutBoundary, place.mapFootprint) }
}
