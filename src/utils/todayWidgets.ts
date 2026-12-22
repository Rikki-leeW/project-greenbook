import type { GardenData, HarvestRecord } from '../types'
import type { AppPage } from '../types/navigation'
import { months } from '../data/sowingWindows'
import { getCurrentSowingGroups } from '../data/sowingGuideCatalog'
import { supportedSowingRegion } from './placePlanting'

export const TODAY_WIDGETS = [
  { id: 'sowing', title: 'Ready to sow', description: 'Crop groups with a sowing window this month in your selected climate.', action: 'Open When to Sow', page: 'calendar' },
  { id: 'plans', title: 'Upcoming garden tasks', description: 'Saved plans still to do, from today through the next six days.', action: 'Open Calendar', page: 'calendar' },
  { id: 'harvest', title: 'Harvest this month', description: 'Harvest records and the total of the weights you recorded this month.', action: 'Open Harvests', page: 'harvest' },
  { id: 'trials', title: 'Garden trials', description: 'Your trials explicitly marked active.', action: 'Open Garden Trials', page: 'garden-trials' },
] as const satisfies readonly { id: string; title: string; description: string; action: string; page: AppPage }[]
export type TodayWidgetId = typeof TODAY_WIDGETS[number]['id']
export const TODAY_WIDGETS_KEY = 'gom-today-live-widgets-v1'
export const CLIMATE_KEY = 'sprig-sowing-climate'
export const DEFAULT_TODAY_WIDGETS: readonly TodayWidgetId[] = TODAY_WIDGETS.map(item => item.id)
const widgetIds = new Set<string>(DEFAULT_TODAY_WIDGETS)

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

export type WidgetValue = { value: string; unit: string; detail: string; action?: string; anchor?: string }

type DashboardData = Pick<GardenData, 'weatherLocation' | 'plans' | 'harvests' | 'gardenTrials'>
export function getTodayWidget(id: TodayWidgetId, garden: DashboardData, date: Date, climate: string): WidgetValue {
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
  const count = (garden.gardenTrials ?? []).filter(trial => trial.status === 'active').length
  return { value: String(count), unit: count === 1 ? 'active trial' : 'active trials',
    detail: count ? 'Marked active in Garden Trials.' : 'No active trials marked yet.' }
}
