import type { GardenWeatherLocation, HistoricalWeatherDay } from '../types'
import { isCalendarDate } from './recordDate'
import { localWeatherDate } from './weatherReadings'

export const OPEN_METEO_SOURCE = 'https://open-meteo.com/'
export const LOCAL_FORECAST_DAYS = 5
export const HISTORICAL_WEATHER_START = '1940-01-01'
export const HISTORICAL_WEATHER_MAX_DAYS = 62
export const OPEN_METEO_HISTORICAL_SOURCE = 'https://open-meteo.com/en/docs/historical-weather-api'
const DAY_MS = 86_400_000

export function supportsLocalForecast(): boolean {
  return typeof window !== 'undefined' && window.isSecureContext
}

export interface LocalWeatherForecast {
  current: { time: string; temperature?: number; humidity?: number; wind?: number; pressure?: number }
  hours: Array<{ time: string; temperature?: number; rainChance?: number }>
  days: Array<{ date: string; min?: number; max?: number; rain?: number; rainChance?: number }>
  completedDays: Array<Pick<HistoricalWeatherDay, 'date' | 'minTemperatureC' | 'maxTemperatureC' | 'rainfallMm'>>
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function numeric(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

export function isWeatherLocation(value: unknown): value is GardenWeatherLocation {
  if (!record(value)) return false
  const lat = numeric(value.latitude)
  const lon = numeric(value.longitude)
  return typeof value.label === 'string' && Boolean(value.label.trim()) &&
    (value.countryCode === undefined || (typeof value.countryCode === 'string' && /^[A-Z]{2}$/.test(value.countryCode))) &&
    (value.autoLoad === undefined || typeof value.autoLoad === 'boolean') &&
    lat !== undefined && Math.abs(lat) <= 90 && lon !== undefined && Math.abs(lon) <= 180
}

async function getJson(url: URL, signal?: AbortSignal): Promise<unknown> {
  const controller = new AbortController()
  const abort = () => controller.abort()
  const timer = setTimeout(abort, 9000)
  signal?.addEventListener('abort', abort, { once: true })
  if (signal?.aborted) abort()
  try {
    const response = await fetch(url, {
      signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
    })
    if (!response.ok) throw new Error('The weather service is temporarily unavailable.')
    return await response.json()
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}

export async function findWeatherLocations(query: string): Promise<GardenWeatherLocation[]> {
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search')
  const name = query.trim()
  if (name.length < 2 || name.length > 80) throw new Error('Enter a suburb, town or postcode.')
  url.search = new URLSearchParams({ name, count: '8', language: 'en' }).toString()
  const response = await getJson(url)
  if (!record(response) || !Array.isArray(response.results)) return []
  return response.results.flatMap(value => {
    if (!record(value) || typeof value.name !== 'string') return []
    const label = [...new Set([value.name, value.admin1, value.country].filter((part): part is string => typeof part === 'string'))].join(', ')
    const location = { label, latitude: value.latitude, longitude: value.longitude,
      countryCode: typeof value.country_code === 'string' ? value.country_code.toUpperCase() : undefined }
    if (!isWeatherLocation(location)) return []
    return [{ ...location, latitude: Number(location.latitude.toFixed(3)), longitude: Number(location.longitude.toFixed(3)) }]
  })
}

export function readLocalForecast(response: unknown): LocalWeatherForecast {
  if (!record(response) || !record(response.current) || typeof response.current.time !== 'string' ||
    !record(response.daily) || !Array.isArray(response.daily.time)) throw new Error('The forecast service returned an unreadable forecast.')
  const { current, daily } = response
  const currentTime = String(current.time)
  const today = currentTime.slice(0, 10)
  if (!isCalendarDate(today)) throw new Error('The forecast service returned an invalid local date.')
  const hourly = record(response.hourly) ? response.hourly : {}
  const fromHour = currentTime.slice(0, 13) + ':00'
  const getDay = (name: string, index: number) => numeric(Array.isArray(daily[name]) ? daily[name][index] : undefined)
  const getHour = (name: string, index: number) => numeric(Array.isArray(hourly[name]) ? hourly[name][index] : undefined)
  return {
    current: {
      time: currentTime, temperature: numeric(current.temperature_2m), humidity: numeric(current.relative_humidity_2m),
      pressure: numeric(current.pressure_msl), wind: numeric(current.wind_speed_10m),
    },
    hours: (Array.isArray(hourly.time) ? hourly.time : []).flatMap((time, index) =>
      typeof time === 'string' && time >= fromHour ? [{
        time, temperature: getHour('temperature_2m', index), rainChance: getHour('precipitation_probability', index),
      }] : []).slice(0, 12),
    days: (daily.time as unknown[]).flatMap((date, index) => typeof date === 'string' && isCalendarDate(date) ? [{
      date, min: getDay('temperature_2m_min', index), max: getDay('temperature_2m_max', index),
      rain: getDay('precipitation_sum', index), rainChance: getDay('precipitation_probability_max', index),
    }] : []).filter(day => day.date >= today),
    completedDays: (daily.time as unknown[]).flatMap((date, index) =>
      typeof date === 'string' && isCalendarDate(date) && date < today ? [{
        date, minTemperatureC: getDay('temperature_2m_min', index),
        maxTemperatureC: getDay('temperature_2m_max', index), rainfallMm: getDay('rain_sum', index),
      }] : []),
  }
}

export async function loadLocalForecast(location: GardenWeatherLocation, signal?: AbortSignal): Promise<LocalWeatherForecast> {
  if (!isWeatherLocation(location)) throw new Error('Choose a valid suburb first.')
  const url = new URL('https://api.open-meteo.com/v1/forecast')
  url.search = new URLSearchParams({
    latitude: String(location.latitude), longitude: String(location.longitude), timezone: 'auto', forecast_days: String(LOCAL_FORECAST_DAYS),
    past_days: '7',
    current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,pressure_msl',
    hourly: 'temperature_2m,precipitation_probability',
    daily: 'temperature_2m_min,temperature_2m_max,rain_sum,precipitation_sum,precipitation_probability_max',
    temperature_unit: 'celsius', wind_speed_unit: 'kmh', precipitation_unit: 'mm',
  }).toString()
  return readLocalForecast(await getJson(url, signal))
}

export function forecastLocationKey(location: GardenWeatherLocation): string {
  return `${location.latitude},${location.longitude}`
}

export function shiftWeatherDate(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10)
}

export function weatherPeriodDefaults(from?: string, to?: string) {
  const first = from?.slice(0, 10)
  const last = to?.slice(0, 10)
  const today = localWeatherDate()
  const start = first && isCalendarDate(first) ? first : shiftWeatherDate(today, -30)
  const end = [last && isCalendarDate(last) ? last : today, today, shiftWeatherDate(start, 30)].sort()[0]
  return { start, end: end < start ? start : end }
}

export function isHistoricalWeatherRange(start: string, end: string, latest: string): boolean {
  return isCalendarDate(start) && isCalendarDate(end) && start >= HISTORICAL_WEATHER_START &&
    end <= latest && end >= start && Date.parse(end) - Date.parse(start) < HISTORICAL_WEATHER_MAX_DAYS * DAY_MS
}

export async function loadHistoricalWeather(location: GardenWeatherLocation, start: string, end: string,
  latest: string): Promise<HistoricalWeatherDay[]> {
  if (!isWeatherLocation(location) || !isHistoricalWeatherRange(start, end, latest)) {
    throw new Error('Choose a saved location and a valid past date range.')
  }
  const url = new URL('https://archive-api.open-meteo.com/v1/archive')
  url.search = new URLSearchParams({
    latitude: String(location.latitude), longitude: String(location.longitude), timezone: 'auto',
    start_date: start, end_date: end, daily: 'temperature_2m_min,temperature_2m_max,rain_sum',
    temperature_unit: 'celsius', precipitation_unit: 'mm',
  }).toString()
  const response = await getJson(url)
  if (!record(response) || !record(response.daily) || !Array.isArray(response.daily.time)) {
    throw new Error('The historical weather service returned an unreadable response.')
  }
  const { daily } = response
  const values = (name: string, i: number) => numeric(Array.isArray(daily[name]) ? daily[name][i] : undefined)
  const capturedAt = new Date().toISOString()
  return (daily.time as unknown[]).flatMap((date, i) => {
    if (typeof date !== 'string' || !isCalendarDate(date) || date < start || date > end) return []
    const minTemperatureC = values('temperature_2m_min', i)
    const maxTemperatureC = values('temperature_2m_max', i)
    const rainfallMm = values('rain_sum', i)
    if ([minTemperatureC, maxTemperatureC, rainfallMm].every(value => value === undefined)) return []
    return [{ source: 'open-meteo' as const, date, locationKey: forecastLocationKey(location), locationLabel: location.label, capturedAt,
      minTemperatureC, maxTemperatureC, rainfallMm }]
  })
}

let recent: { key: string; expires: number; forecast: LocalWeatherForecast } | undefined
const pending = new Map<string, Promise<LocalWeatherForecast>>()
const forecastListeners = new Set<() => void>()

// Passive only: Dashboard can show the forecast Weather already retrieved.
export function peekSharedLocalForecast(location?: GardenWeatherLocation): LocalWeatherForecast | undefined {
  return isWeatherLocation(location) && recent?.key === forecastLocationKey(location) && recent.expires > Date.now()
    ? recent.forecast : undefined
}

export function subscribeSharedLocalForecast(listener: () => void) {
  forecastListeners.add(listener)
  return () => { forecastListeners.delete(listener) }
}

export function loadSharedLocalForecast(location: GardenWeatherLocation): Promise<LocalWeatherForecast> {
  const key = forecastLocationKey(location)
  const cached = peekSharedLocalForecast(location)
  if (cached) return Promise.resolve(cached)
  const existing = pending.get(key)
  if (existing) return existing
  const request = loadLocalForecast(location).then(forecast => {
    recent = { key, expires: Date.now() + 10 * 60_000, forecast }
    forecastListeners.forEach(listener => listener())
    return forecast
  }).finally(() => pending.delete(key))
  pending.set(key, request)
  return request
}
