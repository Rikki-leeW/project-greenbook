import { sprigNavigation, type SprigNavigationItem } from './appNavigation'

export const TODAY_SHORTCUTS_KEY = 'gom-today-shortcuts-v1'

const defaultNames: Record<string, string> = {
  'when-to-sow': 'What can I grow?',
  'garden-map': 'Map your garden',
}

export const todayShortcutGroups = [
  {
    id: 'quick-entry', title: 'Quick entries', items: [
      { id: 'quick-journal', label: 'Journal Entry', icon: '📖', status: 'live', note: 'Write a new journal entry' },
      { id: 'quick-plant', label: 'Add a plant', icon: '🌱', status: 'live', note: 'Start a new Plant Story' },
      { id: 'quick-harvest', label: 'Quick harvest', icon: '🧺', status: 'live', note: 'Record something you picked' },
      { id: 'quick-observation', label: 'Save a photo or note', icon: '📷', status: 'live', note: 'Capture an observation without filling in all the details' },
    ] satisfies SprigNavigationItem[],
  },
  ...sprigNavigation
    .map(section => ({
      ...section,
      items: section.items
        .filter(item => item.status === 'live' && item.page && item.page !== 'gate')
        .concat(section.id === 'garden-of-mine'
          ? [{ id: 'growing-recipes', label: 'Growing Recipes', icon: '🪴', status: 'live', page: 'library', libraryView: 'growing-recipes', note: 'Open your saved growing recipes' }]
          : []),
    })).filter(section => section.items.length > 0),
]

export const defaultTodayShortcuts = [
  'when-to-sow', 'quick-journal', 'quick-plant', 'quick-harvest', 'garden-map', 'quick-observation',
]
export const todayShortcutItems = new Map(todayShortcutGroups.flatMap(group => group.items.map(item => [item.id, item] as const)))

export function todayShortcutLabel(item: SprigNavigationItem): string {
  return defaultNames[item.id] ?? item.label
}

export function readTodayShortcuts(): string[] {
  try {
    const raw = localStorage.getItem(TODAY_SHORTCUTS_KEY)
    const values: unknown = raw === null ? null : JSON.parse(raw)
    if (Array.isArray(values)) {
      // Keep unavailable string IDs so an app update does not silently rewrite choices.
      return [...new Set(values.filter((id): id is string => typeof id === 'string'))]
    }
  } catch { /* Storage or older invalid preferences should not block Today. */ }
  return [...defaultTodayShortcuts]
}

export function saveTodayShortcuts(ids: string[]): boolean {
  try {
    localStorage.setItem(TODAY_SHORTCUTS_KEY, JSON.stringify(ids))
    return true
  } catch { return false }
}

// Discovery uses only deliberate Satchel opens on this device. Never inferred
// from garden records, copied into sync or sent to analytics.
const PIN_DISCOVERY_KEY = 'gom-today-pin-discovery-v1'
const dayMs = 86400000
const eligible = new Set([
  'plants', 'growing', 'compost', 'garden-journal', 'garden-trials', 'weather',
  'calendar-planning', 'when-to-sow', 'planting-soil-care', 'ask-sprig',
  'garden-notes', 'garden-almanac', 'garden-gallery', 'garden-library',
])
type Discovery = { days: Record<string, number[]>; dismissedUntil?: number; hidden: string[] }
function readPinDiscovery(): Discovery {
  const fallback = { days: {}, hidden: [] }
  try {
    const existing: Discovery = JSON.parse(localStorage.getItem(PIN_DISCOVERY_KEY) || 'null')
    if (!existing || typeof existing.days !== 'object' || !existing.days || !Array.isArray(existing.hidden)) return fallback
    return existing
  } catch { return fallback }
}
function writePinDiscovery(data: Discovery) {
  try { localStorage.setItem(PIN_DISCOVERY_KEY, JSON.stringify(data)) } catch { /* Optional local hint. */ }
}
function localDay(): number {
  const now = new Date()
  return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / dayMs)
}
function recentDays(values: unknown, today: number): number[] {
  return Array.isArray(values) ? [...new Set(values.filter((day): day is number =>
    Number.isInteger(day) && day >= today - 29 && day <= today))] : []
}
export function recordTodayPinUse(id: string) {
  if (!eligible.has(id) || readTodayShortcuts().includes(id)) return
  const discovery = readPinDiscovery()
  if (discovery.hidden.includes(id)) return
  const today = localDay()
  for (const key of Object.keys(discovery.days)) {
    const days = recentDays(discovery.days[key], today)
    if (days.length) discovery.days[key] = days
    else delete discovery.days[key]
  }
  const days = recentDays(discovery.days[id], today)
  if (days.includes(today)) return
  discovery.days[id] = [...days, today]
  writePinDiscovery(discovery)
}
export function readTodayPinSuggestion(pins: string[]): SprigNavigationItem | undefined {
  const discovery = readPinDiscovery()
  const today = localDay()
  if ((discovery.dismissedUntil ?? 0) > today) return
  let best: SprigNavigationItem | undefined
  let bestDays = 2
  for (const id of eligible) {
    if (pins.includes(id) || discovery.hidden.includes(id)) continue
    const count = recentDays(discovery.days[id], today).length
    if (count > bestDays) {
      best = todayShortcutItems.get(id)
      bestDays = count
    }
  }
  return best
}
export function dismissTodayPinSuggestion(id: string) {
  if (!eligible.has(id)) return
  const discovery = readPinDiscovery()
  discovery.hidden = [...new Set([...discovery.hidden, id])]
  discovery.dismissedUntil = localDay() + 14
  delete discovery.days[id]
  writePinDiscovery(discovery)
}
