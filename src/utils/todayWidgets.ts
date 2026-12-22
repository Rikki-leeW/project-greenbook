import type { GardenData, GardenWeatherReading, HarvestRecord } from '../types'
import type { AppPage } from '../types/navigation'
import { months } from '../data/sowingWindows'
import { getCurrentSowingGroups } from '../data/sowingGuideCatalog'
import { supportedSowingRegion } from './placePlanting'
import { effectiveWeatherMeasurements } from './weatherReadings'
import { formatWeatherDate, formatWeatherLocalTime } from './recordDate'
import { getCompostFillEstimate } from './compostFill'
import { dueWateringChecks } from './wateringChecks'
import { forecastLocationKey, isWeatherLocation, type LocalWeatherForecast } from './localWeatherForecast'

export const TODAY_WIDGETS = [
  { id: 'sowing', title: 'Ready to sow', description: 'Crop groups with a sowing window this month in your selected climate.', action: 'Open When to Sow', page: 'calendar' },
  { id: 'plans', title: 'Upcoming garden tasks', description: 'Saved plans still to do, from today through the next six days.', action: 'Open Calendar', page: 'calendar' },
  { id: 'harvest', title: 'Harvest this month', description: 'Harvest records and the total of the weights you recorded this month.', action: 'Open Harvests', page: 'harvest' },
  { id: 'trials', title: 'Garden trials', description: 'Your trials explicitly marked active.', action: 'Open Garden Trials', page: 'garden-trials' },
  { id: 'weather', title: 'Garden weather', description: 'A recent forecast already loaded, or your latest saved weather reading.', action: 'Open Garden Weather', page: 'weather' },
  { id: 'growing', title: 'Growing now', description: 'Plant Stories marked growing or harvesting.', action: 'Open Plants', page: 'plants' },
  { id: 'compost', title: 'Compost in progress', description: 'Started compost batches not finished or emptied.', action: 'Open Compost', page: 'compost' },
  { id: 'investigations', title: 'Open investigations', description: 'The garden questions you are still investigating.', action: 'Open Investigations', page: 'investigations' },
  { id: 'next-sowing', title: 'Next planned sowing', description: 'Your next saved sowing plan, not a suggested planting date.', action: 'Open Calendar', page: 'calendar' },
  { id: 'watering-check', title: 'Watering checks', description: 'Your saved soil-moisture checks due today or overdue.', action: 'Plan a watering check', page: 'calendar' },
  { id: 'date-calendar', title: 'Calendar', description: 'A small calendar of this month, with today marked.', action: 'Open Calendar', page: 'calendar' },
] as const satisfies readonly { id: string; title: string; description: string; action: string; page: AppPage }[]
export type TodayWidgetId = typeof TODAY_WIDGETS[number]['id']
export const TODAY_WIDGETS_KEY = 'gom-today-live-widgets-v1'
export const CLIMATE_KEY = 'sprig-sowing-climate'
export const DEFAULT_TODAY_WIDGETS: readonly TodayWidgetId[] = ['sowing', 'plans', 'harvest', 'trials']
const widgetIds = new Set<string>(TODAY_WIDGETS.map(item => item.id))

export function cleanTodayWidgets(value: unknown): TodayWidgetId[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((id): id is TodayWidgetId => typeof id === 'string' && widgetIds.has(id)))]
}

export function readTodayWidgets(): TodayWidgetId[] {
  try {
    const value = localStorage.getItem(TODAY_WIDGETS_KEY)
    return value == null ? [...DEFAULT_TODAY_WIDGETS] : cleanTodayWidgets(JSON.parse(value))
  } catch { return [...DEFAULT_TODAY_WIDGETS] }
}

export function saveTodayWidgets(items: TodayWidgetId[]): boolean {
  try { localStorage.setItem(TODAY_WIDGETS_KEY, JSON.stringify(cleanTodayWidgets(items))); return true }
  catch { return false }
}

export function moveTodayWidget(items: TodayWidgetId[], id: TodayWidgetId, offset: -1 | 1) {
  const index = items.indexOf(id), next = index + offset
  if (index < 0 || next < 0 || next >= items.length) return items
  const result = [...items]
  result.splice(index, 1)
  result.splice(next, 0, id)
  return result
}

export const localDashboardDay = (date: Date) => [
  date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0'),
].join('-')

function validDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(value + 'T12:00:00')
  return !Number.isNaN(+parsed) && localDashboardDay(parsed) === value
}

export function dashboardMonth(date: Date, locale?: string) {
  const year = date.getFullYear(), month = date.getMonth(), today = date.getDate()
  const first = new Date(year, month, 1, 12)
  const blank = (first.getDay() + 6) % 7 // Fixed Monday-first ordering; weekday headings make it explicit.
  const total = new Date(year, month + 1, 0, 12).getDate()
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'narrow' })
  const months = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' })
  return {
    today, dateKey: localDashboardDay(date), month: months.format(first),
    spoken: new Intl.DateTimeFormat(locale, { dateStyle: 'full' }).format(date),
    weekdays: Array.from({ length: 7 }, (_, i) => weekday.format(new Date(2024, 0, 1 + i, 12))),
    cells: Array.from({ length: Math.ceil((blank + total) / 7) * 7 }, (_, i) =>
      i >= blank && i < blank + total ? i - blank + 1 : null),
  }
}

export function readDashboardClimate(): string {
  try { return localStorage.getItem(CLIMATE_KEY) ?? '' }
  catch { return '' }
}

function recordedGrams(record: HarvestRecord) {
  const n = record.measurementAmount
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return undefined
  const grams = record.measurementUnit === 'gram' ? n : record.measurementUnit === 'kilogram' ? n * 1000 : undefined
  return grams !== undefined && Number.isFinite(grams) ? grams : undefined
}

export function formatKnownWeight(grams: number) {
  return grams >= 1000
    ? (grams / 1000).toLocaleString('en-AU', { maximumFractionDigits: 3 }) + ' kg'
    : grams.toLocaleString('en-AU', { maximumFractionDigits: 2 }) + ' g'
}

export type WidgetValue = { value: string; unit: string; detail: string; action?: string; anchor?: string; compact?: boolean; plan?: { id: string; date: string } }

type DashboardData = Pick<GardenData, 'weatherLocation' | 'plans' | 'harvests' | 'gardenTrials'> &
  Partial<Pick<GardenData, 'plantStories' | 'compost' | 'gardenInvestigations' | 'weatherReadings' | 'growingPlaces'>>
const weatherNumber = (value: number) => value.toLocaleString('en-AU', { maximumFractionDigits: 1 })
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

function temperatureRange(min: unknown, max: unknown) {
  if (finite(min) && finite(max) && min <= max) return { value: min === max ? weatherNumber(max) : weatherNumber(min) + '–' + weatherNumber(max), unit: '°C' }
  if (finite(max)) return { value: weatherNumber(max), unit: '°C max' }
  if (finite(min)) return { value: weatherNumber(min), unit: '°C min' }
}

function savedWeatherValue(reading: GardenWeatherReading) {
  const m = effectiveWeatherMeasurements(reading)
  const temp = temperatureRange(m.minTemperatureC, m.maxTemperatureC)
    ?? (finite(m.avgTemperatureC) ? { value: weatherNumber(m.avgTemperatureC), unit: '°C avg' } : undefined)
  if (finite(m.rainfallMm) && m.rainfallMm >= 0) return { value: weatherNumber(m.rainfallMm), unit: 'mm rain',
    secondary: temp ? temp.value + ' ' + temp.unit : undefined }
  return temp ? { ...temp, secondary: undefined } :
    finite(m.soilMoisturePercent) && m.soilMoisturePercent >= 0 && m.soilMoisturePercent <= 100
      ? { value: weatherNumber(m.soilMoisturePercent), unit: '% soil moisture', secondary: undefined } : undefined
}

function weatherWidget(garden: DashboardData, day: string, forecast?: LocalWeatherForecast): WidgetValue {
  const location = garden.weatherLocation
  if (forecast && isWeatherLocation(location)) {
    const time = forecast.current.time
    const modelDay = time.slice(0, 10)
    const daily = forecast.days.find(item => item.date === modelDay)
    const temp = temperatureRange(daily?.min, daily?.max)
    const rain = daily?.rainChance
    const hasRainChance = finite(rain) && rain >= 0 && rain <= 100
    if (validDay(modelDay) && (temp || hasRainChance)) {
      return { ...(temp ?? { value: String(rain), unit: '% rain chance' }), compact: true,
        detail: ['Forecast for ' + location.label, 'Open-Meteo · ' + formatWeatherLocalTime(time) + ' local',
          temp && hasRainChance ? rain + '% rain chance' : undefined].filter(Boolean).join(' · ') }
    }
  }
  const key = isWeatherLocation(location) ? forecastLocationKey(location) : undefined
  const readings = (garden.weatherReadings ?? []).filter(reading => validDay(reading.date) && reading.date <= day &&
    (!reading.historicalEstimate || !key || reading.historicalEstimate.locationKey === key))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
  for (const reading of readings) {
    const metric = savedWeatherValue(reading)
    if (!metric) continue
    const place = garden.growingPlaces?.find(item => item.id === reading.growingPlaceId)?.name
    const source = reading.historicalEstimate
      ? 'Open-Meteo · ' + reading.historicalEstimate.locationLabel : reading.sourceName
    return { value: metric.value, unit: metric.unit, compact: true, detail: [reading.historicalEstimate ? 'Saved historical estimate' : 'Last saved observation',
      formatWeatherDate(reading.date), source, place, metric.secondary].filter(Boolean).join(' · ') }
  }
  return isWeatherLocation(location)
    ? { value: '—', unit: 'No recent forecast', detail: location.label + ' · Choose Get forecast in Garden Weather.', action: 'Open Weather to update' }
    : { value: '—', unit: 'No saved reading', detail: 'Choose a suburb or town, or record a reading in Garden Weather.', action: 'Choose weather location' }
}

export function getTodayWidget(id: TodayWidgetId, garden: DashboardData, date: Date, climate: string, forecast?: LocalWeatherForecast): WidgetValue {
  const dateKey = localDashboardDay(date)
  const monthLabel = new Intl.DateTimeFormat('en-AU', { month: 'long' }).format(date)
  if (id === 'sowing') {
    const location = garden.weatherLocation
    const regionSupported = supportedSowingRegion(location) || (!location?.countryCode && location?.label === 'Approximate device location')
    if (!regionSupported) return { value: '—', unit: 'Local dates unavailable', detail: 'The Australian sowing calendar does not cover your saved region.', anchor: '#sprig-when-to-sow' }
    const groups = getCurrentSowingGroups(climate, months[date.getMonth()])
    if (!groups) return { value: '—', unit: 'Choose your climate', detail: 'Set an Australian growing climate in When to Sow.', action: 'Choose climate', anchor: '#sprig-when-to-sow' }
    return { value: String(groups.length), unit: groups.length === 1 ? 'crop group' : 'crop groups',
      detail: monthLabel + ' · ' + climate + (groups.length ? ' · Seasonal windows, not a spot-specific check.' : ' · No published sowing windows.'),
      anchor: '#sprig-when-to-sow?from=dashboard' }
  }
  if (id === 'plans') {
    const end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 6, 12)
    const endKey = localDashboardDay(end)
    const count = (garden.plans ?? []).filter(plan => plan.status === 'planned' && validDay(plan.date) && plan.date >= dateKey && plan.date <= endKey).length
    return { value: String(count), unit: count === 1 ? 'saved plan' : 'saved plans',
      detail: count ? 'Today through the next six days.' : 'No saved plans in the next seven days, including today.', anchor: '#sprig-calendar-home' }
  }
  if (id === 'harvest') {
    const harvests = garden.harvests.filter(record => validDay(record.date) && record.date.startsWith(dateKey.slice(0, 7)) && record.date <= dateKey)
    const weights = harvests.flatMap(record => recordedGrams(record) ?? [])
    const total = weights.reduce((sum, grams) => sum + grams, 0)
    const count = harvests.length
    return { value: String(count), unit: count === 1 ? 'harvest recorded' : 'harvests recorded',
      detail: !count ? 'Nothing logged in ' + monthLabel + ' yet.' : weights.length && Number.isFinite(total)
        ? formatKnownWeight(total) + ' known weight' + (weights.length < count ? ' · ' + weights.length + ' of ' + count + ' weighed' : '')
        : 'No total weight available.' }
  }
  if (id === 'trials') {
    const count = (garden.gardenTrials ?? []).filter(trial => trial.status === 'active').length
    return { value: String(count), unit: count === 1 ? 'active trial' : 'active trials',
      detail: count ? 'Marked active in Garden Trials.' : 'No active trials marked yet.' }
  }
  if (id === 'weather') return weatherWidget(garden, dateKey, forecast)
  if (id === 'growing') {
    const count = (garden.plantStories ?? []).filter(plant => !plant.isArchived && (plant.status === 'growing' || plant.status === 'harvesting')).length
    return { value: String(count), unit: count === 1 ? 'active Plant Story' : 'active Plant Stories',
      detail: count ? 'Marked growing or harvesting.' : 'No Plant Stories marked growing or harvesting yet.' }
  }
  if (id === 'compost') {
    const setups = new Map(garden.compost?.setups.map(setup => [setup.id, setup]))
    const active = (garden.compost?.batches ?? []).flatMap(batch => {
      const setup = setups.get(batch.setupId)
      if (!setup || !validDay(batch.started) || batch.started > dateKey || batch.finished || batch.emptied) return []
      const saved = getCompostFillEstimate(batch)
      const fill = saved && saved.recordedOn >= batch.started && saved.recordedOn <= dateKey ? saved : undefined
      const sealed = batch.sealed && validDay(batch.sealed) && batch.sealed >= batch.started && batch.sealed <= dateKey
        ? batch.sealed : undefined
      return [{ setup, batch, fill, sealed }]
    })
    const featured = active.sort((a, b) => Number(Boolean(b.fill)) - Number(Boolean(a.fill)) ||
      (b.fill?.recordedOn ?? b.sealed ?? b.batch.started).localeCompare(a.fill?.recordedOn ?? a.sealed ?? a.batch.started))[0]
    const count = active.length
    return { value: String(count), unit: count === 1 ? 'batch in progress' : 'batches in progress',
      detail: featured ? [
        featured.setup.name,
        featured.sealed ? 'Sealed / resting since ' + formatWeatherDate(featured.sealed) : featured.setup.continuous ? 'Continuous' : 'Filling',
        featured.fill ? 'Est. ' + featured.fill.percent + '% full on ' + formatWeatherDate(featured.fill.recordedOn) : 'Fullness not recorded',
      ].filter(Boolean).join(' · ') : 'No compost batches in progress.' }
  }
  if (id === 'investigations') {
    const count = (garden.gardenInvestigations ?? []).filter(investigation => investigation.status === 'open').length
    return { value: String(count), unit: count === 1 ? 'open investigation' : 'open investigations',
      detail: count ? 'Marked open in Garden Investigations.' : 'No garden investigations open.' }
  }
  if (id === 'watering-check') {
    const due = dueWateringChecks(garden.plans ?? [], dateKey)
    const late = due.filter(plan => plan.date < dateKey).length
    return { value: String(due.length), unit: due.length === 1 ? 'check due' : 'checks due',
      detail: !due.length ? 'No saved checks due. Check soil moisture before watering.'
        : [due.length > late ? (due.length - late) + ' today' : '', late ? late + ' overdue' : '', 'Check soil moisture before watering.'].filter(Boolean).join(' · '),
      plan: due[0] && { id: due[0].id, date: due[0].date } }
  }
  if (id === 'date-calendar') return { value: '', unit: '', detail: '', anchor: '#sprig-calendar-home' }
  const next = (garden.plans ?? []).filter(plan => plan.kind === 'sow' && plan.status === 'planned' &&
    validDay(plan.date) && plan.date >= dateKey).sort((a, b) => a.date.localeCompare(b.date))[0]
  const anchor = '#sprig-calendar-home'
  if (!next) return { value: '—', unit: 'Nothing scheduled', detail: 'No saved sowing plans from today onward.', anchor }
  const shortDate = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short',
    ...(next.date.slice(0, 4) !== dateKey.slice(0, 4) ? { year: 'numeric' } : {}) }).format(new Date(next.date + 'T12:00:00'))
  const crop = next.plannedPlant?.plantName?.trim() || next.title?.trim() || 'Saved sowing plan'
  const variety = next.plannedPlant?.variety?.trim()
  const quantity = next.plannedPlant?.quantity
  return { value: next.date === dateKey ? 'Today' : shortDate, unit: '', compact: true, anchor,
    detail: [crop, variety && variety !== crop ? variety : undefined,
      finite(quantity) && quantity > 0 ? 'Planned quantity: ' + quantity : undefined].filter(Boolean).join(' · ') }
}
