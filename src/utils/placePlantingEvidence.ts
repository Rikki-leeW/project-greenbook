import type { GardenData, GrowingPlace, HarvestRecord, PlantStory } from '../types'
import { sameCrop } from '../data/cropIdentity'

const day = (value?: string) => /^\d{4}-\d{2}-\d{2}(?:$|T)/.test(value ?? '') ? value!.slice(0, 10) : undefined
const currentPlace = (story: PlantStory) => story.currentGrowingPlaceId || story.currentGrowingSpaceId

// Count a record only when it can be tied to this place. A crop may have moved
// since it was picked, and moves on the same day don't establish where a harvest came from.
function placeOnDay(story: PlantStory, date?: string): string | undefined {
  const onDay = day(date)
  const movements = story.growingHistory ?? []
  if (movements.length) {
    if (!onDay) {
      const storedHere = currentPlace(story)
      const knownPlaces = new Set([storedHere, ...movements.map(period => period.growingPlaceId),
        ...(story.previousGrowingPlaceIds ?? []), ...(story.previousGrowingSpaceIds ?? [])])
      return storedHere && knownPlaces.size === 1 ? storedHere : undefined
    }
    const possible = movements.filter(period => {
      const start = day(period.startedDate)
      const end = day(period.endedDate)
      return start && start <= onDay && (!period.endedDate || (end && end >= onDay))
    })
    if (!possible.length || possible.some(period => !period.growingPlaceId)) return undefined
    const locations = new Set(possible.map(period => period.growingPlaceId))
    return locations.size === 1 ? possible[0].growingPlaceId : undefined
  }
  if (story.previousGrowingPlaceIds?.length || story.previousGrowingSpaceIds?.length) return undefined
  const started = day(story.plantedOutDate) ?? day(story.plantedDate)
  if (onDay && started && onDay < started) return undefined
  return currentPlace(story)
}

export function harvestBelongsToPlace(harvest: HarvestRecord, placeId: string, stories: ReadonlyMap<string, PlantStory>) {
  if (harvest.growingPlaceId) return harvest.growingPlaceId === placeId
  return !!harvest.plantStoryIds.length && !!day(harvest.date) && harvest.plantStoryIds.every(id => {
    const story = stories.get(id)
    return story && placeOnDay(story, harvest.date) === placeId
  })
}

type LocalHarvest = { names: string[]; harvest: HarvestRecord }
export function plantingEvidenceAt(place: GrowingPlace, garden: GardenData) {
  const stories = new Map(garden.plantStories.map(story => [story.id, story]))
  const recordedStories = garden.plantStories.filter(story => story.status !== 'planned' && (
    currentPlace(story) === place.id ||
    story.previousGrowingPlaceIds?.includes(place.id) ||
    story.previousGrowingSpaceIds?.includes(place.id) ||
    story.growingHistory?.some(period => period.growingPlaceId === place.id)
  ))
  const failed = recordedStories.filter(story => story.status === 'failed' && placeOnDay(story, story.completedAt) === place.id)
  const harvests: LocalHarvest[] = []
  for (const harvest of garden.harvests ?? []) {
    if (!harvestBelongsToPlace(harvest, place.id, stories)) continue
    const linked = harvest.plantStoryIds.map(id => stories.get(id))
    const label = harvest.cropDescription?.trim()
    const names = linked.flatMap(story => story?.plantName ? [story.plantName] : [])
    // A shared harvest across different crops cannot establish which crop
    // produced what. Use its explicit crop when supplied, otherwise only
    // attribute an entry whose linked stories all describe the same crop.
    if (label) harvests.push({ names: [label], harvest })
    else if (names.length === linked.length && names.length && names.every(name => sameCrop(name, names[0]))) {
      harvests.push({ names, harvest })
    }
  }
  return { recordedStories, failed, harvests }
}

const positive = (harvest: HarvestRecord) =>
  (harvest.count ?? 0) > 0 || (harvest.measurementAmount ?? 0) > 0
const explicitZero = (harvest: HarvestRecord) => !positive(harvest) &&
  (harvest.count === 0 || harvest.measurementAmount === 0)
const recent = (a: HarvestRecord, b: HarvestRecord) => (day(b.date) ?? '').localeCompare(day(a.date) ?? '')

export function plantingEvidenceFor(
  names: readonly string[],
  local: ReturnType<typeof plantingEvidenceAt>,
) {
  const matches = (name: string) => names.some(candidate => sameCrop(candidate, name))
  const records = local.harvests.filter(record => record.names.some(matches)).map(record => record.harvest).sort(recent)
  const harvestCount = records.filter(record => !explicitZero(record)).length
  const quantifiedCount = records.filter(positive).length
  const ratedWell = records.filter(record => !explicitZero(record) && ['good', 'excellent'].includes(record.quality ?? '')).length
  const ratedPoorly = records.filter(record => record.quality === 'poor').length
  const empty = records.filter(explicitZero).length
  const failed = local.failed.filter(story => matches(story.plantName)).length
  const recorded = local.recordedStories.some(story => matches(story.plantName))
  // An explicit outcome can help order equally suitable plants, but can't
  // override light, drainage or season. Never reward mere previous presence.
  const rankingBonus = (quantifiedCount || ratedWell) && !failed && !empty && !ratedPoorly ? 2 : 0
  const outcomes: string[] = []
  const details: string[] = []
  if (harvestCount) outcomes.push(harvestCount === 1 ? 'One harvest recorded here.' : harvestCount + ' harvests recorded here.')
  if (empty) outcomes.push(empty === 1 ? 'One entry records nothing gathered.' : empty + ' entries record nothing gathered.')
  if (failed) outcomes.push(failed === 1 ? 'One Plant Story was marked failed here.' : failed + ' Plant Stories were marked failed here.')
  if (ratedPoorly) outcomes.push(ratedPoorly === 1 ? 'One harvest was rated poor.' : ratedPoorly + ' harvests were rated poor.')
  if (ratedWell) details.push(ratedWell === 1 ? 'One harvest was rated good or excellent.' : ratedWell + ' harvests were rated good or excellent.')
  const latest = records.find(positive)
  if (latest) {
    const displayUnit: Record<string, string> = { kilogram:'kg', gram:'g', litre:'L', millilitre:'mL', centimetre:'cm' }
    const unit = latest.measurementUnit === 'other' ? latest.customMeasurementUnitLabel : latest.measurementUnit &&
      (displayUnit[latest.measurementUnit] ?? latest.measurementUnit.replaceAll('-', ' '))
    const amount = (latest.measurementAmount ?? 0) > 0 && unit ? latest.measurementAmount + ' ' + unit :
      (latest.count ?? 0) > 0 ? latest.count + ' gathered' : undefined
    if (amount) details.push('Latest measured harvest: ' + amount + '.')
  }
  if (outcomes.length) details.push('These records don’t establish why this crop did well or poorly.')
  const summary = outcomes.join(' ') || (recorded
    ? 'Recorded growing here, but an outcome here hasn’t been recorded.'
    : 'No local outcome recorded. This suggestion uses growing guidance.')
  return { harvestCount, quantifiedCount, ratedWell, ratedPoorly, empty, failed, recorded, rankingBonus, summary, details }
}
