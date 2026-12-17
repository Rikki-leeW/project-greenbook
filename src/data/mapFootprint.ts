import type { MapFootprint } from '../types'

export const defaultFootprint: MapFootprint = { shape: 'rectangle', width: 28, height: 22 }

export function footprintStyle(footprint: MapFootprint) {
  return { width: `${footprint.width}%`, height: `${footprint.height}%` }
}

type Point = { x: number; y: number }

export function areaFromCorners(first: Point, second: Point, shape: MapFootprint['shape']) {
  return {
    position: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
    footprint: {
      shape,
      width: Math.min(90, Math.max(10, Math.abs(first.x - second.x))),
      height: Math.min(90, Math.max(10, Math.abs(first.y - second.y))),
    },
  }
}
