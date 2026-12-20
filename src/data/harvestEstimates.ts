import type { PlantHarvestTimingMode, PlantHarvestTimingUnit, StartMethod } from '../types'

type Range = readonly [number, number]
export type HarvestEstimateReference = 'sown' | 'planted' | 'planted-out'

interface TimingSource {
  label: string
  url: string
}

interface CropTiming {
  mode: PlantHarvestTimingMode
  source: TimingSource
  seed?: Range
  seedSource?: TimingSource
  seedNote?: string
  transplant?: Range
  nursery?: Range
  planting?: { methods: readonly StartMethod[]; range: Range }
  unit?: PlantHarvestTimingUnit
  transplantHeadStartDays?: number
}

type CropEntry = readonly [name: string, timing: CropTiming, aliases?: readonly string[]]

const minnesota = { label: 'University of Minnesota Extension', url: 'https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/crop-and-field-planning-tools-vegetable-farmers#crop-specifics' }
const texas = { label: 'Texas A&M AgriLife Extension', url: 'https://agrilifeextension.tamu.edu/library/gardening/texas-home-vegetable-gardening-guide/' }
const lettuce = { label: 'NC State Extension', url: 'https://content.ces.ncsu.edu/lettuce' }
const utah = { label: 'Utah State University Extension', url: 'https://extension.usu.edu/yardandgarden/files/home-vegetable-garden.pdf' }
const california = { label: 'University of California Cooperative Extension', url: 'https://ucanr.edu/media/270225' }
const missouri = { label: 'University of Missouri Extension', url: 'https://extension.missouri.edu/publications/mg6' }
const mango = { label: 'Queensland Department of Primary Industries', url: 'https://era.daf.qld.gov.au/1647/3/2que-mango.pdf#page=5' }
const passionfruit = { label: 'NT Government', url: 'https://nt.gov.au/environment/home-gardens/growing-vegetables-at-home/passionfruit' }
const pineapple = { label: 'University of Florida IFAS Extension', url: 'https://edis.ifas.ufl.edu/publication/MG055' }
const pawpaw = { label: 'NT Government', url: 'https://nt.gov.au/environment/home-gardens/growing-vegetables-at-home/papaya' }
const rosemary = { label: 'Johnny’s Selected Seeds', url: 'https://www.johnnyseeds.com/growers-library/herbs/rosemary/rosemary-key-growing-information.html' }
const bokChoy = { label: 'Planting Organics', url: 'https://plantingorganics.com.au/products/bok-choy-heirloom-seeds' }

function seedCollection(path: string): TimingSource {
  return { label: 'The Seed Collection (Australia)', url: `https://www.theseedcollection.com.au/${path}` }
}

const australia = seedCollection('assets/files/TheSeedCollection-%20Sowing%20Chart.pdf#page=2')

const firstPick = 'production-start'
const mature = 'maturity-window'
const savedFruitSeedNote = 'A plant grown from saved seed may produce fruit different from its parent.'

function fromSeed(range: Range, source: TimingSource, mode: PlantHarvestTimingMode = mature): CropTiming {
  return { mode, source, seed: range }
}

function fromTransplant(range: Range, nursery: Range, source: TimingSource, mode: PlantHarvestTimingMode = mature): CropTiming {
  return { mode, source, transplant: range, nursery }
}

function fromPlanting(
  range: Range,
  source: TimingSource,
  methods: readonly StartMethod[],
  mode: PlantHarvestTimingMode = mature,
  unit?: PlantHarvestTimingUnit,
): CropTiming {
  return { mode, source, planting: { methods, range }, unit }
}

const fruitStockMethods: readonly StartMethod[] = ['bought-plant', 'seedling']
const seedPotatoMethods: readonly StartMethod[] = ['seed-potato', 'tuber']

// General crop ranges, with additional nursery time only when the source
// distinguishes sowing from transplanting. Ranges are days unless noted.
const crops: readonly CropEntry[] = [
  ['Leaf amaranth', fromSeed([50, 60], australia, firstPick), ['edible amaranth']],
  ['Asparagus', {
    ...fromPlanting([730, 730], texas, ['division', 'bought-plant'], firstPick, 'months'),
    seed: [1460, 1460],
    seedSource: { label: 'Oregon State University Extension', url: 'https://extension.oregonstate.edu/news/growing-asparagus-takes-patience-rewards-gardeners-years' },
  }],
  ['Beetroot', { ...fromTransplant([40, 55], [24, 24], minnesota), seed: [50, 55] }, ['beet', 'beets', 'beetroots']],
  ['Bok choy', fromSeed([40, 60], bokChoy), ['pak choi', 'pak choy', 'bok choi', 'bokchoy']],
  ['Broad beans', fromSeed([90, 150], australia, firstPick), ['broad bean', 'fava bean', 'fava beans']],
  ['Broccoli', fromTransplant([55, 75], [28, 42], utah)],
  ['Brussels sprouts', fromTransplant([90, 100], [28, 42], utah), ['brussel sprouts', 'brussels sprout']],
  ['Cabbage', fromTransplant([50, 100], [21, 28], minnesota), ['cabbages']],
  ['Chinese cabbage', fromSeed([60, 80], australia), ['napa cabbage', 'wombok']],
  ['Carrot', fromSeed([70, 120], australia), ['carrots']],
  ['Baby carrot', fromSeed([35, 35], minnesota), ['baby carrots']],
  ['Cauliflower', fromTransplant([60, 95], [28, 42], utah), ['cauliflowers']],
  ['Celery', fromTransplant([100, 125], [70, 84], utah)],
  ['Celeriac', fromSeed([90, 140], australia)],
  ['Collard greens', fromTransplant([75, 80], [21, 28], minnesota, firstPick), ['collard', 'collards']],
  ['Garden cress', fromSeed([30, 60], australia, firstPick), ['cress']],
  ['Cucumber', { ...fromTransplant([40, 60], [28, 28], minnesota, firstPick), seed: [60, 90], seedSource: australia }, ['cucumbers']],
  ['Daikon', fromSeed([60, 60], seedCollection('Radish-Daikon')), ['daikon radish', 'white daikon']],
  ['Eggplant', fromTransplant([50, 70], [28, 35], minnesota, firstPick), ['eggplants', 'aubergine', 'aubergines']],
  ['Endive', fromSeed([80, 100], utah), ['endives']],
  ['Garlic', fromPlanting([140, 150], texas, ['bulb']), ['garlic clove']],
  ['Green beans', fromSeed([45, 70], texas, firstPick), ['green bean', 'beans', 'bean', 'snap beans', 'string beans']],
  ['Bush beans', fromSeed([50, 80], australia, firstPick), ['bush bean', 'bush snap beans']],
  ['Climbing beans', fromSeed([70, 85], australia, firstPick), ['climbing bean', 'pole bean', 'pole beans']],
  ['Globe artichoke', fromSeed([290, 400], australia, firstPick), ['artichoke', 'globe artichokes']],
  ['Cowpea', fromSeed([60, 70], texas, firstPick), ['cowpeas', 'black-eyed pea', 'black-eyed peas', 'southern peas']],
  ['Lima beans', fromSeed([65, 85], texas, firstPick), ['lima bean', 'butter bean', 'butter beans']],
  ['Kale', { ...fromTransplant([40, 50], [21, 21], minnesota, firstPick), seed: [50, 70], seedSource: australia }],
  ['Kohlrabi', fromSeed([55, 75], texas)],
  ['Leek', fromTransplant([100, 130], [42, 56], utah), ['leeks']],
  ['Lettuce', { mode: mature, source: lettuce, seed: [50, 80], transplant: [30, 70] }, ['lettuces']],
  ['Head lettuce', { mode: mature, source: lettuce, seed: [70, 80], transplant: [60, 70] }],
  ['Leaf lettuce', { mode: firstPick, source: lettuce, seed: [50, 60], transplant: [30, 45] }, ['loose leaf lettuce', 'loose-leaf lettuce']],
  ['Mustard greens', fromSeed([30, 40], texas, firstPick), ['leaf mustard']],
  ['Rocket', fromSeed([25, 45], minnesota, firstPick), ['arugula', 'salad rocket']],
  ['Mesclun', fromSeed([25, 45], minnesota, firstPick), ['salad mix', 'mixed salad greens']],
  ['Mizuna', fromSeed([35, 50], australia, firstPick), ['japanese mustard greens']],
  ['Okra', fromSeed([55, 65], texas, firstPick), ['lady fingers', "lady's fingers"]],
  ['Onion', { ...fromTransplant([90, 100], [42, 56], utah), seed: [160, 230], seedSource: australia, planting: { methods: ['bulb'], range: [90, 100] } }, ['onions', 'bulb onion', 'bulb onions']],
  ['Parsnip', fromSeed([120, 140], australia), ['parsnips']],
  ['Garden peas', fromSeed([55, 90], texas, firstPick), ['pea', 'peas', 'garden pea', 'shelling peas', 'english peas']],
  ['Sugar snap peas', fromSeed([50, 65], minnesota, firstPick), ['snap pea', 'snap peas', 'sugar snap pea']],
  ['Potato', fromPlanting([100, 130], utah, seedPotatoMethods), ['potatoes', 'seed potato', 'white potato']],
  ['Sweet potato', fromPlanting([100, 130], texas, ['cutting', 'sucker', ...fruitStockMethods]), ['sweet potatoes', 'kumara', 'kūmara']],
  ['Pumpkin', fromSeed([100, 140], australia), ['pumpkins']],
  ['Radish', fromSeed([25, 40], texas), ['radishes']],
  ['Watermelon radish', fromSeed([50, 50], minnesota)],
  ['Spinach', fromSeed([30, 40], minnesota, firstPick), ['english spinach']],
  ['Swede', fromSeed([70, 90], australia), ['swedes', 'rutabaga']],
  ['Silverbeet', fromSeed([45, 55], texas, firstPick), ['silver beet', 'swiss chard', 'chard']],
  ['Sweetcorn', fromSeed([70, 90], texas), ['corn', 'sweet corn', 'maize']],
  ['Turnip', fromSeed([30, 60], texas), ['turnips']],
  ['Turnip greens', fromSeed([30, 30], texas, firstPick)],
  ['Tatsoi', fromSeed([21, 45], seedCollection('Tatsoi'), firstPick), ['tat choy', 'rosette pak choi']],
  ['Winter squash', { ...fromTransplant([75, 80], [14, 21], minnesota), seed: [85, 100], seedSource: texas }, ['winter squashes']],
  ['Zucchini', { ...fromTransplant([50, 55], [21, 28], minnesota, firstPick), seed: [50, 60], seedSource: texas }, ['zucchinis', 'courgette', 'courgettes', 'summer squash']],
  ['Capsicum', fromTransplant([50, 70], [35, 50], minnesota, firstPick), ['capsicums', 'bell pepper', 'bell peppers', 'sweet pepper', 'sweet peppers']],
  ['Chilli', fromTransplant([58, 79], [42, 70], utah, firstPick), ['chillies', 'chili', 'chilies', 'hot pepper', 'chilli pepper']],
  ['Tomatillo', fromTransplant([50, 70], [28, 35], minnesota, firstPick), ['tomatillos']],
  ['Tomato', { ...fromTransplant([50, 85], [28, 35], minnesota, firstPick), seed: [80, 120], seedSource: australia }, ['tomatoes']],
  ['Cherry tomato', fromTransplant([50, 70], [28, 35], minnesota, firstPick), ['cherry tomatoes']],
  ['Rockmelon', { ...fromTransplant([70, 85], [14, 21], minnesota), seed: [100, 120], seedSource: australia }, ['rock melon', 'cantaloupe', 'muskmelon']],
  ['Watermelon', { ...fromTransplant([85, 90], [21, 28], minnesota), seed: [70, 120], seedSource: australia }, ['watermelons']],
  ['Chinsaga', fromSeed([20, 30], minnesota, firstPick), ['spider plant vegetable', 'african spider plant']],
  ['Molokhia', fromSeed([30, 40], minnesota, firstPick), ['jute mallow', 'molokheya']],
  ['Basil', fromSeed([68, 68], california, firstPick), ['sweet basil']],
  ['Borage', fromSeed([50, 60], california, firstPick)],
  ['Chamomile', fromSeed([60, 65], california, firstPick), ['camomile']],
  ['Chervil', fromSeed([60, 70], seedCollection('5-unique-plants-to-spice-up-your-herb-garden'), firstPick)],
  ['Chives', fromSeed([60, 90], seedCollection('growguide/chive-seeds'), firstPick)],
  ['Coriander', {
    ...fromSeed([30, 42], {
      label: 'Coriander Crop Management Tips',
      url: 'https://themimu.info/sites/themimu.info/files/assessment_file_attachments/croptipseng.pdf#page=37',
    }, firstPick),
    transplantHeadStartDays: 14,
  }, ['cilantro', 'coriander leaf', 'coriander leaves', 'coriander herb', 'coriander plant', 'coriander seedling', 'coriander seedlings']],
  ['Lemon balm', fromSeed([60, 70], seedCollection('growguide/lemon-balm-seeds'), firstPick)],
  ['Lovage', fromSeed([90, 90], seedCollection('growguide/lovage-seeds'), firstPick)],
  ['Sweet marjoram', fromSeed([80, 95], seedCollection('Marjoram-Sweet'), firstPick), ['marjoram']],
  ['Peppermint', fromSeed([85, 95], seedCollection('Peppermint'), firstPick), ['pepper mint']],
  ['Green shiso', fromSeed([70, 70], seedCollection('Perilla-Green'), firstPick), ['shiso', 'green perilla', 'perilla']],
  ['Russian tarragon', fromSeed([90, 100], seedCollection('growguide/tarragon-seeds'), firstPick)],
  ['Sage', fromSeed([60, 90], seedCollection('growguide/sage-seeds'), firstPick), ['common sage', 'garden sage', 'culinary sage']],
  ['Sorrel', fromSeed([60, 60], seedCollection('Sorrel-p'), firstPick), ['garden sorrel', 'common sorrel']],
  ['Dill', fromSeed([40, 45], california, firstPick)],
  ['Fennel', fromSeed([50, 80], california, firstPick)],
  ['Garlic chives', fromSeed([60, 90], seedCollection('garlic-chives-p'), firstPick), ['chinese chives']],
  ['Greek oregano', fromSeed([85, 100], seedCollection('Oregano-Greek'), firstPick), ['oregano']],
  ['Parsley', fromSeed([70, 90], texas, firstPick), ['flat-leaf parsley', 'curly parsley']],
  ['Rosemary', fromSeed([80, 100], rosemary, firstPick)],
  ['Summer savoury', fromSeed([50, 60], california, firstPick), ['summer savory']],
  ['Thyme', fromSeed([90, 95], california, firstPick), ['common thyme']],
]

const fruit: readonly CropEntry[] = [
  ['Apple', {
    ...fromPlanting([1095, 2555], missouri, fruitStockMethods, firstPick, 'months'),
    seed: [1460, 5475],
    seedSource: { label: 'University of Florida IFAS Extension', url: 'https://blogs.ifas.ufl.edu/hosdept/2023/11/05/avoiding-the-heartbreaks-of-seed-saving/' },
    seedNote: savedFruitSeedNote,
  }, ['apples', 'apple tree']],
  ['Dwarf apple', fromPlanting([1095, 1095], missouri, fruitStockMethods, firstPick, 'months'), ['dwarf apple tree']],
  ['Pear', fromPlanting([1825, 2920], missouri, fruitStockMethods, firstPick, 'months'), ['pears', 'pear tree']],
  ['Peach', fromPlanting([730, 1460], missouri, fruitStockMethods, firstPick, 'months'), ['peaches', 'peach tree']],
  ['Plum', fromPlanting([1460, 2190], missouri, fruitStockMethods, firstPick, 'months'), ['plums', 'plum tree']],
  ['Sour cherry', fromPlanting([1095, 1825], missouri, fruitStockMethods, firstPick, 'months'), ['tart cherry', 'sour cherry tree']],
  ['Grape', {
    ...fromPlanting([1095, 1095], missouri, fruitStockMethods, firstPick, 'months'),
    seed: [1095, 1825],
    seedSource: { label: 'Cornell AgriTech grape breeding', url: 'https://cals.cornell.edu/news/2017/12/perfect-pairing' },
    seedNote: `Some seedlings take longer. ${savedFruitSeedNote}`,
  }, ['grapes', 'grapevine']],
  ['Strawberry', fromPlanting([60, 365], missouri, [...fruitStockMethods, 'division', 'sucker'], firstPick), ['strawberries']],
  ['Day-neutral strawberry', fromPlanting([60, 90], missouri, [...fruitStockMethods, 'division', 'sucker'], firstPick), ['day neutral strawberry']],
  ['Everbearing strawberry', fromPlanting([90, 120], missouri, [...fruitStockMethods, 'division', 'sucker'], firstPick)],
  ['Alpine strawberry', fromSeed([140, 160], seedCollection('Strawberry-Alpine'), firstPick), ['alpine strawberries', 'strawberry alpine']],
  ['Raspberry', fromPlanting([150, 365], missouri, [...fruitStockMethods, 'sucker'], firstPick, 'months'), ['raspberries']],
  ['Blackberry', fromPlanting([365, 365], missouri, fruitStockMethods, firstPick, 'months'), ['blackberries']],
  ['Blueberry', fromPlanting([730, 1095], missouri, fruitStockMethods, firstPick, 'months'), ['blueberries']],
  ['Wild blueberry', {
    ...fromSeed([730, 730], {
      label: 'University of Maine Cooperative Extension',
      url: 'https://extension.umaine.edu/blueberries/resources/growing-blueberries-from-seed/',
    }, firstPick),
    unit: 'months',
    seedNote: 'The first harvest may be just a few berries.',
  }, ['lowbush blueberry', 'wild blueberries', 'lowbush blueberries']],
  ['Cape gooseberry', fromSeed([140, 160], australia, firstPick), ['goldenberry', 'physalis peruviana']],
  ['Mango', {
    ...fromPlanting([730, 1095], mango, ['bought-plant'], firstPick, 'months'),
    seed: [1095, 2190],
    seedSource: { label: 'USDA mango growing guide', url: 'https://plants.sc.egov.usda.gov/DocumentLibrary/plantguide/pdf/cs_main3.pdf#page=3' },
    seedNote: savedFruitSeedNote,
  }, ['mangoes', 'mango tree']],
  ['Grafted mango', fromPlanting([730, 1095], mango, ['bought-plant'], firstPick, 'months')],
  ['Passionfruit', {
    ...fromPlanting([180, 180], passionfruit, fruitStockMethods, firstPick, 'months'),
    seed: [365, 548],
    seedSource: { label: 'California Rare Fruit Growers', url: 'https://www.growables.org/information/TropicalFruit/documents/PassCRFG1990.pdf#page=12' },
    seedNote: 'This is a guide to first fruit in favourable conditions. Cool weather or poor pollination can delay it.',
  }, ['passion fruit', 'passionfruit vine', 'passion fruit vine']],
  ['Papaya', fromSeed([270, 360], pawpaw, firstPick), ['pawpaw', 'papayas']],
  ['Pineapple', fromPlanting([540, 720], pineapple, ['bought-plant', 'sucker', 'cutting'], mature, 'months'), ['pineapples']],
]

// Named varieties are matched within their crop, including when the gardener
// uses the separate variety field. Do not apply these figures to other crops.
export const harvestVarietyEntries: readonly CropEntry[] = [
  ['Packman broccoli', fromTransplant([55, 55], [28, 42], utah), ['broccoli packman']],
  ['Premium Crop broccoli', fromTransplant([65, 65], [28, 42], utah), ['broccoli premium crop']],
  ['Jade Cross Brussels sprouts', fromTransplant([90, 90], [28, 42], utah), ['brussels sprouts jade cross']],
  ['Golden Acre cabbage', fromTransplant([58, 58], [28, 42], utah), ['cabbage golden acre']],
  ['Ruby Ball cabbage', fromTransplant([70, 70], [28, 42], utah), ['cabbage ruby ball']],
  ['Early Snowball cauliflower', fromTransplant([52, 52], [28, 42], utah), ['cauliflower early snowball']],
  ['Scarlet Nantes carrot', fromSeed([68, 68], utah), ['carrot scarlet nantes']],
  ['Danvers Half Long carrot', fromSeed([73, 73], utah), ['carrot danvers half long']],
  ['Cylindra beetroot', fromSeed([60, 60], utah), ['beetroot cylindra', 'beet cylindra']],
  ['Detroit Dark Red beetroot', fromSeed([63, 63], utah), ['beetroot detroit dark red']],
  ['Bush Pickle cucumber', fromSeed([45, 45], utah, firstPick), ['cucumber bush pickle']],
  ['Marketmore 76 cucumber', fromSeed([58, 58], utah, firstPick), ['cucumber marketmore 76']],
  ['Ichiban eggplant', fromTransplant([58, 58], [56, 70], utah, firstPick), ['eggplant ichiban']],
  ['Purple Vienna kohlrabi', fromSeed([50, 50], utah), ['kohlrabi purple vienna']],
  ['Buttercrunch lettuce', fromSeed([64, 64], utah), ['lettuce buttercrunch']],
  ['Red Sails lettuce', fromSeed([45, 45], utah, firstPick), ['lettuce red sails']],
  ['Walla Walla onion', fromSeed([90, 90], utah), ['onion walla walla']],
  ['Jalapeño', fromTransplant([75, 75], [42, 70], utah, firstPick), ['jalapeno', 'chilli jalapeno', 'chilli jalapeño']],
  ['Long Red Slim cayenne', fromTransplant([72, 72], [42, 70], utah, firstPick), ['chilli long red slim cayenne']],
  ['Russet Burbank potato', fromPlanting([125, 125], utah, seedPotatoMethods), ['potato russet burbank']],
  ['Roma tomato', fromTransplant([75, 75], [28, 42], utah, firstPick), ['tomato roma']],
  ['Sweet 100 tomato', fromTransplant([60, 60], [28, 42], utah, firstPick), ['tomato sweet 100', 'cherry tomato sweet 100']],
  ['Celebrity tomato', fromTransplant([70, 70], [28, 42], utah, firstPick), ['tomato celebrity']],
  ['Crimson Sweet watermelon', fromTransplant([90, 90], [21, 28], utah), ['watermelon crimson sweet']],
  ['Elan strawberry', fromSeed([100, 120], {
    label: 'Johnny’s Selected Seeds',
    url: 'https://www.johnnyseeds.com/fruits/strawberry/strawberry-seeds/elan-f1-strawberry-seed-3893.54.html',
  }, firstPick), ['strawberry elan', 'elan f1 strawberry', 'elan strawberries']],
]

export const harvestEstimateEntries: readonly CropEntry[] = [...crops, ...fruit, ...harvestVarietyEntries]

function normalize(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
    .replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

function indexCropNames(entries: readonly CropEntry[]) {
  return new Map(entries.flatMap(entry =>
    [entry[0], ...(entry[2] ?? [])].map(name => [normalize(name), entry] as const),
  ))
}

const estimatesByName = indexCropNames(harvestEstimateEntries)
const namedVarieties = new Set(harvestVarietyEntries)
const maxCropNameWords = Math.max(...Array.from(estimatesByName.keys(), name => name.split(' ').length))

function findCropInName(cropName: string): CropEntry | undefined {
  const words = cropName.split(' ')
  const matches: { entry: CropEntry; start: number; end: number }[] = []
  for (let start = 0; start < words.length; start++) {
    const lastEnd = Math.min(words.length, start + maxCropNameWords)
    for (let end = start + 1; end <= lastEnd; end++) {
      const entry = estimatesByName.get(words.slice(start, end).join(' '))
      if (entry) matches.push({ entry, start, end })
    }
  }

  // An embedded crop name is part of the longer name, as in “sweet potato”.
  const mostSpecific = matches.filter(match => !matches.some(other =>
    other !== match && other.start <= match.start && other.end >= match.end,
  ))
  const first = mostSpecific[0]?.entry
  return mostSpecific.every(match => match.entry === first) ? first : undefined
}

function findHarvestEntries(plant: string, variety: string) {
  const cropName = normalize(plant)
  const varietyName = normalize(variety)
  const crop = estimatesByName.get(cropName)
  const named = varietyName
    ? estimatesByName.get(`${cropName} ${varietyName}`)
      ?? estimatesByName.get(`${varietyName} ${cropName}`)
      ?? (crop && (estimatesByName.get(`${normalize(crop[0])} ${varietyName}`)
        ?? estimatesByName.get(`${varietyName} ${normalize(crop[0])}`)))
    : undefined
  const matchedEntry = !crop && !named ? findCropInName(cropName) : undefined
  const matchKind = matchedEntry && (namedVarieties.has(matchedEntry) ? 'variety' : 'crop')
  return { crop: crop ?? matchedEntry, named, matchKind }
}

export function hasHarvestEstimate(plant: string, variety: string) {
  const { crop, named } = findHarvestEntries(plant, variety)
  return Boolean(crop || named)
}

export function getHarvestReadiness(plant: string, variety: string) {
  const { crop, named } = findHarvestEntries(plant, variety)
  if ((named ?? crop)?.[0] === 'Coriander') return {
    text: 'Once the plant has enough leaves, snip a few outer leaves and let it recover. Allow more time if you want a larger bunch.',
    url: 'https://www.rhs.org.uk/herbs/coriander/grow-your-own',
  }
  if ((named ?? crop)?.[0] !== 'Capsicum') return undefined
  return {
    text: 'Pick fruit once it reaches full size. Leave it on the plant longer if you prefer its ripe colour.',
    url: 'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/growing-peppers',
  }
}

function resolveEstimate(entry: CropEntry | undefined, method: StartMethod, plantedOut: boolean) {
  if (!entry) return undefined
  const [name, timing] = entry
  const { seed, seedSource, transplant, nursery, planting, source, mode, unit = 'weeks' } = timing
  let range: Range | undefined
  let reference: HarvestEstimateReference = 'planted'

  if (method === 'seed') {
    reference = plantedOut && transplant ? 'planted-out' : 'sown'
    range = reference === 'planted-out' ? transplant : seed
    if (!range && transplant && nursery) {
      range = [transplant[0] + nursery[0], transplant[1] + nursery[1]]
    }
  } else if (planting?.methods.includes(method)) {
    range = planting.range
  } else if (method === 'seedling' || method === 'bought-plant') {
    range = transplant
  }

  if (!range) return undefined
  const [daysMin, daysMax] = range
  return {
    name, daysMin, daysMax, reference,
    source: reference === 'sown' && seed ? seedSource ?? source : source,
    note: reference === 'sown' ? timing.seedNote : undefined,
    mode, unit,
  }
}

export function getHarvestEstimate(plant: string, variety: string, method: StartMethod, plantedOut: boolean) {
  const { crop, named, matchKind } = findHarvestEntries(plant, variety)
  const direct = resolveEstimate(named, method, plantedOut) ?? resolveEstimate(crop, method, plantedOut)
  if (direct) return { ...direct, headStartDays: 0, matchKind }
  if (method !== 'seedling' && method !== 'bought-plant') return undefined

  const sowingGuide = resolveEstimate(named, 'seed', false) ?? resolveEstimate(crop, 'seed', false)
  const headStartDays = (named ?? crop)?.[1].transplantHeadStartDays ?? 0
  return sowingGuide && headStartDays > 0 ? {
    ...sowingGuide,
    daysMin: sowingGuide.daysMin - headStartDays,
    daysMax: sowingGuide.daysMax - headStartDays,
    reference: 'planted' as const,
    headStartDays,
    matchKind,
  } : undefined
}

export function getMissingHarvestEstimateMessage(plant: string, variety: string, method: StartMethod) {
  const { crop, named } = findHarvestEntries(plant, variety)
  if (!crop && !named) return 'Sprig has no built-in estimate for this crop yet.'
  if (method === 'seed') {
    const reason = noSeedEstimateReasons.get((named ?? crop)?.[0] ?? '')
    if (reason) return reason
  }
  if (method === 'seedling' || method === 'bought-plant') {
    if ((crop?.[0] ?? named?.[0])?.toLowerCase().includes('carrot')) {
      return 'Carrots are usually sown directly where they’ll grow. Sprig has sowing dates for carrots.'
    }
    return 'Sprig has no seedling-to-harvest timing for this crop. Choose Seeds to see the sowing estimate.'
  }
  return 'Sprig has timing for this crop with a different starting method.'
}

const seedlingFruitTreeMessage = 'This fruit can grow from seed, but first fruit varies by seedling. Sprig’s timing for this crop is for a nursery tree.'
const strawberrySeedMessage = 'Strawberries can grow from seed, but saved seeds vary and may grow differently from the parent plant. Sprig has seed estimates for Alpine and Elan strawberries.'
const noSeedEstimateReasons = new Map([
  ['Garlic', 'Garden garlic usually starts from cloves. Choose Bulb to use that estimate.'],
  ['Potato', 'Potatoes are usually planted from seed potatoes, which are tubers. Sprig’s seed potato estimate starts when you plant the tuber.'],
  ['Russet Burbank potato', 'Russet Burbank is usually grown from seed potatoes. Sprig’s estimate starts when you plant the tuber.'],
  ['Sweet potato', 'Sweet potatoes usually start from slips, which are shoots or vine cuttings. Choose Cutting to use that estimate.'],
  ['Dwarf apple', 'Dwarf apple trees usually get their size from a dwarfing rootstock. For a seed-grown tree, use the general Apple estimate.'],
  ['Grafted mango', 'A seed can grow a mango tree. Choose Mango for the from-seed estimate, or Bought plant for a grafted tree.'],
  ['Pear', seedlingFruitTreeMessage],
  ['Peach', seedlingFruitTreeMessage],
  ['Plum', seedlingFruitTreeMessage],
  ['Sour cherry', seedlingFruitTreeMessage],
  ['Strawberry', strawberrySeedMessage],
  ['Day-neutral strawberry', strawberrySeedMessage],
  ['Everbearing strawberry', strawberrySeedMessage],
  ['Raspberry', 'Raspberries usually start from a rooted cane. Seed-grown plants vary in when they establish and which canes bear fruit.'],
  ['Blackberry', 'Blackberries usually start from a rooted cutting. Seed-grown plants vary in when they establish and which canes bear fruit.'],
  ['Blueberry', 'Blueberry varieties are usually grown from nursery plants. Sprig has a seed estimate for wild or lowbush blueberry.'],
  ['Pineapple', 'Pineapples usually start from the leafy crown or an offshoot. Choose Cutting or Sucker to use Sprig’s planting estimate.'],
])
