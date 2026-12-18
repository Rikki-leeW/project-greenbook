import type { PlantStory } from '../types'

export function correctRecordedPlace(plant: PlantStory, entryId: string, replacement?: string): PlantStory | undefined {
  const history = plant.growingHistory ?? []
  const entry = history.find(item => item.id === entryId)
  const current = plant.currentGrowingPlaceId ?? plant.currentGrowingSpaceId
  if (!entry || entry.gardenEventId || (!entry.endedDate && entry.growingPlaceId === current) ||
      entry.growingPlaceId === replacement) return undefined
  const growingHistory = history.map(item => item.id === entryId ? { ...item, growingPlaceId: replacement } : item)
  const oldPlaceStillUsed = current === entry.growingPlaceId || growingHistory.some(item => item.growingPlaceId === entry.growingPlaceId)
  const previous = (plant.previousGrowingPlaceIds ?? []).filter(id => id !== entry.growingPlaceId || oldPlaceStillUsed)
  if (replacement && replacement !== current && !previous.includes(replacement)) previous.push(replacement)
  return { ...plant, growingHistory, previousGrowingPlaceIds: previous }
}
