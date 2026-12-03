import type { GardenData, GardenEvent } from '../types'
import { getCanonicalCropKey, getKnownCropKey } from './cropNames'
import { isCalendarDate } from './recordDate'

const observationTypes = new Set(['observation', 'note', 'photo', 'weather', 'treated'])
const symptomGroups = [
  /\b(?:wilt\w*|droop\w*|flopp\w*|limp)\b/i,
  /\b(?:yellow\w*|chlorosis|pale)\b/i,
  /\b(?:flood\w*|water[ -]?log\w*|drown\w*|soggy)\b/i,
  /\b(?:heat[ -]+(?:stress\w*|damage\w*)|heatwave\w*|sun[ -]?scald\w*|scorch\w*)\b/i,
  /\b(?:white[ -]+patch\w*|powder\w*|mildew\w*)\b/i,
  /\b(?:caterpillar\w*|looper\w*|chewed|chewing|holes)\b/i,
]

export function sprigJournalText(event: GardenEvent) {
  return [event.title, event.notes, event.treatmentReason].filter(Boolean).join(' · ')
}

function cropWords(text: string) {
  return new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map(getCanonicalCropKey))
}

export function findSprigJournalCandidates(question: string, garden: GardenData) {
  const signals = symptomGroups.filter(pattern => pattern.test(question))
  const queryWords = cropWords(question)
  const queryText = question.toLowerCase()
  const namedVarieties = garden.plantStories.filter(plant => [plant.displayName, plant.variety].some(name =>
    name && name.trim().length > 3 && name.trim().toLowerCase() !== plant.plantName.trim().toLowerCase() &&
    queryText.includes(name.trim().toLowerCase())))
  const namedPlants = namedVarieties.length ? namedVarieties : garden.plantStories.filter(plant =>
    queryWords.has(getCanonicalCropKey(plant.plantName)))
  const plantIds = new Set(namedPlants.map(plant => plant.id))
  const cropKeys = new Set(namedPlants.map(plant => getCanonicalCropKey(plant.plantName)))
  for (const word of queryWords) {
    const key = getKnownCropKey(word)
    if (key) cropKeys.add(key)
  }
  const focused = signals.length > 0 || /\b(?:similar (?:journal )?(?:entries|notes|observations)|previous observations)\b/i.test(question)
  if (!focused) return undefined

  const entries = garden.events.flatMap(event => {
    if (!isCalendarDate(event.date.slice(0, 10))) return []
    const content = sprigJournalText(event)
    const exact = signals.some(pattern => pattern.test(content))
    if (!exact && !observationTypes.has(event.type) && !event.activityTypes?.some(type => observationTypes.has(type))) return []
    const linked = event.plantStoryIds ?? []
    if (cropKeys.size && !linked.some(id => plantIds.has(id))) {
      const contentWords = cropWords(content)
      if (linked.length > 0 || namedVarieties.length > 0 || ![...cropKeys].some(key => contentWords.has(key))) return []
    }
    return [{ event, exact }]
  }).sort((a, b) => Number(b.exact) - Number(a.exact) || b.event.date.localeCompare(a.event.date))

  return {
    exact: entries.filter(entry => entry.exact).slice(0, 5).map(entry => entry.event),
    candidates: entries.slice(0, 16).map(entry => entry.event),
  }
}
