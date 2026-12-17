import { harvestEstimateEntries } from './harvestEstimates'
import { sowingRows } from './sowingWindows'

export const cropKey = (name: string) => name.normalize('NFKD').replace(/\p{M}/gu, '')
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ')

const familyGroups: Readonly<Record<string, readonly string[]>> = {
  nightshade: ['potato', 'tomato', 'capsicum', 'chilli', 'eggplant', 'tomatillo'],
  'morning glory': ['sweet potato'],
  brassica: ['broccoli', 'cauliflower', 'cabbage', 'kale', 'radish', 'rocket', 'mizuna', 'pak choi', 'bok choy', 'chinese cabbage', 'brussels sprouts', 'collard greens', 'kohlrabi', 'turnip', 'mustard greens'],
  cucurbit: ['cucumber', 'pumpkin', 'squash', 'zucchini', 'melon', 'watermelon', 'rockmelon', 'cantaloupe', 'cucamelon', 'bitter melon'],
  legume: ['peas', 'field peas', 'bush beans', 'climbing beans', 'broad beans', 'cowpea', 'yard long bean', 'soybean', 'lablab', 'lupin'],
  allium: ['onion', 'spring onion', 'garlic', 'leek', 'chives', 'shallot', 'garlic chives'],
  'carrot family': ['carrot', 'parsnip', 'celery', 'celeriac', 'parsley', 'coriander', 'dill', 'fennel', 'chervil'],
}
const families = new Map(Object.entries(familyGroups).flatMap(([family, names]) => names.map(name => [name, family] as const)))
const primary = new Set([...families.keys(), 'papaya', 'lettuce', 'spinach', 'silverbeet', 'strawberry', 'basil', 'alyssum'])
const compounds = [...primary].sort((a, b) => b.length - a.length)
const supportedAliasGroups: Readonly<Record<string, readonly string[]>> = {
  potato: ['potatoes', 'seed potato', 'white potato', 'sebago', 'dutch cream'],
  'sweet potato': ['sweet potatoes', 'kumara'],
  peas: ['pea', 'garden pea', 'garden peas', 'snow pea', 'snow peas', 'snap pea', 'snap peas', 'sugar snap pea', 'sugar snap peas', 'shelling pea', 'shelling peas'],
  tomato: ['tomatoes', 'cherry tomatoes'],
  chilli: ['chillies', 'jalapeno', 'long red slim cayenne'],
  'spring onion': ['spring onions', 'green onion', 'green onions', 'scallion', 'scallions'],
  onion: ['onions', 'bulb onion'],
  lettuce: ['head lettuce', 'leaf lettuce'],
  spinach: ['baby spinach'],
  rocket: ['arugula', 'salad rocket'],
  radish: ['radishes'],
  alyssum: ['sweet alyssum'],
  papaya: ['pawpaw', 'papayas'],
}
const sameNames = new Map(Object.entries(supportedAliasGroups).flatMap(([parent, list]) => list.map(alias => [alias, parent] as const)))
const ambiguousNames: ReadonlyMap<string, readonly string[]> = new Map([
  // The bare name is used by both a registered potato and a commercial papaya cultivar.
  ['red lady', ['potato', 'papaya']],
])
const catalogue = new Map<string, Set<string>>()
const parentInCatalogueLabel = (key: string) => compounds.find(crop => key.startsWith(crop + ' ') || key.endsWith(' ' + crop))
for (const [name, , aliases = []] of harvestEstimateEntries) {
  const key = cropKey(name)
  const parent = sameNames.get(key) ?? (primary.has(key) ? key : parentInCatalogueLabel(key) ?? key)
  for (const label of [name, ...aliases]) {
    const normalized = cropKey(label)
    const parents = catalogue.get(normalized) ?? new Set<string>()
    parents.add(parent)
    catalogue.set(normalized, parents)
  }
}
for (const [name] of sowingRows) {
  const key = cropKey(name)
  if (!catalogue.has(key)) catalogue.set(key, new Set([sameNames.get(key) ?? key]))
}

export function cropIdentityOptions(name: string): readonly string[] {
  const key = cropKey(name)
  if (!key) return []
  const ambiguous = ambiguousNames.get(key)
  if (ambiguous) return ambiguous
  const alias = sameNames.get(key)
  if (alias || primary.has(key)) return [alias ?? key]
  return [...(catalogue.get(key) ?? [])]
}

export function canonicalCropKey(name: string): string | undefined {
  const choices = cropIdentityOptions(name)
  if (choices.length === 1) return choices[0]
  if (choices.length > 1) return undefined
  const key = cropKey(name)
  // Explicit crop words, as in 'Red Lady potato', provide context. A bare unknown variety does not.
  const known = parentInCatalogueLabel(key)
  return known
}

export function cropFamilyFor(name: string) {
  const key = canonicalCropKey(name)
  return key ? families.get(key) : undefined
}

export function sameCrop(a: string, b: string) {
  const left = canonicalCropKey(a), right = canonicalCropKey(b)
  return Boolean(left && right && left === right) || (cropKey(a) === cropKey(b) && Boolean(cropKey(a)))
}

export function cropMatchesQuery(labels: readonly string[], query: string) {
  const q = cropKey(query)
  if (!q) return true
  if (labels.some(label => cropKey(label).includes(q))) return true
  const candidates = cropIdentityOptions(query)
  const explicit = canonicalCropKey(query)
  return labels.some(label => {
    const crop = canonicalCropKey(label)
    return crop && (candidates.includes(crop) || crop === explicit)
  })
}
