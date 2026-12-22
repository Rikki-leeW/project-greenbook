import { canonicalCropKey, cropIdentityOptions, cropKey } from '../data/cropIdentity'
import type { GardenData, GalleryPhoto, HarvestRecord } from '../types'
import type { SprigInsight } from './sprigInsights'
import { dueWateringChecks, isWateringCheck } from './wateringChecks'
import { getPlantDisplayName } from './plantDisplayName'

const DAY_MS = 86400000
const TIP_DAYS = 90
const DISCOVERY_DAYS = 60
const usableDate = (date?: string) => {
  const time = date ? Date.parse(date) : NaN
  return Number.isFinite(time) ? time : undefined
}
const newest = (a?: string, b?: string) => usableDate(a) ?? usableDate(b) ?? 0

type Quantity = { amount: number; unit: 'weight' | 'volume' | 'count'; display: string }
const measurementUnits = {
  gram: ['weight', 1, 'g'], kilogram: ['weight', 1000, 'kg'],
  millilitre: ['volume', 1, 'mL'], litre: ['volume', 1000, 'L'],
} as const
const nice = (n: number) => n.toLocaleString('en-AU', { maximumFractionDigits: 3 })

function quantity(record: HarvestRecord): Quantity | undefined {
  const value = record.measurementAmount
  const unit = record.measurementUnit
  if (value !== undefined && Number.isFinite(value) && value > 0 && unit && Object.hasOwn(measurementUnits, unit)) {
    const [kind, factor, label] = measurementUnits[unit as keyof typeof measurementUnits]
    return { amount: value * factor, unit: kind, display: nice(value) + ' ' + label }
  }
  const count = record.count
  if (count !== undefined && Number.isInteger(count) && count > 0) return { amount: count, unit: 'count', display: nice(count) + ' picked' }
}

function harvestCrop(label: string) {
  const core = label.replace(/^(volunteer|accidental|self[- ]sown)\s+/i, '')
  if (cropIdentityOptions(core).length > 1) return undefined
  return (canonicalCropKey(core) ?? cropKey(core)) || undefined
}

const explicitlyVolunteer = (record: HarvestRecord) =>
  /^(volunteer|accidental|self[- ]sown)\b/i.test(record.cropDescription?.trim() ?? '')

type Candidate = { record: HarvestRecord; crop: string; name: string; quantities: Quantity; stamp: number; day: number; storyId?: string }
export type SprigDiscovery = { insight: SprigInsight; first: Candidate; second: Candidate; line: string }

export function getSprigDiscovery(data: Pick<GardenData, 'plantStories' | 'harvests'>, alreadySeen: ReadonlySet<string>, now = Date.now()): SprigDiscovery | undefined {
  const stories = new Map(data.plantStories.map(story => [story.id, story]))
  const recent: Candidate[] = []
  for (const record of data.harvests) {
    if (record.plantStoryIds.length > 1 || record.harvestType === 'secondary' || record.quality === 'poor') continue
    const storyId = record.plantStoryIds[0]
    const story = storyId ? stories.get(storyId) : undefined
    const label = story?.plantName.trim() || record.cropDescription?.trim() || ''
    const name = story?.variety?.trim() ? label + ' · ' + story.variety.trim() : label
    const crop = harvestCrop(label)
    const quantities = quantity(record)
    const day = usableDate(record.date)
    const stamp = newest(record.createdAt, record.date)
    if (!crop || !quantities || day === undefined || day > now + DAY_MS || stamp > now || now - stamp > 365 * DAY_MS) continue
    recent.push({ record, crop, name, quantities, stamp, day, storyId })
  }
  recent.sort((a, b) => b.stamp - a.stamp)
  const byComparable = new Map<string, Candidate[]>()
  for (const item of recent) {
    const key = item.crop + '\0' + item.quantities.unit
    const group = byComparable.get(key) ?? []
    group.push(item)
    byComparable.set(key, group)
  }
  for (const first of recent) {
    if (now - first.stamp > DISCOVERY_DAYS * DAY_MS) break
    const group = byComparable.get(first.crop + '\0' + first.quantities.unit) ?? []
    for (const second of group) {
      if (first.record.id === second.record.id || first.stamp < second.stamp || Math.abs(first.day - second.day) > 365 * DAY_MS) continue
      if (first.storyId && first.storyId === second.storyId) continue
      // Do not treat two unlinked notes with identical wording as two clearly different batches.
      if (!first.storyId && !second.storyId && cropKey(first.name) === cropKey(second.name)
          && first.record.growingPlaceId === second.record.growingPlaceId) continue
      const volumes = [first.quantities.amount, second.quantities.amount]
      if (Math.abs(volumes[0] - volumes[1]) / Math.max(...volumes) < 0.1) continue
      const id = 'sprig-harvest-moment:' + JSON.stringify([first.record.id, second.record.id].sort())
      if (alreadySeen.has(id)) continue
      const volunteer = [first, second].find(item => explicitlyVolunteer(item.record))
      const other = volunteer === first ? second : first
      const line = volunteer && !explicitlyVolunteer(other.record)
        ? 'Hang on… how did your volunteer ' + first.crop + ' harvest compare with the other one?'
        : 'Look, two ' + first.crop + ' harvests came in at different amounts. Shall we compare?'
      const evidence = [first, second].map(item => ({
        recordType: 'harvest' as const, recordId: item.record.id, label: item.name,
        detail: item.quantities.display + ' · ' + item.record.date,
      }))
      return { first, second, line, insight: {
        id, family: 'comparison', eyebrow: 'Harvest comparison', title: 'Two ' + first.crop + ' harvest records',
        message: line, strength: 'worth-watching', priority: 0, evidence,
        reasoning: 'These are two recorded harvest amounts, not whole-season yields. Different growing conditions, plant counts or harvest stages may explain the difference.',
        actions: [{ type: 'open-harvests', label: 'Open harvests' }],
      } }
    }
  }
}

export function sprigHarvestLine(harvest: HarvestRecord) {
  if (harvest.quality === 'poor') return poorHarvestLine(harvest)
  if (explicitlyVolunteer(harvest)) return 'Not bad for something you didn’t plant!'
  const measured = quantity(harvest)
  return measured ? 'Look at that! ' + measured.display + ' from your garden.' : 'Look at that! You brought something in from the garden.'
}

export function getSprigGalleryTip(data: Pick<GardenData, 'gardenNotes' | 'galleryPhotos'>, now = Date.now()): { photo: GalleryPhoto; line: string } | undefined {
  const notes = (data.gardenNotes ?? []).filter(note => note.kind === 'observation')
  const last = notes.reduce((latest, note) => Math.max(latest, newest(note.updatedAt, note.createdAt)), 0)
  if (last && now - last < TIP_DAYS * DAY_MS) return undefined
  const linkedToNote = new Set((data.gardenNotes ?? []).flatMap(note => note.photoUrls ?? []))
  const photo = (data.galleryPhotos ?? []).filter(photo => photo.photoUrl && !photo.relationships?.length && !linkedToNote.has(photo.photoUrl))
    .sort((a, b) => newest(b.createdAt, b.updatedAt) - newest(a.createdAt, a.updatedAt))
    [0]
  if (!photo) return undefined
  return { photo, line: last
    ? 'A little reminder: you can save this photo as an observation, even if you’re not sure what’s growing.'
    : 'Did you know you can save this photo as an observation? You don’t even need to know what plant it is.' }
}

export type SprigContextMoment = {
  id: string
  kind: 'plan' | 'trial' | 'compost' | 'watering-check'
  line: string
  actionLabel: string
  targetId: string
  date: string
}

export type SprigContextMemory = { lastResolved?: number; seen: string[] }
const CONTEXT_MEMORY_KEY = 'gom-sprig-context-moments-v1'
const CONTEXT_COOLDOWN_DAYS = 7
const contextCoolingDown = (memory: SprigContextMemory, now: number) => memory.lastResolved !== undefined &&
  now >= memory.lastResolved && now - memory.lastResolved < CONTEXT_COOLDOWN_DAYS * DAY_MS
const dayStamp = (date: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined
  const stamp = usableDate(date)
  return stamp !== undefined && new Date(stamp).toISOString().slice(0, 10) === date ? stamp : undefined
}
const calendarDays = (date: string, today: number) => {
  const day = dayStamp(date)
  return day === undefined ? undefined : (day - today) / DAY_MS
}

export function readSprigContextMemory(): SprigContextMemory {
  try {
    const value = JSON.parse(localStorage.getItem(CONTEXT_MEMORY_KEY) ?? '{}') as Partial<SprigContextMemory>
    return {
      lastResolved: typeof value?.lastResolved === 'number' && Number.isFinite(value.lastResolved) ? value.lastResolved : undefined,
      seen: Array.isArray(value?.seen) ? value.seen.filter(id => typeof id === 'string').slice(-48) : [],
    }
  } catch { return { seen: [] } }
}

export function resolveSprigContextMoment(memory: SprigContextMemory, id: string, now = Date.now()): SprigContextMemory {
  const next = { lastResolved: now, seen: [...memory.seen.filter(seen => seen !== id), id].slice(-48) }
  try { localStorage.setItem(CONTEXT_MEMORY_KEY, JSON.stringify(next)) } catch { /* Still dismissed for this page. */ }
  return next
}

export function getSprigContextMoment(
  data: Pick<GardenData, 'plans' | 'gardenTrials' | 'compost'> & Partial<Pick<GardenData, 'plantStories' | 'growingPlaces'>>,
  memory: SprigContextMemory,
  today: string,
  now = Date.now(),
): SprigContextMoment | undefined {
  const stamp = dayStamp(today)
  if (stamp === undefined || contextCoolingDown(memory, now)) return undefined
  const seen = new Set(memory.seen)

  // A missed log is not evidence of dry soil; only use a recent actual reminder.
  const watering = dueWateringChecks(data.plans, today).filter(plan => {
    const age = calendarDays(plan.date, stamp)
    return age !== undefined && age >= -7 && !seen.has('watering-check:' + plan.id) &&
      !seen.has('plan:' + plan.id + ':' + plan.date)
  }).at(-1)
  if (watering) {
    const linkedPlants = (data.plantStories ?? []).filter(plant => !plant.isArchived && watering.plantStoryIds?.includes(plant.id))
    const linkedPlaces = (data.growingPlaces ?? []).filter(place => watering.growingPlaceIds?.includes(place.id))
    const linkedPlant = linkedPlants.length === 1 ? linkedPlants[0] : undefined
    const plant = linkedPlant && (linkedPlant.plantName?.trim() || linkedPlant.variety?.trim() || linkedPlant.displayName?.trim())
      ? getPlantDisplayName(linkedPlant).trim() : ''
    const place = linkedPlaces.length === 1 ? linkedPlaces[0].name.trim() : ''
    const subject = plant ? ' for ' + plant : place ? ' at ' + place : ''
    return {
      id: 'watering-check:' + watering.id, kind: 'watering-check', targetId: watering.id, date: watering.date,
      actionLabel: 'Check watering',
      line: 'Your watering check' + subject + (watering.date === today ? ' is due today.' : ' is overdue.') +
        (plant ? ' Might be thirsty! Shall we feel the soil?' : ' Shall we feel the soil first?'),
    }
  }

  const nextPlans = data.plans.filter(plan => {
    const days = calendarDays(plan.date, stamp)
    return !isWateringCheck(plan) && plan.status === 'planned' && days !== undefined && days >= 0 && days <= 3 &&
      Boolean(plan.title.trim()) && !seen.has('plan:' + plan.id + ':' + plan.date)
  }).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
  const plan = nextPlans[0]
  if (plan) return {
    id: 'plan:' + plan.id + ':' + plan.date, kind: 'plan', targetId: plan.id, date: plan.date,
    actionLabel: 'See your plan',
    line: plan.date === today ? 'You pencilled in “' + plan.title.trim() + '” for today. Still suit you?'
      : '“' + plan.title.trim() + '” is coming up in your garden plan. Want a quick look?',
  }

  const trial = (data.gardenTrials ?? []).filter(trial => {
    const days = calendarDays(trial.expectedFinishDate ?? '', stamp)
    return trial.status === 'active' && days !== undefined && days >= -7 && days <= 0 &&
      Boolean(trial.title.trim()) && !seen.has('trial:' + trial.id + ':' + trial.expectedFinishDate) &&
      !(trial.observations ?? []).some(observation => {
        const activity = calendarDays(observation.date, stamp)
        return activity !== undefined && activity >= -7 && activity <= 0
      })
  }).sort((a, b) => b.expectedFinishDate!.localeCompare(a.expectedFinishDate!) || a.id.localeCompare(b.id))[0]
  if (trial?.expectedFinishDate) return {
    id: 'trial:' + trial.id + ':' + trial.expectedFinishDate, kind: 'trial', targetId: trial.id,
    date: trial.expectedFinishDate, actionLabel: 'Open your trial',
    line: 'You’d marked “' + trial.title.trim() + '” around now. Anything you’d like to jot down?',
  }

  const compost = data.compost
  if (!compost) return undefined
  const usedApplicationRecently = compost.applications.some(application => {
    const days = calendarDays(application.date, stamp)
    return days !== undefined && days <= 0 && days > -TIP_DAYS
  })
  if (usedApplicationRecently) return undefined
  const usedBatches = new Set(compost.applications.map(application => application.batchId))
  const batch = compost.batches.filter(batch => {
    const days = calendarDays(batch.finished ?? '', stamp)
    return days !== undefined && days >= -30 && days <= 0 && !batch.emptied && !usedBatches.has(batch.id) &&
      !seen.has('compost:' + batch.id)
  }).sort((a, b) => b.finished!.localeCompare(a.finished!) || a.id.localeCompare(b.id))[0]
  const setup = compost.setups.find(setup => setup.id === batch?.setupId)
  if (batch?.finished && setup?.name.trim()) return {
    id: 'compost:' + batch.id, kind: 'compost', targetId: batch.id, date: batch.finished, actionLabel: 'Open compost',
    line: 'You marked a batch in ' + setup.name.trim() + ' finished. If you use it in a bed, you can record where it went.',
  }
}

export type SprigSetback = {
  id: string
  kind: 'poor-harvest' | 'garden-event' | 'garden-note' | 'plant-loss'
  targetId: string
  date: string
  line: string
  actionLabel: string
}

type SetbackRecords = Pick<GardenData, 'harvests' | 'events' | 'plantStories' | 'plantStoryLineageEvents' | 'gardenNotes'>
type SetbackEvent = GardenData['events'][number]
type SetbackTarget = Pick<SprigSetback, 'kind' | 'targetId'>
const pestNames = /(?:aphids?|spider mites?|two[- ]spotted mites?|whitefl(?:y|ies)|cabbage (?:moths?|white caterpillars?|loopers?)|looper caterpillars?|mealybugs?|thrips|slugs?|snails?|scale insects?)/i
const uncertainty = /[?]|\b(?:no|not|never|perhaps|maybe|suspect(?:ed)?|possibly|probably|could|might|prevent(?:ive|ion|atively)?|avoid|unsure|unclear|without|look(?:ing)? for)\b/i
function foundPest(event: SetbackEvent, treated: boolean): string | undefined {
  const snippets = treated
    ? [event.treatmentReason ?? '']
    : [event.title, event.notes ?? '']
  for (const snippet of snippets) {
    const text = snippet.trim()
    if (!text || uncertainty.test(text)) continue
    const match = new RegExp('^\\s*(?:i\\s+)?(?:(?:saw|found|spotted|observed)\\s+(?:some\\s+)?|(?:for\\s+)?)('
      + pestNames.source + ')(?=$|[.:!,;\\s])', 'i').exec(text)
    if (!match) continue
    const suffix = text.slice(match[0].length).trim()
    if (suffix && !/^[.:!,;]|^(?:on|under|in|along|around)\b/i.test(suffix)) continue
    return match[1].toLowerCase()
  }
}

export const poorHarvestLine = (harvest: HarvestRecord) =>
  harvest.plantOutcome === 'still-producing' || harvest.plantOutcome === 'more-expected'
    ? 'That picking was a rough one. You’re still expecting more, so check whether the next picking looks any different.'
    : 'That harvest didn’t turn out as you’d hoped. If you note what made it disappointing, you’ll have something to compare next time.'

const hasActivity = (event: SetbackEvent, activity: SetbackEvent['type']) =>
  event.type === activity || event.activityTypes?.includes(activity)

function supportForEvent(event: SetbackEvent, events: SetbackEvent[]): SprigSetback | undefined {
  const treated = hasActivity(event, 'treated')
  if (!treated && !hasActivity(event, 'observation') && !hasActivity(event, 'note')) return undefined
  const pest = foundPest(event, Boolean(treated))
  if (!pest) return undefined
  const observationDay = dayStamp(event.date)
  const samePlantTreatment = !treated && observationDay !== undefined && event.plantStoryIds.length === 1 &&
    events.some(previous => {
      const prior = dayStamp(previous.date)
      return previous.id !== event.id && hasActivity(previous, 'treated') && prior !== undefined &&
        observationDay >= prior && observationDay - prior <= 14 * DAY_MS &&
        previous.plantStoryIds.length === 1 && previous.plantStoryIds[0] === event.plantStoryIds[0] &&
        foundPest(previous, true) === pest
    })
  const line = treated
    ? 'You logged a treatment for ' + pest + '. At your next check, look for live pests or fresh damage. Follow the product label if you used one.'
    : samePlantTreatment
      ? 'You spotted ' + pest + ' and logged a treatment for this plant. Look for live pests or fresh damage next time to see what changed.'
      : 'Good spot noticing ' + pest + '. Next time you’re out there, check for live pests or fresh damage and confirm what you’re seeing.'
  return { id: 'garden-event:' + event.id, kind: 'garden-event', targetId: event.id, date: event.date,
    line, actionLabel: 'Open journal entry' }
}

export function getSprigSetbackMoment(
  data: SetbackRecords, memory: SprigContextMemory, today: string, target?: SetbackTarget, now = Date.now(),
): SprigSetback | undefined {
  const stamp = dayStamp(today)
  if (stamp === undefined || contextCoolingDown(memory, now)) return undefined
  const seen = new Set(memory.seen)
  const fresh = (date: string) => {
    const days = calendarDays(date, stamp)
    return days !== undefined && days <= 0 && days >= -7
  }
  const matches = (kind: SprigSetback['kind'], id: string) =>
    !seen.has(kind + ':' + id) && (!target || target.kind === kind && target.targetId === id)
  const moments: SprigSetback[] = []
  for (const h of data.harvests) {
    if (h.quality === 'poor' && fresh(h.date) && matches('poor-harvest', h.id)) {
      moments.push({ id: 'poor-harvest:' + h.id, kind: 'poor-harvest', targetId: h.id,
        date: h.date, line: poorHarvestLine(h), actionLabel: 'Open harvest' })
    }
  }
  for (const event of data.events) {
    if (fresh(event.date) && matches('garden-event', event.id)) {
      const moment = supportForEvent(event, data.events)
      if (moment) moments.push(moment)
    }
  }
  for (const note of data.gardenNotes ?? []) {
    if (note.kind !== 'observation' || note.importSource || !matches('garden-note', note.id)) continue
    // Undated observations can get an immediate acknowledgment, not a dated
    // Today reminder or a retrospective comparison against a treatment.
    const date = note.noteDate ?? (target?.kind === 'garden-note' ? today : '')
    if (!fresh(date)) continue
    const links = note.noteDate ? new Set((note.relationships ?? []).filter(item => item.targetType === 'plant-story').map(item => item.targetId)) : new Set<string>()
    const moment = supportForEvent({ id: note.id, type: 'observation', date, title: note.title ?? '',
      notes: note.body, plantStoryIds: [...links] }, data.events)
    if (moment) moments.push({ ...moment, id: 'garden-note:' + note.id, kind: 'garden-note', actionLabel: 'Open observation' })
  }
  const availablePlants = new Set(data.plantStories.filter(plant => !plant.isArchived).map(plant => plant.id))
  const batchLossStories = new Set((data.plantStoryLineageEvents ?? []).filter(event =>
    fresh(event.date) && event.allocations.some(a => a.outcome === 'failed' && a.quantity > 0),
  ).map(event => event.sourcePlantStoryId))
  for (const plant of data.plantStories) {
    if (plant.status === 'failed' && plant.completedAt && fresh(plant.completedAt) &&
        !plant.isArchived && !batchLossStories.has(plant.id) && matches('plant-loss', plant.id)) {
      moments.push({ id: 'plant-loss:' + plant.id, kind: 'plant-loss', targetId: plant.id,
        date: plant.completedAt, line: 'Sorry that planting didn’t make it. If you remember what changed beforehand, it’s worth a quick note for next time.',
        actionLabel: 'Open Plant Story' })
    }
  }
  for (const event of data.plantStoryLineageEvents ?? []) {
    if (fresh(event.date) && matches('plant-loss', event.id) && availablePlants.has(event.sourcePlantStoryId) &&
        event.allocations.some(allocation => allocation.outcome === 'failed' && allocation.quantity > 0)) {
      moments.push({ id: 'plant-loss:' + event.id, kind: 'plant-loss', targetId: event.sourcePlantStoryId,
        date: event.date, line: 'Losing part of a planting is frustrating. If you spotted a change just before it happened, a quick note can help next time.',
        actionLabel: 'Open Plant Story' })
    }
  }
  return moments.sort((a, b) => b.date.localeCompare(a.date))[0]
}
