// Shared published sowing catalogue, so Dashboard and When to Sow use the same groups and windows.
import { harvestEstimateEntries } from './harvestEstimates'
import { climates, sowingRows, windowMonths } from './sowingWindows'
import { plantReferences, type PlantReference } from './plantEncyclopaedia'
import { varietyParent } from './plantVarieties'

type GuideEntry = { name: string; category: string; aliases: readonly string[]; windows?: readonly string[]; reference?: PlantReference; referenceOnly?: boolean }
const key = (name: string) => name.trim().toLowerCase().replace(/[-’']/g, ' ').replace(/\s+/g, ' ')
const entries = new Map<string, GuideEntry>()
for (const [name, , aliases = []] of harvestEstimateEntries) {
  entries.set(key(name), { name, aliases, category: 'Food crops' })
}
const alternateNames: Record<string, string> = {
  Amaranth: 'Leaf amaranth', Artichoke: 'Globe artichoke', Cress: 'Garden cress',
  Collards: 'Collard greens', 'Corn Salad': 'Corn salad', Potatoes: 'Potato',
}
for (const [name, category, ...windows] of sowingRows) {
  const match = key(alternateNames[name] ?? name)
  const existing = entries.get(match)
  const aliases = name === 'Peas' ? ['Snow pea', 'Snow peas', 'Sugar snap pea', 'Sugar snap peas', 'Garden pea', 'Garden peas'] : []
  entries.set(match, { name: existing?.name ?? name, category, aliases: [...(existing?.aliases ?? []), name, ...aliases], windows })
}
for (const name of ['Buckwheat', 'Crimson clover', 'Field peas', 'Forage oats', 'Vetch', 'LabLab', 'Phacelia']) {
  if (!entries.has(key(name))) entries.set(key(name), { name, category: 'Cover crops', aliases: [] })
}
for (const name of ['Impatiens', 'Lavender']) {
  if (!entries.has(key(name))) entries.set(key(name), { name, category: 'Flowers', aliases: [] })
}
for (const [name, aliases] of [
  ['Cordyline', ['cordylines', 'ti plant', 'palm lily', 'tropical foliage']],
  ['Heliconia', ['heliconias', 'lobster claw', 'tropical flowers']],
] as const) if (!entries.has(key(name))) entries.set(key(name), { name, category: 'Tropical ornamentals', aliases })
const referenceCategories = new Map<string, Set<string>>()
for (const reference of plantReferences) {
  const name = key(reference.name)
  const existing = entries.get(name)
  const extraCategories = referenceCategories.get(name) ?? new Set<string>()
  extraCategories.add(reference.category)
  referenceCategories.set(name, extraCategories)
  entries.set(name, existing ? {
    ...existing, referenceOnly: existing.referenceOnly ?? existing.category === 'Tropical ornamentals',
    reference: reference.plantingStock || !existing.reference ? reference : existing.reference,
    aliases: [...new Set([...existing.aliases, ...reference.aliases])],
  } : { name: reference.name, category: reference.category, aliases: reference.aliases, reference, referenceOnly: true })
}
const guide = Array.from(entries.values()).sort((a, b) => a.name.localeCompare(b.name))

export const sowingGuideKey = key
export const sowingGuideEntries = guide
export const sowingGuideEntriesByKey = entries
export const sowingReferenceCategories = referenceCategories
export type { GuideEntry }

export function guideEntryInMonth(entry: GuideEntry, climateIndex: number, month: string) {
  return climateIndex >= 0 && windowMonths(entry.windows?.[climateIndex] ?? '').includes(month)
}

export function getCurrentSowingGroups(climate: string, month: string) {
  const index = climates.findIndex(zone => zone === climate)
  if (index < 0) return undefined
  return guide.filter(entry => !varietyParent(entry.name) && guideEntryInMonth(entry, index, month))
}
