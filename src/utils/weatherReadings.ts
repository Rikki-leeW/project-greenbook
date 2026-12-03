import type { GardenWeatherReading, HistoricalWeatherDay, WeatherCorrection, WeatherMeasurements, WeatherMetric } from '../types'
import { formatWeatherDate, isCalendarDate } from './recordDate'

interface MetricDefinition { id: WeatherMetric; label: string; unit: string; min: number; max?: number }

export const WEATHER_MANUAL_METRICS = [
  { id: 'rainfallMm', label: 'Rainfall', unit: 'mm', min: 0 },
  { id: 'minTemperatureC', label: 'Minimum temperature', unit: '°C', min: -273.15 },
  { id: 'maxTemperatureC', label: 'Maximum temperature', unit: '°C', min: -273.15 },
  { id: 'soilMoisturePercent', label: 'Soil moisture', unit: '%', min: 0, max: 100 },
] as const satisfies readonly { id: WeatherMetric; label: string; unit: string; min: number; max?: number }[]

const STATION_METRIC_GROUPS = [
  { key: 'indoorTemperature', label: 'Indoor temperature', unit: '°C', min: -273.15 },
  { key: 'indoorHumidity', label: 'Indoor humidity', unit: '%', min: 0, max: 100 },
  { key: 'outdoorHumidity', label: 'Outdoor humidity', unit: '%', min: 0, max: 100 },
  { key: 'pressure', label: 'Barometric pressure', unit: 'hPa', min: 0 },
  { key: 'windSpeed', label: 'Wind speed', unit: 'km/h', min: 0 },
  { key: 'windGust', label: 'Wind gust', unit: 'km/h', min: 0 },
] as const

export const WEATHER_METRICS: readonly MetricDefinition[] = [
  ...WEATHER_MANUAL_METRICS,
  { id: 'avgTemperatureC', label: 'Average outdoor temperature', unit: '°C', min: -273.15 },
  ...STATION_METRIC_GROUPS.flatMap(group => (['Avg', 'Max', 'Min'] as const).map(stat => ({
    id: `${group.key}${stat}` as const,
    label: `${group.label} (${stat === 'Avg' ? 'average' : stat === 'Max' ? 'maximum' : 'minimum'})`,
    unit: group.unit, min: group.min, max: 'max' in group ? group.max : undefined,
  }))),
]

export const WEATHER_SOURCE_GUIDANCE = 'Use the same source name for readings from the same station or gauge.'

export function localWeatherDate(): string {
  const date = new Date()
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(value => String(value).padStart(2, '0')).join('-')
}

export function weatherSeriesKey(reading: Pick<GardenWeatherReading, 'sourceName' | 'growingPlaceId' | 'historicalEstimate'>): string {
  if (reading.historicalEstimate) return JSON.stringify(['Open-Meteo historical', reading.historicalEstimate.locationKey])
  return JSON.stringify([reading.sourceName.trim().toLowerCase(), reading.growingPlaceId ?? null])
}

export function addHistoricalWeather(readings: GardenWeatherReading[], days: HistoricalWeatherDay[]): GardenWeatherReading[] {
  const existing = new Set(readings.filter(reading => reading.historicalEstimate)
    .flatMap(reading => [`${reading.historicalEstimate!.locationKey}:${reading.originalContext.date}`,
      `${reading.historicalEstimate!.locationKey}:${reading.date}`]))
  const results = [...readings]
  for (const day of days) {
    const key = `${day.locationKey}:${day.date}`
    if (existing.has(key)) continue
    const original: WeatherMeasurements = {}
    if (day.rainfallMm !== undefined) original.rainfallMm = day.rainfallMm
    if (day.minTemperatureC !== undefined) original.minTemperatureC = day.minTemperatureC
    if (day.maxTemperatureC !== undefined) original.maxTemperatureC = day.maxTemperatureC
    validateWeatherMeasurements(original)
    if (!Object.keys(original).length) continue
    const context = { date: day.date, sourceName: `Open-Meteo historical estimate · ${day.locationLabel}` }
    results.push({ ...context, id: crypto.randomUUID(), originalContext: context, original, corrections: [],
      createdAt: day.capturedAt, updatedAt: day.capturedAt,
      historicalEstimate: { locationKey: day.locationKey, locationLabel: day.locationLabel, capturedAt: day.capturedAt } })
    existing.add(key)
  }
  return results
}

export function weatherReadingLabel(reading: GardenWeatherReading, placeName?: string): string {
  return [reading.sourceName, formatWeatherDate(reading.date), placeName].filter(Boolean).join(' · ')
}

export function effectiveWeatherMeasurements(reading: GardenWeatherReading): WeatherMeasurements {
  const measures = { ...reading.original }
  for (const correction of reading.corrections) {
    if (correction.value === null) delete measures[correction.metric]
    else measures[correction.metric] = correction.value
  }
  return measures
}

export function weatherReadingDetail(reading: GardenWeatherReading): string {
  const values = effectiveWeatherMeasurements(reading)
  return [
    ...WEATHER_METRICS.flatMap(metric => values[metric.id] === undefined ? [] :
      [`${metric.label}: ${values[metric.id]} ${metric.unit}`]),
    reading.notes,
  ].filter(Boolean).join(' · ')
}

export function validateWeatherMeasurements(values: WeatherMeasurements): void {
  for (const metric of WEATHER_METRICS) {
    const value = values[metric.id]
    if (value === undefined) continue
    if (!Number.isFinite(value) || value < metric.min || (metric.max !== undefined && value > metric.max)) {
      throw new Error(`${metric.label} must be a valid reading in ${metric.unit}.`)
    }
  }
  if (values.minTemperatureC !== undefined && values.maxTemperatureC !== undefined &&
    values.minTemperatureC > values.maxTemperatureC) throw new Error('Minimum temperature cannot exceed maximum temperature.')
}

export function saveWeatherReading(
  readings: GardenWeatherReading[],
  input: Pick<GardenWeatherReading, 'date' | 'sourceName' | 'growingPlaceId' | 'notes' | 'original' | 'photoUrls' | 'photoMetadata'>,
  previous?: GardenWeatherReading,
): GardenWeatherReading[] {
  const sourceName = input.sourceName.trim()
  const notes = input.notes?.trim() || undefined
  if (!sourceName) throw new Error('Name the source of this reading.')
  if (!isCalendarDate(input.date)) throw new Error('Choose a valid date.')
  const original = previous?.original ?? input.original
  validateWeatherMeasurements(original)
  if (previous) {
    validateWeatherMeasurements(effectiveWeatherMeasurements(previous))
  } else if (!Object.keys(original).length && !notes && !input.photoUrls?.length) {
    throw new Error('Add a measurement, note or photograph.')
  }
  const series = weatherSeriesKey({ ...input, sourceName, historicalEstimate: previous?.historicalEstimate })
  if (readings.some(reading => reading.id !== previous?.id && reading.date === input.date &&
    weatherSeriesKey(reading) === series)) {
    throw new Error('That source already has a reading for this date and place. Open it to add a correction.')
  }
  const now = new Date().toISOString()
  const reading: GardenWeatherReading = {
    ...input, sourceName, original, notes, id: previous?.id ?? crypto.randomUUID(),
    originalContext: previous?.originalContext ?? { date: input.date, sourceName, growingPlaceId: input.growingPlaceId },
    stationImport: previous?.stationImport,
    historicalEstimate: previous?.historicalEstimate,
    photoUrls: input.photoUrls ?? previous?.photoUrls,
    photoMetadata: input.photoMetadata ?? previous?.photoMetadata,
    corrections: previous?.corrections ?? [], createdAt: previous?.createdAt ?? now, updatedAt: now,
  }
  return previous ? readings.map(item => item.id === previous.id ? reading : item) : [...readings, reading]
}

export function correctWeatherReading(
  readings: GardenWeatherReading[], readingId: string,
  input: Pick<WeatherCorrection, 'metric' | 'value' | 'reason'>,
): GardenWeatherReading[] {
  const reading = readings.find(item => item.id === readingId)
  if (!reading) throw new Error('That reading is no longer available.')
  const reason = input.reason.trim()
  if (!reason) throw new Error('Add a reason for the correction.')
  const current = effectiveWeatherMeasurements(reading)
  if ((current[input.metric] ?? null) === input.value) throw new Error('The reading already has that value.')
  const recordedAt = new Date().toISOString()
  const corrected = {
    ...reading,
    updatedAt: recordedAt,
    corrections: [...reading.corrections, { ...input, reason, recordedAt, id: crypto.randomUUID() }],
  }
  validateWeatherMeasurements(effectiveWeatherMeasurements(corrected))
  return readings.map(item => item.id === readingId ? corrected : item)
}

function dateNumber(date: string): number {
  return Date.parse(`${date}T00:00:00Z`) / 86_400_000
}

export type DailyWeather = Pick<HistoricalWeatherDay, 'date' | 'rainfallMm' | 'minTemperatureC' | 'maxTemperatureC'>

export function dailyWeatherReading(reading: GardenWeatherReading) {
  return { date: reading.date, id: reading.id, ...effectiveWeatherMeasurements(reading) }
}

export function groupWeatherReadings(readings: readonly GardenWeatherReading[]) {
  const groups = new Map<string, GardenWeatherReading[]>()
  for (const reading of readings) {
    const key = weatherSeriesKey(reading)
    const group = groups.get(key)
    if (group) group.push(reading)
    else groups.set(key, [reading])
  }
  return groups
}

/** Summarise daily values from one source. A missing rainfall value or date breaks a dry spell. */
export function summariseDailyWeather(days: readonly DailyWeather[], from?: string, to?: string, heatLimit?: number) {
  const ordered = days.filter(reading => (!from || reading.date >= from) && (!to || reading.date <= to))
    .sort((a, b) => a.date.localeCompare(b.date))
  let rainfall = 0
  let rainDays = 0
  let dryRun = 0
  let longestDryRun = 0
  let lastDryDay: number | undefined
  let min: number | undefined
  let max: number | undefined
  let maxDays = 0
  let heatDays = 0
  for (const values of ordered) {
    const rain = values.rainfallMm
    if (rain !== undefined) {
      rainfall += rain
      rainDays += 1
    }
    if (rain === 0) {
      const day = dateNumber(values.date)
      dryRun = lastDryDay !== undefined && day - lastDryDay === 1 ? dryRun + 1 : 1
      longestDryRun = Math.max(longestDryRun, dryRun)
      lastDryDay = day
    } else {
      dryRun = 0
      lastDryDay = undefined
    }
    if (values.minTemperatureC !== undefined) {
      min = Math.min(min ?? values.minTemperatureC, values.minTemperatureC)
    }
    if (values.maxTemperatureC !== undefined) {
      const localMax = values.maxTemperatureC
      max = Math.max(max ?? localMax, localMax)
      maxDays += 1
      if (heatLimit !== undefined && localMax >= heatLimit) heatDays += 1
    }
  }
  const first = from || ordered[0]?.date
  const last = to || ordered.at(-1)?.date
  const rangeDays = first && last ? Math.max(0, dateNumber(last) - dateNumber(first) + 1) : 0
  return { rainfall, rainDays, longestDryRun, min, max, maxDays, heatDays, rangeDays }
}

export function summariseWeatherSeries(readings: readonly GardenWeatherReading[], from?: string, to?: string, heatLimit?: number) {
  return summariseDailyWeather(readings.map(dailyWeatherReading), from, to, heatLimit)
}
