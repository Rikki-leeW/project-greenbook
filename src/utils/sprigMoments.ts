import { canonicalCropKey, cropIdentityOptions, cropKey } from '../data/cropIdentity'
import type { GardenData, GalleryPhoto, HarvestRecord } from '../types'
import type { SprigInsight } from './sprigInsights'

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
    if (record.plantStoryIds.length > 1 || record.harvestType === 'secondary') continue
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
  kind: 'plan' | 'trial' | 'compost'
  line: string
  actionLabel: string
  targetId: string
  date: string
}

export type SprigContextMemory = { lastResolved?: number; seen: string[] }
const CONTEXT_MEMORY_KEY = 'gom-sprig-context-moments-v1'
const CONTEXT_COOLDOWN_DAYS = 7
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
  data: Pick<GardenData, 'plans' | 'gardenTrials' | 'compost'>,
  memory: SprigContextMemory,
  today: string,
  now = Date.now(),
): SprigContextMoment | undefined {
  const stamp = dayStamp(today)
  if (stamp === undefined || (memory.lastResolved !== undefined && now >= memory.lastResolved &&
      now - memory.lastResolved < CONTEXT_COOLDOWN_DAYS * DAY_MS)) return undefined
  const seen = new Set(memory.seen)

  const nextPlans = data.plans.filter(plan => {
    const days = calendarDays(plan.date, stamp)
    return plan.status === 'planned' && days !== undefined && days >= 0 && days <= 3 &&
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
