import type { GardenData, GardenEvent, GrowingPlace } from '../types'
import { isCalendarDate } from './recordDate'
import { harvestBelongsToPlace } from './placePlantingEvidence'

export type PlaceHistoryTarget = { kind: 'journal' | 'note' | 'plant' | 'harvest' | 'compost'; id: string }
type HistoryKind = 'Physical move' | 'Journal' | 'Place change' | 'Observation' | 'Garden note' | 'Plant Story' | 'Harvest' | 'Compost'
export type PlaceHistoryEntry = {
  id: string
  date?: string
  approximateDate?: boolean
  kind: HistoryKind
  title: string
  detail?: string
  target?: PlaceHistoryTarget
}

const dateRecorded = (value?: string) => value && isCalendarDate(value) ? value : undefined
const eventHere = (event: GardenEvent, placeId: string) =>
  event.growingPlaceIds?.includes(placeId) || event.fromGrowingPlaceId === placeId || event.toGrowingPlaceId === placeId ||
  event.plantGrowingTransitions?.some(change => change.fromGrowingPlaceId === placeId || change.toGrowingPlaceId === placeId)

export function buildGrowingPlaceHistory(garden: GardenData, place: GrowingPlace): PlaceHistoryEntry[] {
  const entries: PlaceHistoryEntry[] = []
  const placeId = place.id
  const events = (garden.events ?? []).filter(event => eventHere(event, placeId))
  const eventIds = new Set(events.map(event => event.id))
  const plants = new Map((garden.plantStories ?? []).map(plant => [plant.id, plant]))
  const nameFor = (plantId: string) => {
    const plant = plants.get(plantId)
    return plant?.displayName || plant?.plantName
  }
  const newEntries = [...(garden.gardenNotes ?? [])].reverse()

  for (const move of place.physicalMoves ?? []) entries.push({
    id: 'move:' + move.id, kind: 'Physical move', title: 'Moved to ' + move.location, date: dateRecorded(move.date),
  })
  for (const event of events) entries.push({
    id: 'journal:' + event.id, kind: 'Journal', title: event.title?.trim() || 'Journal entry', date: dateRecorded(event.date),
    target: { kind: 'journal', id: event.id },
  })
  for (const note of newEntries) {
    if (!note.relationships?.some(link => link.targetType === 'growing-place' && link.targetId === placeId)) continue
    const photoCount = note.photoUrls?.length ?? 0
    const body = note.body?.trim() || (photoCount ? (photoCount === 1 ? '1 photo' : photoCount + ' photos') : '')
    const title = note.title?.trim() || (body.length > 110 ? body.slice(0, 109).trimEnd() + '…' : body) || 'Untitled note'
    const date = dateRecorded(note.noteDate)
    entries.push({
      id: 'note:' + note.id, kind: note.category === 'Place change' ? 'Place change' : note.kind === 'observation' ? 'Observation' : 'Garden note',
      title, date, approximateDate: Boolean(date && note.observationDateContext),
      target: { kind: 'note', id: note.id },
    })
  }
  for (const harvest of garden.harvests ?? []) {
    if (!harvestBelongsToPlace(harvest, placeId, plants)) continue
    const plantNames = [...new Set((harvest.plantStoryIds ?? []).map(nameFor).filter(Boolean))].join(', ')
    const amount = harvest.measurementAmount === undefined ? undefined : [
      harvest.measurementAmount, harvest.customMeasurementUnitLabel || harvest.measurementUnit?.replaceAll('-', ' '),
    ].filter(part => part !== undefined).join(' ')
    entries.push({
      id: 'harvest:' + harvest.id, kind: 'Harvest', title: harvest.cropDescription?.trim() || plantNames || 'Harvest',
      detail: amount || (harvest.count === undefined ? undefined : 'Count: ' + harvest.count),
      date: dateRecorded(harvest.date), target: { kind: 'harvest', id: harvest.id },
    })
  }
  const compostBatchIds = new Set(garden.compost?.batches.map(batch => batch.id))
  for (const application of garden.compost?.applications ?? []) {
    if (application.bedId !== placeId) continue
    entries.push({
      id: 'compost:' + application.id, kind: 'Compost', title: application.material + ' applied',
      detail: [application.amount, application.note].filter(Boolean).join(' · '),
      date: dateRecorded(application.date),
      target: application.batchId && compostBatchIds.has(application.batchId) ? { kind: 'compost', id: application.batchId } : undefined,
    })
  }
  for (const plant of plants.values()) {
    const title = plant.displayName?.trim() || plant.plantName || 'Plant Story'
    const target: PlaceHistoryTarget = { kind: 'plant', id: plant.id }
    const placements = (plant.growingHistory ?? []).filter(item => item.growingPlaceId === placeId)
    const knownPlacements = placements.filter(item => dateRecorded(item.startedDate))
    for (const placement of knownPlacements) {
      // A linked Journal entry represents the same move or planting event.
      if (placement.gardenEventId && eventIds.has(placement.gardenEventId)) continue
      entries.push({
        id: 'plant-placement:' + plant.id + ':' + placement.id, kind: 'Plant Story', title,
        detail: 'Recorded placement here', date: dateRecorded(placement.startedDate), target,
      })
    }
    const livingHere = (plant.currentGrowingPlaceId ?? plant.currentGrowingSpaceId) === placeId
    const previous = plant.previousGrowingPlaceIds?.includes(placeId) || plant.previousGrowingSpaceIds?.includes(placeId)
    if (!knownPlacements.length && (livingHere || previous || placements.length)) entries.push({
      id: 'plant:' + plant.id, kind: 'Plant Story', title,
      detail: livingHere ? 'Current growing place recorded' : 'Previously recorded here', target,
    })
  }

  return entries.sort((left, right) => (right.date ?? '').localeCompare(left.date ?? ''))
}
