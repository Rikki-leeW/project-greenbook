import type { GardenData, GardenInvestigation, KnowledgeRelationship, PlantStory } from '../types'
import { getCanonicalCropKey, getCropCategoryLabel } from './cropNames'
import { getPlantLineageEvidenceLinks } from './plantLineage'
import { getPlantDisplayName } from './plantDisplayName'
import { weatherRelationshipOptions } from './weatherEvidence'

export interface InvestigationSource extends KnowledgeRelationship {
  label: string
  group: string
  date?: string
  detail?: string
}

export function investigationSourceKey(source: KnowledgeRelationship): string {
  return `${source.targetType}:${source.targetId}`
}

export function getInvestigationSources(garden: GardenData): InvestigationSource[] {
  return [
    ...garden.plantStories.map(plant => ({
      targetType: 'plant-story' as const, targetId: plant.id, group: 'Plant Stories',
      label: getPlantDisplayName(plant), detail: plant.notes,
    })),
    ...garden.events.map(event => ({
      targetType: 'garden-event' as const, targetId: event.id, group: 'Journal',
      label: event.title, date: event.date, detail: event.notes,
    })),
    ...garden.harvests.map(harvest => ({
      targetType: 'harvest' as const, targetId: harvest.id, group: 'Harvests',
      label: [harvest.cropDescription || (harvest.harvestType ? `${harvest.harvestType[0].toUpperCase()}${harvest.harvestType.slice(1)} harvest` : 'Harvest'),
        harvest.quality ? `${harvest.quality} quality` : undefined].filter(Boolean).join(' · '),
      date: harvest.date, detail: harvest.notes,
    })),
    ...(garden.gardenNotes ?? []).map(note => ({
      targetType: 'garden-note' as const, targetId: note.id, group: 'Garden Notes',
      label: note.title?.trim() || note.body.trim().slice(0, 65) || 'Garden Note',
      date: note.noteDate, detail: note.body,
    })),
    ...garden.growingPlaces.map(place => ({
      targetType: 'growing-place' as const, targetId: place.id, group: 'Growing Places', label: place.name,
    })),
    ...garden.growingSetups.map(setup => ({
      targetType: 'growing-setup' as const, targetId: setup.id, group: 'Growing Recipes & Setups', label: setup.name,
    })),
    ...garden.products.map(product => ({
      targetType: 'product' as const, targetId: product.id, group: 'Products', label: product.name,
    })),
    ...(garden.gardenTrials ?? []).map(trial => ({
      targetType: 'garden-trial' as const, targetId: trial.id, group: 'Garden Trials',
      label: trial.title, date: trial.startDate,
    })),
    ...garden.savedComparisons.map(comparison => ({
      targetType: 'comparison' as const, targetId: comparison.id, group: 'Comparisons', label: comparison.name,
    })),
    ...weatherRelationshipOptions(garden),
  ]
}

function day(value?: string): string | undefined {
  const date = value?.slice(0, 10)
  return date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined
}

function growingContext(plant: PlantStory, date: string | undefined) {
  if (!date) {
    return {
      placeId: plant.currentGrowingPlaceId,
      setupIds: plant.currentGrowingSetupIds ?? (plant.currentGrowingSetupId ? [plant.currentGrowingSetupId] : []),
      basis: 'current' as const,
    }
  }

  const entry = (plant.growingHistory ?? [])
    .filter(item => {
      const start = day(item.startedDate)
      const end = day(item.endedDate)
      return start && start <= date && (!end || end >= date)
    })
    .sort((a, b) => b.startedDate.localeCompare(a.startedDate))[0]

  return {
    placeId: entry?.growingPlaceId,
    setupIds: entry?.growingSetupIds ?? (entry?.growingSetupId ? [entry.growingSetupId] : []),
    basis: entry ? 'at-date' as const : 'unknown' as const,
  }
}

type Outcome = 'harvest' | 'shared-harvest' | 'failed' | 'split' | 'in-progress' | 'unknown'

interface ComparedPlant {
  id: string
  label: string
  crop: string
  outcome: Outcome
  outcomeDate?: string
  context: ReturnType<typeof growingContext>
}

export interface InvestigationTimelineItem extends InvestigationSource {
  links: Array<{ plantStoryId: string; inherited: boolean }>
  context: InvestigationSource[]
}

const OUTCOMES: Record<Outcome, string> = {
  harvest: 'Harvest recorded',
  'shared-harvest': 'Harvest recorded jointly',
  failed: 'Failure recorded',
  split: 'Shared history ended at a split',
  'in-progress': 'Still growing or harvesting',
  unknown: 'Outcome unknown',
}

export function getInvestigationOutcomeLabel(outcome: Outcome): string {
  return OUTCOMES[outcome]
}

export function compareInvestigationPlants(
  garden: GardenData,
  plantStoryIds: readonly string[],
  sources: readonly InvestigationSource[] = getInvestigationSources(garden),
) {
  const selectedIds = new Set(plantStoryIds)
  const selected = garden.plantStories.filter(plant => selectedIds.has(plant.id))
  const bySource = new Map(sources.map(source => [investigationSourceKey(source), source]))
  const timeline = new Map<string, InvestigationTimelineItem>()
  const splitDates = new Map((garden.plantStoryLineageEvents ?? []).map(event => [event.sourcePlantStoryId, day(event.date)]))

  const records = [
    ...garden.events.map(event => ({
      type: 'garden-event', id: event.id, date: day(event.date),
      plantIds: event.plantStoryIds, context: [
        ...(event.productIds ?? []).map(id => `product:${id}`),
        ...(event.growingPlaceIds ?? []).map(id => `growing-place:${id}`),
      ],
    })),
    ...garden.harvests.map(harvest => ({
      type: 'harvest', id: harvest.id, date: day(harvest.date), plantIds: harvest.plantStoryIds, context: [],
    })),
    ...(garden.gardenNotes ?? []).map(note => {
      const links = note.relationships ?? []
      return {
        type: 'garden-note', id: note.id, date: day(note.noteDate),
        plantIds: links.filter(link => link.targetType === 'plant-story').map(link => link.targetId),
        context: links.filter(link => link.targetType !== 'plant-story').map(investigationSourceKey),
      }
    }),
  ]

  const plants: ComparedPlant[] = selected.map(plant => {
    const lineage = getPlantLineageEvidenceLinks(garden, plant.id)
    const splitDate = splitDates.get(plant.id)
    let ownHarvestDate: string | undefined
    let sharedHarvestDate: string | undefined
    let hasOwnHarvest = false
    let hasSharedHarvest = false

    for (const record of records) {
      const link = lineage.find(candidate => record.plantIds.includes(candidate.plantStoryId) &&
        (!candidate.inherited || Boolean(candidate.untilDate && record.date && record.date <= candidate.untilDate)))
      if (!link) continue
      if (!link.inherited && record.type === 'harvest') {
        if (new Set(record.plantIds).size === 1) {
          hasOwnHarvest = true
          if (record.date && (!ownHarvestDate || record.date > ownHarvestDate)) ownHarvestDate = record.date
        } else {
          hasSharedHarvest = true
          if (record.date && (!sharedHarvestDate || record.date > sharedHarvestDate)) sharedHarvestDate = record.date
        }
      }
      const key = `${record.type}:${record.id}`
      const source = bySource.get(key)
      if (!source) continue
      const plantLink = { plantStoryId: plant.id, inherited: link.inherited }
      const existing = timeline.get(key)
      if (existing) {
        existing.links.push(plantLink)
      } else {
        const context = record.context.flatMap(id => {
          const item = bySource.get(id)
          return item ? [item] : []
        })
        timeline.set(key, { ...source, date: record.date, links: [plantLink], context })
      }
    }

    let outcome: Outcome = 'unknown'
    let outcomeDate: string | undefined
    if (splitDates.has(plant.id)) {
      outcome = 'split'
      outcomeDate = splitDate
    } else if (plant.status === 'failed') {
      outcome = 'failed'
      outcomeDate = day(plant.completedAt)
    } else if (hasOwnHarvest || hasSharedHarvest) {
      outcome = hasOwnHarvest ? 'harvest' : 'shared-harvest'
      outcomeDate = hasOwnHarvest ? ownHarvestDate : sharedHarvestDate
    } else if (plant.status === 'growing' || plant.status === 'harvesting') {
      outcome = 'in-progress'
    } else {
      outcomeDate = day(plant.completedAt)
    }

    return {
      id: plant.id, label: getPlantDisplayName(plant), crop: getCropCategoryLabel(plant.plantName),
      outcome, outcomeDate,
      context: outcomeDate || outcome === 'in-progress' ? growingContext(plant, outcomeDate) :
        { placeId: undefined, setupIds: [], basis: 'unknown' },
    }
  })

  return {
    plants,
    timeline: Array.from(timeline.values()).sort((a, b) =>
      (b.date ?? '').localeCompare(a.date ?? '') || a.label.localeCompare(b.label)),
  }
}

const SIGNALS = [
  { key: 'regrowth', label: 'Regrowth', words: /\b(regrow\w*|regenerat\w*|basal shoots?|new shoots?)\b/i },
  { key: 'delay', label: 'Delayed development', words: /\b(delayed|slow to (?:head|mature|flower)|slowly developing|still no heads?)\b/i },
  { key: 'unusual-growth', label: 'Unusual growth', words: /\b(malform\w*|unusual (?:growth|branching)|distorted heads?)\b/i },
  { key: 'tip-damage', label: 'Growing-tip damage', words: /\b(tip dieback|growing tips? (?:died|dead|deaths?)|dead growing tips?)\b/i },
  { key: 'dry-media', label: 'Dry growing media', words: /\b(hydrophobic|dried out|dry growing media|dry grow bags?)\b/i },
]

export interface InvestigationSuggestion {
  key: string
  title: string
  question: string
  sources: InvestigationSource[]
  plantStoryIds: string[]
}

export function getInvestigationSuggestions(
  garden: GardenData,
  sources: readonly InvestigationSource[] = getInvestigationSources(garden),
): InvestigationSuggestion[] {
  const recorded = new Set((garden.gardenInvestigations ?? []).map(item => item.suggestedSignalKey))
  const plants = new Map(garden.plantStories.map(plant => [plant.id, plant]))
  const roots = new Map<string, string>()
  const byId = new Map(sources.map(source => [investigationSourceKey(source), source]))
  const entries = [
    ...garden.events.map(event => ({
      key: `garden-event:${event.id}`, ids: event.plantStoryIds, text: [event.title, event.notes, event.treatmentReason].join(' '),
    })),
    ...(garden.gardenNotes ?? []).filter(note => note.kind === 'observation').map(note => ({
      key: `garden-note:${note.id}`,
      ids: (note.relationships ?? []).filter(link => link.targetType === 'plant-story').map(link => link.targetId),
      text: [note.title, note.body].join(' '),
    })),
  ]

  return SIGNALS.flatMap(signal => {
    const matches = entries.filter(entry => entry.ids.some(id => plants.has(id)) && signal.words.test(entry.text))
    const ids = Array.from(new Set(matches.flatMap(entry => entry.ids))).filter(id => plants.has(id))
    const rootsByRecord = matches.map(entry => new Set(entry.ids.filter(id => plants.has(id)).map(id => {
      if (!roots.has(id)) roots.set(id, getPlantLineageEvidenceLinks(garden, id).at(-1)?.plantStoryId ?? id)
      return roots.get(id)
    })))
    // Two distinct sources must mention plants from separate starting histories. One
    // shared batch or one garden-wide entry cannot by itself establish recurrence.
    const independent = rootsByRecord.some((group, index) => rootsByRecord.slice(index + 1).some(other =>
      Array.from(group).some(root => Array.from(other).some(otherRoot => root !== otherRoot))))
    const key = JSON.stringify([signal.key, ...matches.map(match => match.key).sort()])
    if (!independent || recorded.has(key)) return []
    const matchingSources = matches.flatMap(match => {
      const source = byId.get(match.key)
      return source ? [source] : []
    })
    const crops = new Set(ids.flatMap(id => {
      const plant = plants.get(id)
      return plant ? [getCanonicalCropKey(plant.plantName)] : []
    }))
    return [{
      key, title: `${signal.label} mentioned ${crops.size > 1 ? 'across crops' : 'in separate plantings'}`,
      question: `What was recorded around the mentions of ${signal.label.toLowerCase()}?`,
      sources: matchingSources, plantStoryIds: ids,
    }]
  })
}

export function getInvestigationTrialLinks(investigation: GardenInvestigation): KnowledgeRelationship[] {
  const links: KnowledgeRelationship[] = [
    { targetType: 'investigation', targetId: investigation.id, label: investigation.title },
    ...investigation.evidence.map(item => item.source),
    ...investigation.plantStoryIds.map(id => ({ targetType: 'plant-story' as const, targetId: id })),
  ]
  return Array.from(new Map(links.map(link => [investigationSourceKey(link), link])).values())
}
