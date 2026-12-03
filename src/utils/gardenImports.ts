import type {
  GardenData, GardenEvent, GardenImportBatch, GardenImportItem,
  GardenImportSource, GardenInvestigation, GardenNote, KnowledgeRelationship, SprigPhotoMetadata,
} from '../types'
import { getPlantDisplayName } from './plantDisplayName'
import { createSprigPhotoId, getSprigPhotoMetadata } from './photoEvidence'
import { readPhotoCaptureMetadata } from './photoCaptureMetadata'
import { isCalendarDate } from './recordDate'
import { processSprigPhoto } from './photoUtils'

export const MAX_TRANSCRIPT_LENGTH = 300_000
export const MAX_IMPORT_PHOTOS = 12
const MAX_PHOTO_BYTES = 25 * 1024 * 1024
const MAX_SUGGESTIONS = 18

type Draft = GardenImportItem['draft']
type Speaker = 'gardener' | 'assistant' | 'unlabelled'

export function importRecordKey(record: KnowledgeRelationship): string {
  return `${record.targetType}:${record.targetId}`
}

export function hasGardenImportSource(garden: GardenData, source: GardenImportSource | undefined): source is GardenImportSource {
  return Boolean(source && garden.gardenImportBatches?.some(batch =>
    batch.id === source.batchId && batch.items.some(item => item.id === source.itemId)))
}

function normalText(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function newDraft(title: string, body = '', action: Draft['action'] = 'observation'): Draft {
  return { title, body, action, eventDate: '', photoDate: '', relationships: [] }
}

export async function importFingerprint(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer)
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

function conversationPassages(transcript: string): Array<{ speaker: Speaker; excerpt: string }> {
  const passages: Array<{ speaker: Speaker; excerpt: string }> = []
  let speaker: Speaker = 'unlabelled'
  let lines: string[] = []

  function flush() {
    const excerpt = lines.join('\n').trim()
    if (excerpt) passages.push({ speaker, excerpt })
    lines = []
  }

  for (const line of transcript.split(/\r?\n/)) {
    const marker = /^\s*(?:#{1,6}\s+)?(?:\*\*)?(you said|chatgpt said|user|assistant|gardener)(?:\s*:(?:\*\*)?\s*(.*)|(?:\*\*)?\s*)$/i.exec(line)
    if (marker) {
      flush()
      speaker = /^(chatgpt said|assistant)$/i.test(marker[1]) ? 'assistant' : 'gardener'
      if (marker[2]) lines.push(marker[2])
    } else if (line.trim()) {
      lines.push(line)
    } else {
      flush()
    }
  }
  flush()
  return passages
}

function suggestedAction(excerpt: string): Draft['action'] {
  if (/\b(?:i|we)\s+(?:(?:have|had|just)\s+)*(?:sprayed|treated|applied|fed|drenched)\b/i.test(excerpt)) return 'treatment'
  if (/\b(?:i|we)\s+(?:(?:have|had|just)\s+)*(?:planted|sowed|harvested|moved|watered|transplanted|potted)\b/i.test(excerpt)) return 'journal'
  if (/\b(?:i wonder|hypothesis|what could explain|could (?:it|this|that) be|why (?:did|does|are|is))\b/i.test(excerpt)) return 'investigation'
  return 'observation'
}

function makeExcerptItem(excerpt: string, speaker: GardenImportItem['speaker']): GardenImportItem {
  const title = normalText(excerpt)
  return {
    id: crypto.randomUUID(),
    status: 'pending',
    excerpt,
    speaker,
    draft: newDraft(title.length > 80 ? `${title.slice(0, 77).trimEnd()}…` : title, excerpt, suggestedAction(excerpt)),
  }
}

export async function prepareConversationImport(transcript: string, title: string): Promise<GardenImportBatch> {
  if (!transcript.trim()) throw new Error('Paste a garden conversation first.')
  if (transcript.length > MAX_TRANSCRIPT_LENGTH) {
    throw new Error('This text is too long for one review. Paste one conversation or a smaller section.')
  }
  const items: GardenImportItem[] = []
  const seen = new Set<string>()
  const passages = conversationPassages(transcript)
  const hasSpeakerLabels = passages.some(passage => passage.speaker !== 'unlabelled')
  for (const passage of passages) {
    if (passage.speaker === 'assistant' || (hasSpeakerLabels && passage.speaker === 'unlabelled')) continue
    const key = normalText(passage.excerpt)
    if (key.length < 24 || /^(?:thanks|thank you|yes|okay|ok|perfect|sounds good)\b[.!\s]*$/i.test(key) || seen.has(key)) continue
    seen.add(key)
    items.push(makeExcerptItem(passage.excerpt, passage.speaker))
    if (items.length >= MAX_SUGGESTIONS) break
  }

  return {
    id: crypto.randomUUID(), kind: 'conversation', title: title.trim() || 'Imported garden conversation',
    transcript, fingerprint: await importFingerprint(new TextEncoder().encode(transcript.replace(/\r\n/g, '\n').trim()).buffer),
    items, createdAt: new Date().toISOString(),
  }
}

export function makeManualImportItem(batch: GardenImportBatch, excerpt: string): GardenImportItem {
  if (batch.kind !== 'conversation') throw new Error('Only a conversation can supply an excerpt.')
  const text = excerpt.trim()
  if (!text || !batch.transcript.replace(/\r\n/g, '\n').includes(text.replace(/\r\n/g, '\n'))) {
    throw new Error('Use the exact wording from the original conversation.')
  }
  if (batch.items.some(item => item.excerpt && normalText(item.excerpt) === normalText(text))) {
    throw new Error('That excerpt is already in this review.')
  }
  return makeExcerptItem(text, 'unlabelled')
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august',
  'september', 'october', 'november', 'december']

export function datesMentionedIn(excerpt: string): string[] {
  const dates = Array.from(excerpt.matchAll(/\b\d{4}-\d{2}-\d{2}\b/g), match => match[0])
  for (const match of excerpt.matchAll(/\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})\b/gi)) {
    const month = MONTHS.indexOf(match[2].toLowerCase()) + 1
    dates.push(`${match[3]}-${String(month).padStart(2, '0')}-${match[1].padStart(2, '0')}`)
  }
  return Array.from(new Set(dates.filter(isCalendarDate)))
}

function fileForDecoder(file: File): File {
  if (file.type.startsWith('image/')) return file
  const extension = file.name.toLowerCase().match(/\.(jpe?g|png|webp|gif|bmp)$/)?.[1]
  return extension ? new File([file], file.name, { type: `image/${extension.startsWith('jp') ? 'jpeg' : extension}` }) : file
}

export function knownImportPhotoFingerprints(garden: GardenData): Set<string> {
  const inReviews = (garden.gardenImportBatches ?? []).flatMap(batch =>
    batch.items.flatMap(item => item.photo ? [item.photo.fingerprint] : []))
  const inRecords = [...garden.plantStories, ...garden.events, ...garden.harvests, ...(garden.gardenNotes ?? [])]
    .flatMap(record => (record.photoMetadata ?? []).flatMap(photo =>
      photo?.originalFingerprint ? [photo.originalFingerprint] : []))
  return new Set([...inReviews, ...inRecords])
}

export async function preparePhotoImport(files: File[], title: string, garden: GardenData) {
  if (files.length > MAX_IMPORT_PHOTOS) throw new Error(`Choose up to ${MAX_IMPORT_PHOTOS} photos per review.`)
  const items: GardenImportItem[] = []
  const messages: string[] = []
  const known = knownImportPhotoFingerprints(garden)

  // Decode one image at a time so several full-size originals need not occupy memory together.
  for (const file of files) {
    if (file.size > MAX_PHOTO_BYTES) {
      messages.push(`${file.name}: photo is over 25 MB.`)
      continue
    }
    try {
      const bytes = await file.arrayBuffer()
      const fingerprint = await importFingerprint(bytes)
      if (known.has(fingerprint)) {
        messages.push(`${file.name}: already in Garden Imports; open its existing review.`)
        continue
      }
      const metadata = readPhotoCaptureMetadata(bytes)
      const previewUrl = await processSprigPhoto(fileForDecoder(file))
      items.push({
        id: crypto.randomUUID(), status: 'pending',
        photo: { fingerprint, fileName: file.name, previewUrl, ...metadata },
        draft: { ...newDraft(file.name.replace(/\.[^.]+$/, '') || 'Garden photograph'),
          photoDate: metadata.captureDate ?? '' },
      })
      known.add(fingerprint)
    } catch {
      messages.push(`${file.name}: could not be opened. Try exporting a JPEG or PNG from your phone.`)
    }
  }

  const batch: GardenImportBatch = {
    id: crypto.randomUUID(), kind: 'photos', title: title.trim() || 'Imported garden photos',
    items, createdAt: new Date().toISOString(),
  }
  return { batch, messages }
}

function matchingText(value: string): string {
  return ` ${value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `
}

export function suggestImportRelationships(item: GardenImportItem, garden: GardenData): KnowledgeRelationship[] {
  const haystack = matchingText(item.excerpt ?? item.photo?.fileName.replace(/\.[^.]+$/, '') ?? '')
  const matches = (value?: string) => Boolean(value && value.trim().length > 2 && haystack.includes(matchingText(value)))
  const plants = garden.plantStories.filter(plant => matches(plant.displayName) || matches(plant.variety) || matches(plant.plantName))
  const places = garden.growingPlaces.filter(place => matches(place.name))
  return [
    ...plants.map(plant => ({ targetType: 'plant-story' as const, targetId: plant.id, label: getPlantDisplayName(plant) })),
    ...places.map(place => ({ targetType: 'growing-place' as const, targetId: place.id, label: place.name })),
  ].slice(0, 8)
}

function recordStillExists(garden: GardenData, record: KnowledgeRelationship): boolean {
  const id = record.targetId
  switch (record.targetType) {
    case 'plant-story': return garden.plantStories.some(item => item.id === id)
    case 'garden-note': return (garden.gardenNotes ?? []).some(item => item.id === id)
    case 'garden-event': return garden.events.some(item => item.id === id)
    case 'harvest': return garden.harvests.some(item => item.id === id)
    case 'growing-place': return garden.growingPlaces.some(item => item.id === id)
    case 'growing-setup': return garden.growingSetups.some(item => item.id === id)
    case 'product': return garden.products.some(item => item.id === id)
    case 'garden-trial': return (garden.gardenTrials ?? []).some(item => item.id === id)
    case 'investigation': return (garden.gardenInvestigations ?? []).some(item => item.id === id)
    case 'weather-reading': return (garden.weatherReadings ?? []).some(item => item.id === id)
    case 'comparison': return garden.savedComparisons.some(item => item.id === id)
    default: return false
  }
}

export function canAttachImportedPhoto(record: KnowledgeRelationship): boolean {
  return ['plant-story', 'garden-note', 'garden-event', 'harvest'].includes(record.targetType)
}

export function updateImportItem(garden: GardenData, batchId: string, item: GardenImportItem): GardenData {
  return {
    ...garden,
    gardenImportBatches: (garden.gardenImportBatches ?? []).map(batch => batch.id === batchId
      ? { ...batch, items: batch.items.map(previous => previous.id === item.id ? item : previous) }
      : batch),
  }
}

function photoFields(item: GardenImportItem, draft: Draft, source: GardenImportSource, createdAt: string) {
  const photo = item.photo
  if (!photo?.previewUrl) return {}
  const meta: SprigPhotoMetadata = {
    photoId: createSprigPhotoId(), photoUrl: photo.previewUrl, addedAt: createdAt,
    photoDate: draft.photoDate || undefined,
    photoTime: draft.photoDate && draft.photoDate === photo.captureDate ? photo.captureTime : undefined,
    title: draft.title.trim() || undefined, notes: draft.body.trim() || undefined,
    originalFileName: photo.fileName,
    originalCapturedAt: photo.captureDate
      ? [photo.captureDate, photo.captureTime].filter(Boolean).join('T') : undefined,
    originalCaptureOffset: photo.captureOffset,
    originalFingerprint: photo.fingerprint,
    importSource: source,
  }
  return { photoUrls: [photo.previewUrl], photoMetadata: [meta] }
}

function attachPhoto(garden: GardenData, target: KnowledgeRelationship, photo: SprigPhotoMetadata & { photoUrl?: string }, now: string): GardenData {
  const url = photo.photoUrl
  if (!url) throw new Error('This photo is no longer available in the review.')
  const attach = <T extends { id: string; photoUrls?: string[]; photoMetadata?: Array<SprigPhotoMetadata | undefined> }>(items: T[]): T[] =>
    items.map(record => {
      if (record.id !== target.targetId) return record
      const previous = record.photoUrls ?? []
      return { ...record, photoUrls: [...previous, url], photoMetadata: [
        ...previous.map((oldUrl, index) => getSprigPhotoMetadata(oldUrl, index, record.photoMetadata)), photo,
      ], updatedAt: now }
    })

  switch (target.targetType) {
    case 'plant-story': return { ...garden, plantStories: attach(garden.plantStories) }
    case 'garden-note': return { ...garden, gardenNotes: attach(garden.gardenNotes ?? []) }
    case 'garden-event': return { ...garden, events: attach(garden.events) }
    case 'harvest': return { ...garden, harvests: attach(garden.harvests) }
    default: throw new Error('Choose a Plant Story, Garden Note, Journal moment or Harvest.')
  }
}

/** Approve one item and its destination in the same garden save. */
export function approveGardenImport(garden: GardenData, batchId: string, itemId: string, draft: Draft): GardenData {
  const batch = (garden.gardenImportBatches ?? []).find(candidate => candidate.id === batchId)
  const item = batch?.items.find(candidate => candidate.id === itemId)
  if (!item || item.status !== 'pending') throw new Error('This item is no longer waiting for review.')
  if (draft.eventDate && !isCalendarDate(draft.eventDate)) throw new Error('Choose a valid event date.')
  if (draft.photoDate && !isCalendarDate(draft.photoDate)) throw new Error('Choose a valid photo date.')
  if (item.photo && ['investigation', 'link', 'treatment'].includes(draft.action)) {
    throw new Error('Choose an observation, Journal moment or photo attachment.')
  }
  if (!['link', 'attach'].includes(draft.action) && draft.relationships.some(record => !recordStillExists(garden, record))) {
    throw new Error('A linked garden record is unavailable. Remove it or choose another.')
  }
  const excerpt = item.excerpt ? normalText(item.excerpt) : undefined
  if (excerpt && !['link', 'attach'].includes(draft.action)) {
    const sameExcerpt = (garden.gardenImportBatches ?? []).some(previous => previous.items.some(candidate =>
      candidate.status === 'approved' && candidate.excerpt && candidate.result &&
      candidate.draft.action === draft.action && candidate.draft.eventDate === draft.eventDate &&
      normalText(candidate.excerpt) === excerpt &&
      normalText(candidate.draft.body) === normalText(draft.body) &&
      candidate.draft.relationships.map(importRecordKey).sort().join('|') ===
        draft.relationships.map(importRecordKey).sort().join('|') &&
      recordStillExists(garden, candidate.result)))
    if (sameExcerpt) throw new Error('This excerpt already became a garden record. Choose Link to an existing record or skip it.')
  }

  const now = new Date().toISOString()
  const id = crypto.randomUUID()
  const source = { batchId, itemId }
  const title = draft.title.trim()
  const body = draft.body.trim()
  const photos = photoFields(item, draft, source, now)
  if (!['link', 'attach'].includes(draft.action) && !title) throw new Error('Give the record a title.')
  if (item.photo && !photos.photoUrls) throw new Error('This photo is no longer available in the review.')
  let result: KnowledgeRelationship
  let updated = garden

  switch (draft.action) {
    case 'link':
    case 'attach': {
      if (!draft.destination || !recordStillExists(garden, draft.destination)) throw new Error('Choose an existing garden record.')
      result = draft.destination
      if (draft.action === 'attach') {
        if (!item.photo || !photos.photoMetadata?.[0] || !canAttachImportedPhoto(result)) throw new Error('Choose a record that can hold this photo.')
        updated = attachPhoto(garden, result, photos.photoMetadata[0], now)
      }
      break
    }
    case 'observation': {
      if (!body && !item.photo) throw new Error('Write what you noticed.')
      const note: GardenNote = {
        id, title, body: body || item.photo?.fileName || title, kind: 'observation', origin: 'sprig-note',
        importSource: source, noteDate: draft.eventDate || undefined, relationships: draft.relationships,
        ...photos, createdAt: now,
      }
      updated = { ...garden, gardenNotes: [...(garden.gardenNotes ?? []), note] }
      result = { targetType: 'garden-note', targetId: id, label: title }
      break
    }
    case 'journal':
    case 'treatment': {
      if (!draft.eventDate) throw new Error('Confirm the event date for a Journal moment, or save an undated Garden Observation.')
      if (draft.relationships.some(record => !['plant-story', 'growing-place', 'product'].includes(record.targetType))) {
        throw new Error('Journal moments support links to Plant Stories, Growing Places and Products. Choose Garden Observation to keep other links.')
      }
      const ids = (type: KnowledgeRelationship['targetType']) => draft.relationships.filter(record =>
        record.targetType === type).map(record => record.targetId)
      const plantStoryIds = ids('plant-story')
      const growingPlaceIds = ids('growing-place')
      const event: GardenEvent = {
        id, title, date: draft.eventDate, type: draft.action === 'treatment' ? 'treated' : 'observation',
        notes: body || undefined, importSource: source, plantStoryIds, growingPlaceIds, productIds: ids('product'),
        plantScope: plantStoryIds.length > 1 ? 'multiple' : plantStoryIds.length === 1 ? 'single' : 'none',
        growingPlaceScope: growingPlaceIds.length > 1 ? 'multiple' : growingPlaceIds.length === 1 ? 'single' : 'none',
        ...photos,
      }
      updated = { ...garden, events: [...garden.events, event] }
      result = { targetType: 'garden-event', targetId: id, label: title }
      break
    }
    case 'investigation': {
      if (!body) throw new Error('Write the question you want to investigate.')
      const investigation: GardenInvestigation = {
        id, title, question: body, status: 'open', importSource: source, openQuestions: '',
        hypotheses: [], findings: [], createdAt: now, updatedAt: now,
        plantStoryIds: draft.relationships.filter(record => record.targetType === 'plant-story').map(record => record.targetId),
        evidence: draft.relationships.map(record => ({ id: crypto.randomUUID(), source: record, stance: 'context' })),
      }
      updated = { ...garden, gardenInvestigations: [...(garden.gardenInvestigations ?? []), investigation] }
      result = { targetType: 'investigation', targetId: id, label: title }
      break
    }
  }

  const photo = item.photo ? { ...item.photo, previewUrl: undefined } : undefined
  return updateImportItem(updated, batchId, { ...item, photo, draft, status: 'approved', result })
}
