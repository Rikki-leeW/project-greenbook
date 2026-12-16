import type {
  GardenData,
} from '../types'

import {
  normalizeGardenData,
} from './storage'

import {
  downloadJson,
} from '../utils/exportUtils'
import { isCalendarDate } from '../utils/recordDate'
import { isWeatherLocation } from '../utils/localWeatherForecast'
import { parseBomWeatherUrl } from '../utils/bomWeatherLink'
import { WEATHER_METRICS, effectiveWeatherMeasurements, validateWeatherMeasurements, weatherSeriesKey } from '../utils/weatherReadings'


/* =======================================
   BACKUP FORMAT
======================================= */

export interface SprigGardenBackup {
  backupFormat:
    'sprig-garden-backup'

  backupVersion: 1

  createdAt: string

  gardenData: GardenData
}


const BACKUP_FORMAT =
  'sprig-garden-backup' as const

const BACKUP_VERSION =
  1 as const


/* =======================================
   CREATE BACKUP OBJECT
======================================= */

export function createGardenBackup(
  gardenData: GardenData,
): SprigGardenBackup {

  return {
    backupFormat:
      BACKUP_FORMAT,

    backupVersion:
      BACKUP_VERSION,

    createdAt:
      new Date()
        .toISOString(),

    gardenData:
      normalizeGardenData(
        gardenData,
      ),
  }
}


/* =======================================
   CREATE BACKUP FILE NAME
======================================= */

export function createGardenBackupFileName(
  createdAt =
    new Date()
      .toISOString(),
): string {

  const safeDate =
    createdAt
      .slice(
        0,
        10,
      )

  return (
    `garden-of-mine-backup-${safeDate}.json`
  )
}


/* =======================================
   DOWNLOAD BACKUP
======================================= */

export function downloadGardenBackup(
  gardenData: GardenData,
  fileName?: string,
): void {

  const backup =
    createGardenBackup(
      gardenData,
    )


  downloadJson(
    fileName ??
      createGardenBackupFileName(
        backup.createdAt,
      ),
    backup,
  )
}


/* =======================================
   BASIC OBJECT CHECK
======================================= */

function isRecord(
  value: unknown,
): value is
  Record<string, unknown> {

  return (
    typeof value ===
      'object' &&
    value !==
      null &&
    !Array.isArray(
      value,
    )
  )
}

function isReadableInvestigation(value: unknown): boolean {
  if (!isRecord(value)) return false

  return typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.question === 'string' &&
    typeof value.openQuestions === 'string' &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string' &&
    (value.status === 'open' || value.status === 'concluded') &&
    Array.isArray(value.plantStoryIds) && value.plantStoryIds.every(id => typeof id === 'string') &&
    Array.isArray(value.hypotheses) && value.hypotheses.every(item =>
      isRecord(item) && typeof item.id === 'string' && typeof item.description === 'string') &&
    Array.isArray(value.evidence) && value.evidence.every(item =>
      isRecord(item) && typeof item.id === 'string' && isRecord(item.source) &&
      typeof item.source.targetId === 'string' && typeof item.source.targetType === 'string' &&
      (item.stance === 'context' || item.stance === 'supports' || item.stance === 'challenges')) &&
    Array.isArray(value.findings) && value.findings.every(item =>
      isRecord(item) && typeof item.id === 'string' && typeof item.body === 'string' &&
      typeof item.recordedAt === 'string')
}

function isImportLink(value: unknown): boolean {
  return isRecord(value) && typeof value.targetType === 'string' && typeof value.targetId === 'string' &&
    (value.label === undefined || typeof value.label === 'string')
}

function isReadableImportItem(value: unknown, kind: 'conversation' | 'photos'): boolean {
  if (!isRecord(value) || !isRecord(value.draft) || typeof value.id !== 'string' ||
    !['pending', 'approved', 'skipped'].some(status => status === value.status)) return false
  const draft = value.draft
  if (typeof draft.title !== 'string' || typeof draft.body !== 'string' ||
    typeof draft.eventDate !== 'string' || typeof draft.photoDate !== 'string' ||
    !Array.isArray(draft.relationships) || !draft.relationships.every(isImportLink) ||
    (draft.destination !== undefined && !isImportLink(draft.destination)) ||
    (value.result !== undefined && !isImportLink(value.result))) return false

  if (kind === 'conversation') {
    return typeof value.excerpt === 'string' && value.photo === undefined &&
      ['observation', 'journal', 'treatment', 'investigation', 'link'].some(action => action === draft.action)
  }

  const photo = value.photo
  return isRecord(photo) && typeof photo.fileName === 'string' && typeof photo.fingerprint === 'string' &&
    ['captureDate', 'captureTime', 'captureOffset'].every(key => photo[key] === undefined || typeof photo[key] === 'string') &&
    (value.status === 'approved' ? photo.previewUrl === undefined :
      typeof photo.previewUrl === 'string' && photo.previewUrl.startsWith('data:image/jpeg;base64,')) &&
    ['observation', 'journal', 'attach'].some(action => action === draft.action)
}

function isReadableImport(value: unknown): boolean {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.title !== 'string' ||
    typeof value.createdAt !== 'string' || !Array.isArray(value.items)) return false
  const kind = value.kind
  return (kind === 'photos' || (kind === 'conversation' && typeof value.transcript === 'string' &&
    typeof value.fingerprint === 'string')) && value.items.every(item => isReadableImportItem(item, kind))
}

function isWeatherContext(value: unknown): boolean {
  return isRecord(value) && typeof value.date === 'string' && isCalendarDate(value.date) &&
    typeof value.sourceName === 'string' && Boolean(value.sourceName.trim()) &&
    (value.growingPlaceId === undefined || typeof value.growingPlaceId === 'string')
}

function isReadableWeatherReading(value: unknown): value is NonNullable<GardenData['weatherReadings']>[number] {
  if (!isWeatherContext(value) || !isRecord(value) || typeof value.id !== 'string' ||
    typeof value.createdAt !== 'string' || typeof value.updatedAt !== 'string' ||
    !isWeatherContext(value.originalContext) || !isRecord(value.original) || !Array.isArray(value.corrections) ||
    (value.notes !== undefined && typeof value.notes !== 'string')) return false
  const validMetric = (key: unknown) => WEATHER_METRICS.some(metric => metric.id === key)
  if (value.historicalEstimate !== undefined && !isWeatherEstimateContext(value.historicalEstimate)) return false
  if (!Object.entries(value.original).every(([key, measurement]) =>
    validMetric(key) && typeof measurement === 'number' && Number.isFinite(measurement))) return false
  if (value.stationImport !== undefined) {
    const imported = value.stationImport
    if (!isRecord(imported) || imported.format !== 'holman' || typeof imported.fileName !== 'string' ||
      !isRecord(imported.raw) || !isRecord(imported.units)) return false
    const { temperature, rainfall, wind, pressure } = imported.units
    if (!['C', 'F'].some(unit => unit === temperature) ||
      !['mm', 'in'].some(unit => unit === rainfall) ||
      !['km/h', 'm/s', 'mph', 'kn'].some(unit => unit === wind) ||
      !['hPa', 'inHg'].some(unit => unit === pressure) ||
      !Object.entries(imported.raw).every(([key, measurement]) =>
        validMetric(key) && typeof measurement === 'number' && Number.isFinite(measurement))) return false
  }
  if (value.photoUrls !== undefined && (!Array.isArray(value.photoUrls) ||
    !value.photoUrls.every(url => typeof url === 'string'))) return false
  if (value.photoMetadata !== undefined && (!Array.isArray(value.photoMetadata) ||
    !value.photoMetadata.every(photo => photo == null || isRecord(photo)))) return false
  if (!value.corrections.every(entry => isRecord(entry) && typeof entry.id === 'string' &&
    validMetric(entry.metric) && (entry.value === null || (typeof entry.value === 'number' && Number.isFinite(entry.value))) &&
    typeof entry.reason === 'string' && typeof entry.recordedAt === 'string' && Number.isFinite(Date.parse(entry.recordedAt)))) return false
  try {
    const reading = value as unknown as NonNullable<GardenData['weatherReadings']>[number]
    validateWeatherMeasurements(reading.original)
    validateWeatherMeasurements(effectiveWeatherMeasurements(reading))
    return true
  } catch {
    return false
  }
}

function isWeatherEstimateContext(value: unknown): boolean {
  return isRecord(value) && typeof value.locationKey === 'string' && Boolean(value.locationKey.trim()) &&
    typeof value.locationLabel === 'string' && Boolean(value.locationLabel.trim()) &&
    typeof value.capturedAt === 'string' && Number.isFinite(Date.parse(value.capturedAt))
}


/* =======================================
   BASIC GARDEN DATA CHECK
======================================= */

/*
 * This deliberately checks the garden's
 * major top-level collections rather than
 * attempting to validate every field inside
 * every historical record.
 *
 * That gives Sprig a useful safety gate now
 * while still allowing older gardens to pass
 * through normalizeGardenData().
 */
function looksLikeGardenData(
  value: unknown,
): value is GardenData {

  if (
    !isRecord(
      value,
    )
  ) {
    return false
  }


  const requiredLegacyArrayFields = [
    'plantStories',
    'growingSpaces',
    'events',
  ]


  const knownArrayFields = [
    ...requiredLegacyArrayFields,
    'plantStoryLineageEvents',
    'growingPlaces',
    'growingSetups',
    'ingredients',
    'products',
    'purchases',
    'costAllocations',
    'harvests',
    'plans',
    'gardenNotes',
    'plantReferences',
    'savedKnowledgeSources',
    'gardenTrials',
    'gardenInvestigations',
    'gardenImportBatches',
    'weatherReadings',
    'galleryPhotos',
    'savedComparisons',
  ]


  const hasRequiredLegacyShape =
    requiredLegacyArrayFields.every(
      fieldName =>
        Array.isArray(
          value[
            fieldName
          ],
        ),
    )


  const knownCollectionsAreReadable =
    knownArrayFields.every(
      fieldName =>
        value[
          fieldName
        ] === undefined ||
        Array.isArray(
          value[
            fieldName
          ],
        ),
    )


  const compost = value.compost
  const compostCollectionsAreReadable = compost === undefined || (
    isRecord(compost) &&
    ['setups', 'batches', 'entries', 'transfers', 'applications'].every(field => Array.isArray(compost[field]))
  )

  return hasRequiredLegacyShape && knownCollectionsAreReadable && compostCollectionsAreReadable
}


/* =======================================
   PARSE BACKUP
======================================= */

export function parseGardenBackup(
  backupText: string,
): SprigGardenBackup {

  let parsedValue:
    unknown


  try {
    parsedValue =
      JSON.parse(
        backupText,
      )
  } catch {
    throw new Error(
      'This file is not readable JSON.',
    )
  }


  return validateGardenBackup(parsedValue)
}

export function validateGardenBackup(parsedValue: unknown): SprigGardenBackup {
  if (
    !isRecord(
      parsedValue,
    )
  ) {
    throw new Error(
      'This does not appear to be a Sprig garden backup.',
    )
  }


  if (
    parsedValue.backupFormat !==
    BACKUP_FORMAT
  ) {
    throw new Error(
      'This file is not recognised as a Sprig garden backup.',
    )
  }


  if (
    parsedValue.backupVersion !==
    BACKUP_VERSION
  ) {
    throw new Error(
      'This Sprig backup version is not supported by this version of the app.',
    )
  }


  if (
    typeof parsedValue.createdAt !==
    'string'
  ) {
    throw new Error(
      'This Sprig backup is missing its creation date.',
    )
  }


  if (
    !looksLikeGardenData(
      parsedValue.gardenData,
    )
  ) {
    throw new Error(
      'This Sprig backup does not contain a readable garden.',
    )
  }

  if (parsedValue.gardenData.gardenInvestigations?.some(item => !isReadableInvestigation(item))) {
    throw new Error('This backup contains an unreadable Sprig Investigation.')
  }

  if (parsedValue.gardenData.gardenImportBatches?.some(item => !isReadableImport(item))) {
    throw new Error('This backup contains an unreadable Garden Import.')
  }

  if (parsedValue.gardenData.events.some(event => event?.historicalWeather !== undefined &&
    (!isWeatherEstimateContext(event.historicalWeather) || event.historicalWeather?.source !== 'open-meteo' ||
      typeof event.historicalWeather.date !== 'string' || !isCalendarDate(event.historicalWeather.date) ||
      [event.historicalWeather.minTemperatureC, event.historicalWeather.maxTemperatureC, event.historicalWeather.rainfallMm]
        .some(value => value !== undefined && (typeof value !== 'number' || !Number.isFinite(value)))))) {
    throw new Error('This backup contains an unreadable Journal weather estimate.')
  }

  const weatherReadings = parsedValue.gardenData.weatherReadings ?? []
  if (weatherReadings.some(reading => !isReadableWeatherReading(reading)) ||
    new Set(weatherReadings.map(reading => `${weatherSeriesKey(reading)}:${reading.date}`)).size !== weatherReadings.length) {
    throw new Error('This backup contains an unreadable or duplicate Garden Weather reading.')
  }

  try {
    const { weatherLocation, bomWeatherUrl } = parsedValue.gardenData
    if (weatherLocation !== undefined && !isWeatherLocation(weatherLocation)) throw new Error()
    if (bomWeatherUrl !== undefined) parseBomWeatherUrl(bomWeatherUrl)
  } catch {
    throw new Error('This backup contains an unreadable weather location.')
  }

  return {
    backupFormat:
      BACKUP_FORMAT,

    backupVersion:
      BACKUP_VERSION,

    createdAt:
      parsedValue.createdAt,

    gardenData:
      normalizeGardenData(
        parsedValue.gardenData,
      ),
  }
}


/* =======================================
   READ BACKUP FILE
======================================= */

export async function readGardenBackupFile(
  file: File,
): Promise<SprigGardenBackup> {

  const backupText =
    await file.text()

  return parseGardenBackup(
    backupText,
  )
}
