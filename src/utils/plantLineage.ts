import type {
  GardenData,
  PlantStory,
  PlantStoryLineageAllocation,
  PlantStoryLineageEvent,
} from '../types'

export interface PlantStorySplitAllocationInput {
  quantity: number
  outcome: 'plant-story' | 'failed'
  displayName?: string
  growingPlaceId?: string
  growingSetupIds?: string[]
  notes?: string
}

export interface PlantStorySplitRequest {
  sourcePlantStoryId: string
  date: string
  notes?: string
  allocations: PlantStorySplitAllocationInput[]
}

export interface PlantStorySplitResult {
  gardenData: GardenData
  lineageEvent: PlantStoryLineageEvent
  descendants: PlantStory[]
}

export interface PlantLineageEvidenceLink {
  plantStoryId: string
  inherited: boolean
  untilDate?: string
}

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}

function unique(values: Array<string | undefined>): string[] {
  return Array.from(new Set(values.filter((value): value is string => Boolean(value))))
}

export function getPlantCurrentQuantity(plant: PlantStory): number {
  return plant.currentQuantity ?? plant.quantity ?? 1
}

export function getPlantLineageEvent(
  gardenData: GardenData,
  eventId: string | undefined,
): PlantStoryLineageEvent | undefined {
  if (!eventId) return undefined

  return (gardenData.plantStoryLineageEvents ?? []).find(
    event => event.id === eventId,
  )
}

export function getPlantLineageEvidenceLinks(
  gardenData: GardenData,
  plantStoryId: string,
): PlantLineageEvidenceLink[] {
  const links: PlantLineageEvidenceLink[] = []
  const visited = new Set<string>()
  let current = gardenData.plantStories.find(plant => plant.id === plantStoryId)
  let inherited = false
  let untilDate: string | undefined

  while (current && !visited.has(current.id)) {
    visited.add(current.id)
    links.push({
      plantStoryId: current.id,
      inherited,
      untilDate,
    })

    if (!current.parentPlantStoryId) break

    const split = getPlantLineageEvent(
      gardenData,
      current.createdByLineageEventId,
    )

    untilDate = split?.date ?? current.plantedDate
    inherited = true
    current = gardenData.plantStories.find(
      plant => plant.id === current?.parentPlantStoryId,
    )
  }

  return links
}

export function recordBelongsToPlantLineage(
  recordPlantStoryIds: string[],
  recordDate: string | undefined,
  evidenceLinks: PlantLineageEvidenceLink[],
): boolean {
  return evidenceLinks.some(link => {
    if (!recordPlantStoryIds.includes(link.plantStoryId)) return false
    if (!link.untilDate || !recordDate) return true
    return recordDate.slice(0, 10) <= link.untilDate.slice(0, 10)
  })
}

export function getPlantLineageFamily(
  gardenData: GardenData,
  plantStoryId: string,
): PlantStory[] {
  const familyIds = new Set<string>([plantStoryId])
  let changed = true

  while (changed) {
    changed = false

    gardenData.plantStories.forEach(plant => {
      if (
        familyIds.has(plant.id) ||
        (plant.parentPlantStoryId && familyIds.has(plant.parentPlantStoryId)) ||
        (plant.parentPlantStoryId && familyIds.has(plant.id))
      ) {
        if (!familyIds.has(plant.id)) {
          familyIds.add(plant.id)
          changed = true
        }

        if (plant.parentPlantStoryId && !familyIds.has(plant.parentPlantStoryId)) {
          familyIds.add(plant.parentPlantStoryId)
          changed = true
        }
      }
    })
  }

  return gardenData.plantStories.filter(plant => familyIds.has(plant.id))
}

export function getPlantDescendants(
  gardenData: GardenData,
  plantStoryId: string,
): PlantStory[] {
  const descendantIds = new Set<string>()
  let frontier = [plantStoryId]

  while (frontier.length > 0) {
    const next = gardenData.plantStories.filter(
      plant => plant.parentPlantStoryId && frontier.includes(plant.parentPlantStoryId),
    )

    frontier = next
      .filter(plant => !descendantIds.has(plant.id))
      .map(plant => {
        descendantIds.add(plant.id)
        return plant.id
      })
  }

  return gardenData.plantStories.filter(plant => descendantIds.has(plant.id))
}

export function splitPlantStory(
  gardenData: GardenData,
  request: PlantStorySplitRequest,
): PlantStorySplitResult {
  const source = gardenData.plantStories.find(
    plant => plant.id === request.sourcePlantStoryId,
  )

  if (!source) throw new Error('The source Plant Story could not be found.')
  if (source.status === 'finished' || source.status === 'failed') {
    throw new Error('A completed Plant Story cannot be split.')
  }

  const quantityBefore = getPlantCurrentQuantity(source)
  const allocations = request.allocations.filter(allocation => allocation.quantity > 0)
  const allocatedQuantity = allocations.reduce(
    (total, allocation) => total + allocation.quantity,
    0,
  )

  if (!Number.isInteger(quantityBefore) || quantityBefore < 1) {
    throw new Error('This Plant Story needs a whole-number current quantity before it can be split.')
  }

  if (allocations.length < 2) {
    throw new Error('Add at least two allocations so Sprig knows how the batch divided.')
  }

  if (
    allocations.some(
      allocation => !Number.isInteger(allocation.quantity) || allocation.quantity < 1,
    )
  ) {
    throw new Error('Every allocation needs a whole-number quantity of at least one.')
  }

  if (allocatedQuantity !== quantityBefore) {
    throw new Error(
      `The allocations total ${allocatedQuantity}, but this story currently tracks ${quantityBefore}.`,
    )
  }

  const livingAllocations = allocations.filter(
    allocation => allocation.outcome === 'plant-story',
  )

  if (livingAllocations.length === 0) {
    throw new Error('Keep at least one living allocation as a Plant Story.')
  }

  if (
    livingAllocations.some(allocation => !allocation.displayName?.trim())
  ) {
    throw new Error('Give every living allocation a Plant Story name.')
  }

  const now = new Date().toISOString()
  const lineageEventId = newId('plant-lineage')
  const descendants: PlantStory[] = []
  const savedAllocations: PlantStoryLineageAllocation[] = allocations.map(
    allocation => {
      const allocationId = newId('plant-allocation')

      if (allocation.outcome === 'failed') {
        return {
          id: allocationId,
          quantity: allocation.quantity,
          outcome: 'failed',
          label: 'Did not make it',
          notes: allocation.notes?.trim() || undefined,
        }
      }

      const descendantId = newId('plant')
      const growingSetupIds = allocation.growingSetupIds?.filter(Boolean) ?? []
      const currentGrowingSetupId = growingSetupIds[0]
      const growingPlaceId = allocation.growingPlaceId || source.currentGrowingPlaceId

      descendants.push({
        ...source,
        id: descendantId,
        displayName: allocation.displayName!.trim(),
        personality: 'A shared beginning, now growing its own story',
        isFavourite: false,
        isArchived: false,
        archivedAt: undefined,
        completedAt: undefined,
        updatedAt: now,
        quantity: allocation.quantity,
        currentQuantity: allocation.quantity,
        parentPlantStoryId: source.id,
        createdByLineageEventId: lineageEventId,
        status: 'growing',
        plantedOutDate: source.plantedOutDate,
        enteredDate: request.date,
        currentGrowingPlaceId: growingPlaceId,
        previousGrowingPlaceIds: unique([
          ...(source.previousGrowingPlaceIds ?? []),
          source.currentGrowingPlaceId,
        ]),
        currentGrowingSetupId:
          currentGrowingSetupId ?? source.currentGrowingSetupId,
        currentGrowingSetupIds:
          growingSetupIds.length > 0
            ? growingSetupIds
            : source.currentGrowingSetupIds,
        previousGrowingSetupIds: unique([
          ...(source.previousGrowingSetupIds ?? []),
          source.currentGrowingSetupId,
        ]),
        previousGrowingSetupIdsV2: unique([
          ...(source.previousGrowingSetupIdsV2 ?? []),
          ...(source.currentGrowingSetupIds ?? []),
        ]),
        growingHistory: [
          {
            id: newId('growing-history'),
            startedDate: request.date,
            growingPlaceId,
            growingSetupId: currentGrowingSetupId,
            growingSetupIds:
              growingSetupIds.length > 0
                ? growingSetupIds
                : source.currentGrowingSetupIds,
            notes: 'This Plant Story began when its shared planting was separated.',
          },
        ],
        notes: allocation.notes?.trim() || undefined,
        photoUrls: undefined,
        photoDates: undefined,
        photoMetadata: undefined,
      })

      return {
        id: allocationId,
        quantity: allocation.quantity,
        outcome: 'plant-story',
        descendantPlantStoryId: descendantId,
        label: allocation.displayName!.trim(),
        growingPlaceId,
        growingSetupIds:
          growingSetupIds.length > 0
            ? growingSetupIds
            : source.currentGrowingSetupIds,
        notes: allocation.notes?.trim() || undefined,
      }
    },
  )

  const lineageEvent: PlantStoryLineageEvent = {
    id: lineageEventId,
    kind: 'split',
    sourcePlantStoryId: source.id,
    date: request.date,
    quantityBefore,
    quantityAfter: descendants.reduce(
      (total, descendant) => total + getPlantCurrentQuantity(descendant),
      0,
    ),
    allocations: savedAllocations,
    notes: request.notes?.trim() || undefined,
    createdAt: now,
  }

  const closedSource: PlantStory = {
    ...source,
    currentQuantity: 0,
    status: 'finished',
    completedAt: request.date,
    updatedAt: now,
  }

  return {
    gardenData: {
      ...gardenData,
      plantStories: [
        ...gardenData.plantStories.map(plant =>
          plant.id === source.id ? closedSource : plant,
        ),
        ...descendants,
      ],
      plantStoryLineageEvents: [
        ...(gardenData.plantStoryLineageEvents ?? []),
        lineageEvent,
      ],
    },
    lineageEvent,
    descendants,
  }
}
