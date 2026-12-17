import { canonicalCropKey, cropKey } from '../data/cropIdentity'
import { mapSurfaceKinds } from '../data/gardenMap'
import { seedStarting } from '../data/sowingWindows'
import type { GrowingPlace } from '../types'

export type CapacityCrop = { name: string; aliases?: readonly string[] }
export type PlantingMeasurements = { length?: number; width?: number; depth?: number; diameter?: number }
export type CropSpacing = { crop: string; minCm: number; maxCm: number }
export type CapacityEstimate =
  | { count: number; model: 'bed-grid' | 'one-row' | 'round-pot' | 'box'; basis: string; note: string }
  | { count?: undefined; explanation: string }

// The existing sowing chart does not cover seed potatoes. Keep the existing
// potato growing guide's 30–40 cm range as an expressly supported fallback.
const guideSpacing: Record<string, string> = { potato: '30–40' }
const rowCrops = new Set(['peas', 'climbing beans', 'broad beans'])
const variableGround = new Set(['sweet corn', 'cucumber', 'pumpkin', 'squash', 'zucchini', 'watermelon', 'rockmelon'])
const volumeSensitive = new Set(['tomato', 'cauliflower', 'potato'])

export function spacingForCrop(entry: CapacityCrop): CropSpacing | undefined {
  for (const name of [entry.name, ...(entry.aliases ?? [])]) {
    const identity = canonicalCropKey(name)
    const canonical = identity === 'sweetcorn' ? 'sweet corn' : identity
    const exact = cropKey(name)
    const candidates = canonical && canonical !== exact ? [exact, canonical] : [exact]
    for (const crop of candidates) {
      const source = seedStarting[crop]?.[1] ?? guideSpacing[crop]
      const match = source?.match(/^([\d.]+)(?:\s*[-–—]\s*([\d.]+))?$/)
      if (!match) continue
      const minCm = Number(match[1]), maxCm = Number(match[2] ?? match[1])
      if (minCm > 0 && Number.isFinite(maxCm) && maxCm >= minCm) return { crop: canonical ?? crop, minCm, maxCm }
    }
  }
}

export function isSingleGrowingContainer(place: GrowingPlace) {
  return place.kind === 'pot' || place.kind === 'grow-bag' || place.kind === 'planter-box'
}

export function isContainerSurface(place: GrowingPlace) {
  return mapSurfaceKinds.has(place.kind) || place.kind === 'windowsill'
}

const positive = (value?: number): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0
const intervals = (length: number, spacing: number) => Math.floor(length / spacing)

export function capacityFromMeasurements(
  spacing: CropSpacing, measurements: PlantingMeasurements | undefined, placeType: 'bed' | 'container',
): CapacityEstimate {
  const { crop, maxCm: step } = spacing
  const { length, width, depth, diameter } = measurements ?? {}
  const alongOneRow = rowCrops.has(crop)
  if (placeType === 'bed' && variableGround.has(crop)) {
    return { explanation: 'The chart gives plant spacing, but not a reliable whole-bed count for this crop. Check the variety’s row or block spacing and support needs.' }
  }
  if (placeType === 'container' && volumeSensitive.has(crop)) {
    return { explanation: 'Container capacity for this crop depends on the variety and usable soil volume. Use the spacing as a guide and check the seed packet or plant label for container size.' }
  }
  if (placeType === 'container' && (alongOneRow || variableGround.has(crop))) {
    return { explanation: 'Support, row spacing or the variety’s spread can change how many fit in a container. Check those requirements before deciding.' }
  }
  if (placeType === 'container' && !positive(depth)) {
    return { explanation: 'Add usable soil depth and measure the inside opening before estimating what fits in this pot or grow bag.' }
  }
  if (placeType === 'container' && positive(diameter)) {
    // Model mature plants as round spacing cells. Choose the better of a
    // single line through the middle or a centred square grid whose outside
    // plant centres are at least half a spacing from the rim.
    const across = intervals(diameter, step)
    const squareSide = across ? Math.floor((diameter - step) / (Math.SQRT2 * step)) + 1 : 0
    const count = Math.max(across, squareSide ** 2)
    if (!Number.isSafeInteger(count)) return { explanation: 'These measurements are too large for a reliable container estimate.' }
    return {
      count, model: 'round-pot', basis: diameter + ' cm inside diameter, ' + depth + ' cm usable soil depth; about ' + step + ' cm spacing per plant.',
      note: 'Uses an empty, round opening. This estimates surface spacing only, not whether this variety has enough soil depth or volume. Allow extra room if the sides taper.',
    }
  }
  if (!positive(length) || (!positive(width) && !alongOneRow)) {
    return { explanation: placeType === 'container'
      ? 'Add the inside length and width for a rectangular container, or the actual inside diameter for a round one.'
      : 'Add the actual usable length and width of the planting area. The map sketch size isn’t used.' }
  }
  if (placeType === 'bed' && alongOneRow) {
    const count = intervals(length, step)
    if (!Number.isSafeInteger(count)) return { explanation: 'This measurement is too large for a useful estimate.' }
    return {
      count, model: 'one-row', basis: length + ' cm usable length ÷ ' + step + ' cm plant spacing, rounded down.',
      note: 'This is for one empty row along that length, not for the whole bed. Allow room for access and support where needed.',
    }
  }
  if (!positive(width)) return { explanation: 'Add the actual usable width before estimating a full planting area.' }
  const along = intervals(length, step), across = intervals(width, step)
  const count = along * across
  if (!Number.isSafeInteger(count)) return { explanation: 'These measurements are too large for a useful estimate.' }
  return {
    count, model: placeType === 'container' ? 'box' : 'bed-grid',
    basis: length + ' × ' + width + ' cm usable area; ' + along + ' × ' + across + ' positions at ' + step + ' cm spacing.',
    note: placeType === 'container'
      ? 'Assumes an empty rectangular opening. Usable soil depth: ' + depth + ' cm. Check soil volume, depth and any taper before planting.'
      : 'Assumes an empty rectangular patch with the wider plant spacing in both directions. Keep any extra row spacing and subtract paths and plants already there.',
  }
}
