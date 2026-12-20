// Names in this index are not recommendations or new sowing-window data.
import { moreVarieties } from './plantEncyclopaediaVarieties'
import { harvestVarietyEntries } from './harvestEstimates'
import { canonicalCropKey, cropKey } from './cropIdentity'

export type Variety = { name: string; group: string; source?: string; note?: string; aliases?: string[]; local?: boolean }
const diggers = 'https://www.diggers.com.au'
const seeds = 'https://www.theseedcollection.com.au'
const eden = 'https://www.edenseeds.com.au/collections/'
const cordylines = 'https://www.plantsforspaces.com.au/shop-plants-online/grasses-strappy-tufting/cordyline/'
const heliconias = 'https://www.bambooland.com.au/plants/heliconias/'
const names = (group: string, source: string, list: string): Variety[] => list.split('|').map(name => ({ name, group, source }))

export const varietiesByCrop: Readonly<Record<string, readonly Variety[]>> = {
  tomato: [
    {name: 'Genuwine F1', group: 'Slicing tomatoes', aliases: ['Genuwine', 'Heirloom Marriage Genuwine'], source: 'https://www.panamseed.com/Products/062006567031229/tomato-heirloom-marriage-genuwine/', note: 'A large red slicing tomato. This F1 hybrid crosses Costoluto Genovese with Brandywine.'},
    ...names('Slicing tomatoes', diggers + '/products/heirloom-tomato-seed-collection', "Mortgage Lifter|Black Krim|Rose de Berne|Jaune Flamme|Wapsipinicon Peach"),
    ...names('Slicing tomatoes', diggers + '/collections/tomato', "Aldo’s Oxheart|Greek Treasure|Jane’s Uzbek|Pink Queen|Rocco’s"),
    ...names('Slicing tomatoes', seeds + '/all-products?gg=2331&gn=Tomato+Seeds', 'Black Russian|Grosse Lisse|Green Zebra|Jubilee Yellow|Yellow Grosse Lisse|Black Zebra|Japanese Black Trifele'),
    ...names('Slicing tomatoes', 'https://www.panamseed.com/Products/062006567031229/tomato-heirloom-marriage-genuwine/', 'Brandywine|Costoluto Genovese'),
    {name:'Celebrity', group:'Slicing tomatoes'},
    ...names('Cherry and small-fruited tomatoes', diggers + '/products/heirloom-tomato-seed-collection', 'Tommy Toe|Lemon Drop'),
    ...names('Cherry and small-fruited tomatoes', seeds + '/all-products?gg=2331&gn=Tomato+Seeds', 'Black Cherry|Yellow Pear'),
    {name:'Sweet 100', group:'Cherry and small-fruited tomatoes'},
    ...names('Cherry and small-fruited tomatoes', seeds + '/Tomato-Sweetie', 'Sweetie'),
    ...names('Cherry and small-fruited tomatoes', seeds + '/tomato-tiny-tim', 'Tiny Tim'),
    ...names('Slicing tomatoes', seeds + '/tomato-tigerella', 'Tigerella'),
    {name:'Roma', group:'Paste and sauce tomatoes'},
    ...names('Paste and sauce tomatoes', seeds + '/Tomato-San-Marzano', 'San Marzano'),
  ],
  potato: [
    ...names('Seed potato varieties', diggers + '/collections/potatoes', 'Bintje|Carlingford|Desiree|Dutch Cream|Kennebec|King Edward|Kipfler|Nicola|Pink Fir Apple|Red Lady|Ruby Lou|Sapphire|Sebago|White Star'),
    ...names('Seed potato varieties', 'https://gardenexpress.com.au/products/certified-seed-potato-autumn-collection-2', 'Nadine|Royal Blue'),
    ...names('Seed potato varieties', 'https://www.hin.com.au/__data/assets/pdf_file/0012/176898/ViCSPA-HIF_FINAL.pdf#page=14', 'Red Rascal'),
  ],
  broccoli: [
    ...names('Heading and side-shoot broccoli', eden + 'broccoli', 'Di Cicco Early|Green Sprouting Calabrese|Waltham 29'),
    ...names('Heading and side-shoot broccoli', 'https://www.edenseeds.com.au/pages/seed-savers', 'Umpqua'),
    ...names('Commercial heading varieties', 'https://spssales.southpacificseeds.com.au/product/broccoli/', 'Alucia|Atomic|Aurora|Bravo|Brumby|Jarrah|Overland|Solitaire'),
    ...names('Sprouting broccoli', seeds + '/Broccoli-Purple-Sprouting', 'Purple Sprouting'),
  ],
  capsicum: [
    ...names('Bell capsicums', eden + 'capsicum', 'Californian Wonder|Chocolate'),
    ...names('Bell capsicums', seeds + '/all-products?gg=2243&gn=Capsicum+Seeds', 'Big Red|Mini Bell Chocolate|Mini Bell Red|Purple Beauty'),
    ...names('Long sweet capsicums', eden + 'capsicum', 'Marconi Golden|Marconi Red'),
    ...names('Long sweet capsicums', seeds + '/Capsicum-Sweet-Banana', 'Sweet Banana'),
  ],
  cordyline: [
    ...names('Cordyline australis varieties', cordylines, 'Pink Passion|Red Star'),
    ...names('Cordyline fruticosa varieties', cordylines, 'Hilo Rainbow|Kiwi'),
    ...names('Cordyline fruticosa varieties', 'https://kingdomhorticulture.com.au/products/cordyline-fruticosa-rubra', 'Rubra'),
    ...names('Australian native species', 'https://www.anpsa.org.au/APOL26/jun02-3.html', 'Cordyline petiolaris|Cordyline rubra|Cordyline stricta|Cordyline manners-suttoniae|Cordyline murchisoniae'),
  ],
  heliconia: [
    ...names('Named selections', heliconias, 'Fuchsia|Jamaica Dwarf'),
    ...names('Named selections', 'https://www.plantmark.com.au/heliconia-psittacorum-golden-torch', 'Golden Torch'),
    ...names('Named selections', 'https://www.plantmark.com.au/heliconia-psittacorum-lady-di', 'Lady Di'),
    ...names('Species', heliconias, 'Heliconia rostrata|Heliconia psittacorum'),
  ],
}

const namedEntries = new Map(harvestVarietyEntries.map(([label, estimate, aliases = []]) => {
  const parent = cropKey(label).endsWith(' beetroot') ? 'beetroot' : canonicalCropKey(label)
  const display = parent && cropKey(label).endsWith(' ' + parent) ? label.slice(0, -(parent.length + 1)) : label
  return [cropKey(label), { label, parent, display, aliases, source: estimate.source.url }] as const
}))
export const varietyParent = (name: string) => cropKey(name) === 'cherry tomato' ? 'tomato' : namedEntries.get(cropKey(name))?.parent === cropKey(name) ? undefined : namedEntries.get(cropKey(name))?.parent

export function builtInVarieties() {
  const index = new Map<string, Variety[]>(Object.entries(varietiesByCrop).map(([name, options]) => [name, [...options]]))
  for (const [crop, additions] of Object.entries(moreVarieties)) {
    const unique = new Map((index.get(crop) ?? []).map(option => [cropKey(option.name), option]))
    for (const option of additions) if (!unique.has(cropKey(option.name))) unique.set(cropKey(option.name), option)
    index.set(crop, [...unique.values()])
  }
  for (const item of namedEntries.values()) {
    if (!item.parent || item.parent === cropKey(item.label)) continue
    const options = index.get(item.parent) ?? []
    const existing = options.findIndex(option => cropKey(option.name) === cropKey(item.display))
    if (existing < 0) options.push({ name: item.display, group: 'Other named varieties', source: item.source, aliases: [item.label, ...item.aliases] })
    else options[existing] = { ...options[existing], source: options[existing].source ?? item.source, aliases: [...(options[existing].aliases ?? []), item.label, ...item.aliases] }
    index.set(item.parent, options)
  }
  return index
}

export function varietyTimingName(crop: string, variant: Variety) {
  return [...namedEntries.values()].find(item => item.parent === cropKey(crop) && cropKey(item.display) === cropKey(variant.name))?.label
}

export const compactPlantName = (name: string) => cropKey(name).replaceAll(' ', '')

function spellingDistance(left: string, right: string) {
  const grid = Array.from({ length: left.length + 1 }, (_, row) => [row])
  grid[0] = Array.from({ length: right.length + 1 }, (_, column) => column)
  for (let row = 1; row <= left.length; row++) {
    for (let column = 1; column <= right.length; column++) {
      grid[row][column] = Math.min(grid[row - 1][column] + 1, grid[row][column - 1] + 1,
        grid[row - 1][column - 1] + Number(left[row - 1] !== right[column - 1]))
      if (row > 1 && column > 1 && left[row - 1] === right[column - 2] && left[row - 2] === right[column - 1]) {
        grid[row][column] = Math.min(grid[row][column], grid[row - 2][column - 2] + 1)
      }
    }
  }
  return grid[left.length][right.length]
}

// Offer near matches only when the typed name returns nothing, and never
// use a spelling guess as an automatic selection or a growing profile.
export function suggestPlantSpellings(query: string, names: Iterable<string>) {
  const input = compactPlantName(query)
  if (input.length < 5 || input.length > 40) return []
  const max = input.length < 9 ? 1 : 2
  const found = new Map<string, { name: string; distance: number }>()
  for (const name of names) {
    const donor = compactPlantName(name)
    if (found.has(donor) || Math.abs(input.length - donor.length) > max || donor === input) continue
    const distance = spellingDistance(input, donor)
    if (distance <= max) found.set(donor, { name, distance })
  }
  return [...found.values()].sort((a, b) => a.distance - b.distance || a.name.localeCompare(b.name))
    .slice(0, 4).map(({ name }) => name)
}

export function varietyMatches(crop: string, variety: Variety, query: string) {
  const q = cropKey(query)
  const cropName = cropKey(crop)
  if (!q || q === cropName) return false
  return [variety.name, ...(variety.aliases ?? [])].some(label => {
    const name = cropKey(label)
    const compact = compactPlantName(query)
    return name === q || (q.length >= 3 && name.includes(q)) ||
      [name, cropName + ' ' + name, name + ' ' + cropName].some(label => compactPlantName(label) === compact)
  })
}
