import type { GardenData, GardenWeatherReading } from '../types'
import { gardenSyncFingerprint, matchesGardenSyncBaseline } from './gardenSync'
import { canonicalGardenJson } from './gardenSyncParts'

const autoFields = new Set([
  'id', 'date', 'sourceName', 'originalContext', 'original', 'corrections',
  'createdAt', 'updatedAt', 'historicalEstimate',
])

function originalEstimate(row: GardenWeatherReading) {
  const estimate = row?.historicalEstimate
  return Boolean(estimate?.locationKey && estimate.locationLabel && estimate.capturedAt &&
    typeof row.id === 'string' && row.id.length && Array.isArray(row.corrections) && !row.corrections.length &&
    row.createdAt === estimate.capturedAt && row.updatedAt === row.createdAt &&
    row.sourceName === 'Open-Meteo historical estimate · ' + estimate.locationLabel &&
    row.originalContext?.date === row.date && row.originalContext?.sourceName === row.sourceName &&
    Object.keys(row.originalContext).every(key => key === 'date' || key === 'sourceName') &&
    Object.keys(estimate).every(key => ['locationKey', 'locationLabel', 'capturedAt'].includes(key)) &&
    Object.keys(row).every(key => autoFields.has(key)))
}

function dayKey(row: GardenWeatherReading) {
  return row.historicalEstimate ? JSON.stringify([row.historicalEstimate.locationKey, row.date]) : undefined
}

/**
 * Never infer an unchanged garden from counts or timestamps. Only try to remove
 * exact-shaped generated rows newer than the saved baseline; then prove every
 * remaining byte still matches that baseline using its existing fingerprint.
 */
export async function reconcileGeneratedWeatherOnly(
  local: GardenData, remote: GardenData, baseline: string, syncedAt: string | undefined, signal?: AbortSignal,
): Promise<GardenData | undefined> {
  const cutoff = Date.parse(syncedAt ?? '')
  if (!Number.isFinite(cutoff) || !baseline || !Array.isArray(local.weatherReadings)) return
  const additions = local.weatherReadings.filter(row => originalEstimate(row) && Date.parse(row.createdAt) > cutoff)
  if (!additions.length) return
  const candidate = { ...local, weatherReadings: local.weatherReadings.filter(row => !additions.includes(row)) }
  const fingerprint = await gardenSyncFingerprint(candidate, signal)
  if (!await matchesGardenSyncBaseline(candidate, fingerprint, baseline, signal)) return
  const remoteReadings = remote.weatherReadings ?? []
  if (!Array.isArray(remoteReadings) || remoteReadings.some(row => !row || typeof row !== 'object')) return
  const kept: GardenWeatherReading[] = []
  const seen = new Set<string>()
  for (const row of additions) {
    const key = dayKey(row)!
    if (seen.has(key)) return
    seen.add(key)
    const overlap = remoteReadings.filter(reading => dayKey(reading) === key ||
      (reading.historicalEstimate?.locationKey === row.historicalEstimate!.locationKey &&
       reading.originalContext?.date === row.date))
    if (overlap.length) {
      if (overlap.length !== 1 || !originalEstimate(overlap[0]) || dayKey(overlap[0]) !== key ||
        overlap[0].sourceName !== row.sourceName ||
        canonicalGardenJson(overlap[0].original) !== canonicalGardenJson(row.original)) return
    } else {
      if (remoteReadings.some(reading => reading.id === row.id)) return
      kept.push(row)
    }
  }
  return kept.length ? { ...remote, weatherReadings: [...remoteReadings, ...kept] } : remote
}
