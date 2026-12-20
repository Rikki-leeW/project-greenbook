import type { GardenData, GardenWeatherLocation, GrowingPlace, PlaceGrowingMode } from '../types'
import { windowMonths } from '../data/sowingWindows'
import { canonicalCropKey, cropFamilyFor, cropKey } from '../data/cropIdentity'
import { mapContainerKinds, mapSurfaceKinds } from '../data/gardenMap'
import { plantingEvidenceAt, plantingEvidenceFor } from './placePlantingEvidence'

export const growingSources = {
  containers: 'https://www.rhs.org.uk/vegetables/containers',
  spacing: 'https://www.rhs.org.uk/advice/beginners-guide/vegetable-basics/seed-sowing-techniques/planning-a-vegetable-garden',
  lettuceHeat: 'https://extension.umd.edu/resource/growing-lettuce-home-garden',
  peas: 'https://agroecology.ucsc.edu/documents/for-the-gardener/peas.pdf',
  companion: 'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/companion-planting-in-home-gardens',
  prevention: 'https://hort.extension.wisc.edu/articles/floating-row-cover/',
  pest: 'https://extension.wsu.edu/pnw-gardeners-handbook/chapter-21-plant-health-care-and-integrated-pest-management/',
  native: 'https://www.yarraranges.vic.gov.au/PlantDirectory/Herbs-Groundcovers/Brachyscome-multifida',
  apples: 'https://www.rhs.org.uk/fruit/apples/grow-your-own',
  pears: 'https://www.rhs.org.uk/fruit/pears/grow-your-own',
  impatiens: 'https://www.rhs.org.uk/plants/impatiens/growing-guide',
}

export function supportedSowingRegion(location?: GardenWeatherLocation) {
  if (!location) return true
  if (location.countryCode) return location.countryCode === 'AU'
  // Garden Weather formerly saved Australian search results without a country.
  // Treat an unrecognised older location as unknown and suppress dated advice.
  return /,\s*(?:Queensland|New South Wales|Victoria|Tasmania|South Australia|Western Australia|Northern Territory|Australian Capital Territory|Australia|QLD|NSW|VIC|TAS|SA|WA|NT|ACT)$/i.test(location.label)
}

export const plantKey = cropKey

type Method = 'direct' | 'trays' | 'nursery' | 'plant'
type Profile = {
  method: Method
  light: 'sun' | 'part' | 'shade'
  space: 'compact' | 'large' | 'spreads'
  water: 'regular' | 'lower'
  toleratesBrightShade?: boolean
  benefitsFromAfternoonShadeInHeat?: boolean
  family?: string
  needsShelter?: boolean
  tree?: boolean
  category?: string
  source?: string
  plantingTiming?: string
  beforePlanting?: string
}
const profiles: Record<string, Profile> = {
  tomato: { method: 'trays', light: 'sun', space: 'large', water: 'regular', family: 'nightshade', needsShelter: true },
  capsicum: { method: 'trays', light: 'sun', space: 'large', water: 'regular', family: 'nightshade', needsShelter: true },
  potato: { method: 'plant', light: 'sun', space: 'large', water: 'regular', family: 'nightshade' },
  cucumber: { method: 'direct', light: 'sun', space: 'large', water: 'regular', family: 'cucurbit', needsShelter: true },
  pumpkin: { method: 'direct', light: 'sun', space: 'spreads', water: 'regular', family: 'cucurbit' },
  zucchini: { method: 'direct', light: 'sun', space: 'spreads', water: 'regular', family: 'cucurbit' },
  lettuce: { method: 'direct', light: 'part', space: 'compact', water: 'regular', toleratesBrightShade: true, benefitsFromAfternoonShadeInHeat: true },
  silverbeet: { method: 'direct', light: 'part', space: 'compact', water: 'regular', toleratesBrightShade: true },
  chives: { method: 'direct', light: 'part', space: 'compact', water: 'regular', toleratesBrightShade: true },
  'sweet corn': { method: 'direct', light: 'sun', space: 'large', water: 'regular' },
  okra: { method: 'direct', light: 'sun', space: 'large', water: 'regular' },
  'climbing beans': { method: 'direct', light: 'sun', space: 'large', water: 'regular', family: 'legume' },
  eggplant: { method: 'trays', light: 'sun', space: 'large', water: 'regular', family: 'nightshade' },
  chilli: { method: 'trays', light: 'sun', space: 'compact', water: 'regular', family: 'nightshade' },
  spinach: { method: 'direct', light: 'part', space: 'compact', water: 'regular' },
  parsley: { method: 'direct', light: 'part', space: 'compact', water: 'regular' },
  basil: { method: 'trays', light: 'part', space: 'compact', water: 'regular', needsShelter: true },
  radish: { method: 'direct', light: 'part', space: 'compact', water: 'regular', family: 'brassica', toleratesBrightShade: true },
  'garden cress': { method: 'direct', light: 'part', space: 'compact', water: 'regular', toleratesBrightShade: true },
  rocket: { method: 'direct', light: 'part', space: 'compact', water: 'regular', family: 'brassica' },
  kale: { method: 'trays', light: 'part', space: 'large', water: 'regular', family: 'brassica' },
  mizuna: { method: 'direct', light: 'part', space: 'compact', water: 'regular', family: 'brassica' },
  'chinese cabbage': { method: 'trays', light: 'part', space: 'large', water: 'regular', family: 'brassica' },
  beetroot: { method: 'direct', light: 'part', space: 'compact', water: 'regular' },
  endive: { method: 'direct', light: 'part', space: 'compact', water: 'regular' },
  sorrel: { method: 'direct', light: 'part', space: 'compact', water: 'regular' },
  coriander: { method: 'direct', light: 'part', space: 'compact', water: 'regular' },
  chervil: { method: 'direct', light: 'part', space: 'compact', water: 'regular' },
  mint: { method: 'nursery', light: 'part', space: 'compact', water: 'regular', toleratesBrightShade: true },
  'lemon balm': { method: 'nursery', light: 'part', space: 'compact', water: 'regular' },
  carrot: { method: 'direct', light: 'sun', space: 'compact', water: 'regular' },
  broccoli: { method: 'trays', light: 'sun', space: 'large', water: 'regular', family: 'brassica' },
  cauliflower: { method: 'trays', light: 'sun', space: 'large', water: 'regular', family: 'brassica' },
  cabbage: { method: 'trays', light: 'sun', space: 'large', water: 'regular', family: 'brassica' },
  peas: { method: 'direct', light: 'sun', space: 'compact', water: 'regular', family: 'legume', needsShelter: true },
  'bush beans': { method: 'direct', light: 'sun', space: 'compact', water: 'regular', family: 'legume' },
  strawberry: { method: 'plant', light: 'sun', space: 'compact', water: 'regular', category: 'Perennials' },
  rosemary: { method: 'nursery', light: 'sun', space: 'large', water: 'lower', category: 'Perennials' },
  calendula: { method: 'direct', light: 'sun', space: 'compact', water: 'regular', category: 'Flowers' },
  alyssum: { method: 'direct', light: 'part', space: 'compact', water: 'regular', category: 'Flowers' },
  lavender: { method: 'nursery', light: 'sun', space: 'large', water: 'lower', category: 'Ornamentals' },
  impatiens: { method: 'nursery', light: 'shade', space: 'compact', water: 'regular', category: 'Ornamentals' },
  brachyscome: { method: 'nursery', light: 'part', space: 'compact', water: 'regular', category: 'Australian natives' },
  apple: { method: 'nursery', light: 'sun', space: 'large', water: 'regular', tree: true, category: 'Perennials' },
  "zinnia": { method: "direct", light: "sun", space: "large", water: "regular", source: "https://www.theseedcollection.com.au/growguide/zinnia-seeds", category: "Flowers" },
  "sunflower": { method: "direct", light: "sun", space: "large", water: "regular", source: "https://www.theseedcollection.com.au/growguide/sunflower-seeds", category: "Flowers", beforePlanting: "Choose a dwarf type for a pot and support taller plants." },
  "cosmos": { method: "direct", light: "sun", space: "large", water: "regular", source: "https://www.theseedcollection.com.au/growguide/cosmos-seeds", category: "Flowers" },
  "marigold": { method: "direct", light: "sun", space: "compact", water: "regular", source: "https://www.theseedcollection.com.au/growguide/marigold-seeds", category: "Flowers", beforePlanting: "Choose a compact selection for a small pot; taller types need more space." },
  "turnip": { method: "direct", light: "part", space: "compact", water: "regular", source: "https://www.theseedcollection.com.au/growguide/turnip-seeds" },
  "kohlrabi": { method: "direct", light: "part", space: "compact", water: "regular", source: "https://www.theseedcollection.com.au/growguide/kohlrabi-seeds" },
  "thyme": { method: "trays", light: "sun", space: "compact", water: "lower", source: "https://www.rhs.org.uk/herbs/thyme/grow-your-own" },
  "oregano": { method: "trays", light: "sun", space: "compact", water: "lower", source: "https://www.rhs.org.uk/herbs/oregano/grow-your-own" },
  "garlic chives": { method: "nursery", light: "sun", space: "compact", water: "regular", source: "https://www.rhs.org.uk/plants/877/allium-tuberosum/details" },
  "lemongrass": { method: "nursery", light: "sun", space: "large", water: "regular", source: "https://www.rhs.org.uk/herbs/lemongrass/grow-your-own", beforePlanting: "Choose a warm spot protected from cold, with space for a mature clump." },
  "lemon verbena": { method: "nursery", light: "sun", space: "large", water: "regular", source: "https://www.rhs.org.uk/plants/990/aloysia-triphylla/details" },
  "blueberry": { method: "nursery", light: "part", space: "large", water: "regular", source: "https://www.rhs.org.uk/fruit/blueberries/grow-your-own", category: "Fruit and nuts", beforePlanting: "Blueberries need acidic soil or a large pot with a mix for acid-loving plants. Check the cultivar’s chill and pollination needs." },
  "fig": { method: "nursery", light: "sun", space: "large", water: "regular", source: "https://www.rhs.org.uk/fruit/figs/grow-your-own", category: "Fruit and nuts", beforePlanting: "Allow for a mature canopy or plan to train it. For a pot, choose a suitable variety and container." },
  "tulip": { method: "plant", light: "sun", space: "compact", water: "regular", source: "https://www.tesselaar.net.au/growing-guides/tulips", plantingTiming: "Typically planted in autumn in Australia. In warmer areas, check the variety and any pre-chilling instructions before buying or planting." },
  "daffodil": { method: "plant", light: "part", space: "compact", water: "regular", source: "https://www.tesselaar.net.au/growing-guides/daffodil", plantingTiming: "Typically planted in autumn in Australia. Check for a cultivar suited to your winter conditions." },
  "gladiolus": { method: "plant", light: "sun", space: "large", water: "regular", source: "https://www.tesselaar.net.au/growing-guides/gladioli", beforePlanting: "Give tall stems shelter or support.", plantingTiming: "Check when local frost risk has passed and follow the supplier’s advice for planting corms." },
  "hippeastrum": { method: "plant", light: "part", space: "compact", water: "regular", source: "https://www.tesselaar.net.au/growing-guides/hippeastrum", plantingTiming: "Check the bulb label for your local season. Protect frost-sensitive varieties or grow them in a sheltered pot." },
  pear: { method: 'nursery', light: 'sun', space: 'large', water: 'regular', tree: true, needsShelter: true, category: 'Perennials' },
}

export type PlantingEntry = { name: string; category: string; aliases: readonly string[]; windows?: readonly string[]; referenceOnly?: boolean }
const plantProfile = (entry: PlantingEntry) =>
  profiles[plantKey(entry.name)] ?? (!entry.referenceOnly
    ? [entry.name, ...entry.aliases].map(name => profiles[plantKey(name)] ?? profiles[canonicalCropKey(name) ?? '']).find(Boolean)
    : undefined)
export const hasPlantingProfile = (entry: PlantingEntry) => Boolean(plantProfile(entry))
export const plantingCategory = (entry: PlantingEntry) => plantProfile(entry)?.category ?? entry.category
export type GuideSun = GrowingPlace['sunlight']
type DirectSun = NonNullable<NonNullable<GrowingPlace['plantingConditions']>['directSun']>
export const directSunLabels: Record<DirectSun, string> = {
  morning: 'Morning only',
  midday: 'Middle of the day only',
  afternoon: 'Afternoon only',
  'morning-midday': 'Morning and midday',
  'morning-afternoon': 'Morning and afternoon, with shade at midday',
  'midday-afternoon': 'Midday and afternoon',
  'all-day': 'Morning, midday and afternoon',
  dappled: 'Dappled light',
  none: 'No direct sun',
  varies: 'Varies by season or patch',
}
export const hasGrowingMethodChoice = (kind: GrowingPlace['kind']) =>
  !mapContainerKinds.has(kind) && !mapSurfaceKinds.has(kind)

export type PlaceAnswers = {
  growingMode?: PlaceGrowingMode | ''
  adviceMode?: 'ground' | 'containers'
  sunlight?: GuideSun
  directSun?: DirectSun | ''
  directSunHours?: number | ''
  room?: 'available' | 'occupied'
  freeBed?: 'all' | 'half' | 'patch' | 'none'
  bedAreaM2?: number | ''
  freeLengthCm?: number
  freeWidthCm?: number
  containerLitres?: number
  containerVolumeBands?: string[]
  browseVolumes?: boolean
  space?: NonNullable<GrowingPlace['plantingConditions']>['space']
  drainage?: NonNullable<GrowingPlace['plantingConditions']>['drainage']
  shelter?: GrowingPlace['shelter']
}
export type PlantingPlace = ReturnType<typeof describePlantingPlace>

export const containerLitresBands = [
  { id: 'under5', label: 'Under 5 L', min: 0, max: 5 },
  { id: '5to10', label: '5 to under 10 L', min: 5, max: 10 },
  { id: '10to20', label: '10 to under 20 L', min: 10, max: 20 },
  { id: '20to40', label: '20 to under 40 L', min: 20, max: 40 },
  { id: '40to80', label: '40 to under 80 L', min: 40, max: 80 },
  { id: '80plus', label: '80 L or more', min: 80, max: Infinity },
] as const

// Conservative starting points adapted from Wisconsin Extension's 2/5 US gallon guidance.
// These are not planting counts, and cultivar and soil depth still matter.
const guideMinimumLitres: Record<string, number> = {
  lettuce: 7.5, spinach: 7.5, peas: 7.5, radish: 7.5, coriander: 7.5,
  tomato: 19, capsicum: 19, chilli: 19, broccoli: 19, eggplant: 19, cucumber: 19, 'bush beans': 19,
}
export const volumeGuideSource = 'https://hort.extension.wisc.edu/articles/growing-vegetables-containers/'
export const pollinatorGuideSource = 'https://www.ndsu.edu/agriculture/extension/publications/bee-utiful-landscapes-building-pollinator-garden'
export type PlantingGoal = '' | 'edible' | 'pollinators' | 'less-watering'
export function fitsPlantingGoal(choice: NonNullable<ReturnType<typeof recommendPlanting>>, goal: PlantingGoal) {
  if (!goal) return true
  const crop = canonicalCropKey(choice.entry.name) ?? plantKey(choice.entry.name)
  if (goal === 'pollinators') return ['alyssum', 'lavender'].includes(crop)
  if (goal === 'less-watering') return choice.profile.water === 'lower'
  return ['Food crops', 'Herbs', 'Fruit and nuts', 'Australian native food plants'].includes(choice.entry.category) || choice.profile.category === 'Fruit and nuts' || ['strawberry', 'apple', 'pear', 'rosemary'].includes(crop)
}

const largeKinds = new Set(['garden-area', 'orchard', 'food-forest', 'grass-area'])
const sunLevels: Partial<Record<NonNullable<GuideSun>, number>> = {
  'full-sun': 3, 'mostly-sun': 3, 'part-sun': 2, 'dappled-light': 2, 'mostly-shade': 1, 'deep-shade': 0,
}
const plantIsAt = (plant: GardenData['plantStories'][number], place: GrowingPlace) =>
  plant.currentGrowingPlaceId === place.id || (!plant.currentGrowingPlaceId && plant.currentGrowingSpaceId === place.id)

export function describePlantingPlace(place: GrowingPlace, garden: GardenData, answers: PlaceAnswers = {}) {
  const canChooseGrowingMode = hasGrowingMethodChoice(place.kind)
  const growingMode = canChooseGrowingMode ? (answers.growingMode ?? place.plantingConditions?.growingMode) || undefined : undefined
  const usingAreaContainers = growingMode === 'containers' || (growingMode === 'both' && answers.adviceMode === 'containers')
  const containerSurface = mapSurfaceKinds.has(place.kind) || usingAreaContainers
  const container = mapContainerKinds.has(place.kind) || containerSurface
  const parent = mapContainerKinds.has(place.kind) && place.mapParentPlaceId && place.mapParentPlaceId !== place.id
    ? garden.growingPlaces?.find(item => item.id === place.mapParentPlaceId && mapSurfaceKinds.has(item.kind))
    : undefined
  const large = !container && (largeKinds.has(place.kind) || /orchard|paddock|\brow\b|block/i.test(place.customKindLabel ?? ''))
  const current = garden.plantStories.filter(story => plantIsAt(story, place))
  const occupied = current.filter(story => ['growing', 'harvesting'].includes(story.status) && story.currentQuantity !== 0)
  const previous = garden.plantStories.filter(story => (
    (plantIsAt(story, place) && !occupied.includes(story) && ['finished', 'failed'].includes(story.status)) ||
    story.previousGrowingPlaceIds?.includes(place.id)
  ))
  const setup = containerSurface ? undefined : garden.growingSetups?.find(item => item.id === place.growingSetupId)
  const ownSun = (answers.directSun ?? place.plantingConditions?.directSun) || undefined
  const recordedLight = answers.sunlight ?? place.sunlight
  const ownHours = ownSun === 'none' ? undefined : (answers.directSunHours ?? place.plantingConditions?.directSunHours)
  const ownLightSpecified = ownSun || recordedLight || typeof ownHours === 'number' || answers.directSun !== undefined || answers.directSunHours !== undefined
  const parentSun = parent?.plantingConditions?.directSun
  const parentHours = parent?.plantingConditions?.directSunHours
  const parentLight = parent?.sunlight
  const inheritedLight = Boolean(!ownLightSpecified && (parentSun && parentSun !== 'varies' || typeof parentHours === 'number' || parentLight && parentLight !== 'mixed'))
  const directSun = inheritedLight ? parentSun : ownSun
  const directSunHours = inheritedLight ? (parentSun === 'none' ? undefined : parentHours) : ownHours
  const sunlight = directSun === 'none' ? 'deep-shade' :
    typeof directSunHours === 'number' ? directSunHours >= 6 ? 'full-sun' : directSunHours >= 3 ? 'part-sun' : 'mostly-shade' :
    directSun === 'dappled' ? 'dappled-light' : inheritedLight ? parentLight : recordedLight
  const ownShelter = answers.shelter ?? place.shelter
  const inheritedShelter = Boolean(!ownShelter && parent?.shelter && parent.shelter !== 'not-sure')
  const savedSpace = usingAreaContainers ? place.plantingConditions?.containerSpace : place.plantingConditions?.space
  const savedDrainage = usingAreaContainers ? place.plantingConditions?.containerDrainage : place.plantingConditions?.drainage
  const space = answers.space ?? savedSpace
  const room = container ? answers.room : answers.freeBed === 'none' ? 'occupied' :
    answers.freeBed ? 'available' : answers.room
  const question = !sunlight ? 'sunlight' : occupied.length && !room ? 'room' : container && !space ? 'space' : undefined
  const bedAreaM2 = container ? undefined : answers.bedAreaM2 ?? place.plantingConditions?.plantableAreaM2
  const volumes = container && !answers.browseVolumes ? answers.containerLitres ? [[answers.containerLitres, answers.containerLitres]] :
    containerLitresBands.filter(band => answers.containerVolumeBands?.includes(band.id)).map(band => [band.min, band.max]) : []
  const localEvidence = plantingEvidenceAt(place, garden)
  const lightFromAnswers = answers.sunlight !== undefined || answers.directSun !== undefined || answers.directSunHours !== undefined
  const drainageFromAnswers = answers.drainage !== undefined
  return { place, container, containerSurface, canChooseGrowingMode, growingMode, usingAreaContainers, savedSpace, savedDrainage, parent, ownSun, ownHours, ownShelter, inheritedLight, inheritedShelter, large, occupied, previous, setup, sunlight, recordedLight, directSun, directSunHours, space, question, room, bedAreaM2, volumes, localEvidence, lightFromAnswers, drainageFromAnswers,
    drainage: answers.drainage ?? savedDrainage,
    shelter: inheritedShelter ? parent?.shelter : ownShelter, water: place.plantingConditions?.water }
}

export function recommendPlanting(entry: PlantingEntry, spot: PlantingPlace, zoneIndex: number, month: string, following = false) {
  const profile = plantProfile(entry)
  if (!profile) return undefined
  const reasons: string[] = []
  const checks: string[] = []
  let score = 0
  let unsuitable = false
  const reject = (reason: string) => { unsuitable = true; checks.push(reason); score -= 20 }
  const light = spot.sunlight && sunLevels[spot.sunlight]
  if (light === undefined) {
    if (spot.directSun && !['varies', 'dappled', 'none'].includes(spot.directSun)) {
      checks.push('You’ve recorded when the sun reaches this spot. Check roughly how many hours it gets before planting.')
      if (profile.light === 'part' && spot.directSun === 'morning') score += 2
    } else {
      checks.push(spot.sunlight === 'mixed' ? 'Choose a patch with the right light and check it through the day.' : 'Check direct light before planting.')
    }
  }
  else if (light === 1 && profile.toleratesBrightShade) {
    reasons.push('Worth trying in the brightest part of this mostly shaded place if it gets a few hours of direct light.')
    checks.push('Check direct sun before planting. Expect slower growth in heavier shade.')
  }
  else if (light === 0 || (profile.light === 'sun' && light < 3) || (profile.light === 'part' && light < 2) || (profile.light === 'shade' && light === 3)) {
    if (spot.large) { checks.push('Only use a part of this place with suitable light.'); score -= 7 }
    else reject('The recorded light is a poor match.')
  } else {
    score += (profile.light === 'part' && light === 2) || (profile.light === 'shade' && light === 1) ? 8 : 5
    const lightAt = spot.lightFromAnswers ? 'The light you entered' : spot.inheritedLight ? 'Light recorded for the parent surface' : 'The recorded light'
    reasons.push(spot.directSun === 'morning' && profile.light === 'part'
      ? 'Morning sun and afternoon shade can suit this crop.'
      : `${lightAt} (${typeof spot.directSunHours === 'number' ? 'about ' + spot.directSunHours + ' h direct sun' : spot.sunlight?.replaceAll('-', ' ')}) suits this crop.`)
  }
  if (spot.space === 'compact' && profile.space !== 'compact') reject('It needs more mature root or canopy space.')
  else if (spot.container && profile.space === 'spreads') reject('A spreading plant needs ground space beyond this container.')
  else if (spot.container && profile.space === 'compact') { score += 5; reasons.push('A compact planting can suit a container.') }
  else if (spot.container && !spot.space) { score -= 4; checks.push('Confirm that the container is wide and deep enough at maturity.') }
  const minimumContainerLitres = spot.container ? [entry.name, ...entry.aliases]
    .map(name => guideMinimumLitres[plantKey(name)] ?? guideMinimumLitres[canonicalCropKey(name) ?? '']).find(Boolean) : undefined
  if (spot.volumes.length) {
    const minimum = minimumContainerLitres
    if (!minimum) checks.push('No verified litre guide for this plant. Check the label for the right pot size.')
    else if (spot.volumes.some(([min]) => min >= minimum)) {
      reasons.push('At least one entered size meets the guide’s ' + minimum + ' L starting point. Check depth and variety too.')
      score += 3
    } else if (spot.volumes.some(([min, max]) => min === max ? max >= minimum : max > minimum)) {
      checks.push('Check that your pot holds at least about ' + minimum + ' L and has enough soil depth for this variety.')
    } else reject('The entered pots are below the general ' + minimum + ' L starting point. Check if a compact variety specifies less.')
  }
  // Use the selected Australian season, not the device date, when comparing places.
  const heatSeason = zoneIndex >= 0 && ['Dec', 'Jan', 'Feb'].includes(month)
  const afternoonExposure = spot.directSun?.includes('afternoon') || spot.directSun === 'all-day'
  if (heatSeason && profile.benefitsFromAfternoonShadeInHeat) {
    if (afternoonExposure) {
      score -= 5
      checks.push('If this spot gets hot in the afternoon, use a shaded edge or a heat-tolerant variety.')
    } else if (spot.directSun === 'morning' && light !== undefined && light >= 2) {
      score += 4
      reasons.push('Afternoon shade can help protect this crop in summer heat.')
    }
  }
  if (spot.container && plantKey(entry.name) === 'carrot') checks.push('Choose a deep pot with loose mix, or a short-rooted variety.')
  if (profile.tree) {
    if (spot.place.kind === 'orchard') score += 8
    else if (!spot.large) score -= 5
    checks.push('Check the cultivar’s winter chill, mature rootstock size and need for a compatible polliniser.')
    if (spot.container) checks.push('Use a dwarfing rootstock and confirm the pot size with the nursery.')
  }
  if (spot.drainage === 'stays-wet') reject('Improve drainage or choose another position before planting.')
  else if (spot.drainage === 'free-draining') { reasons.push(spot.drainageFromAnswers ? 'The drainage you entered suits this crop.' : 'The saved drainage suits this crop.'); score += 2 }
  else if (spot.container) checks.push('Check the container has drainage holes.')
  if (spot.water === 'limited' && profile.water === 'regular') { score -= 5; checks.push('It needs regular water, especially while establishing.') }
  else if (spot.water === 'limited' && profile.water === 'lower') { score += 5; reasons.push('Lower water needs once established suit this spot.') }
  if (profile.water === 'regular' && (spot.directSun?.includes('afternoon') || spot.directSun === 'all-day' ||
    (!spot.directSun && spot.place.aspect?.includes('west')))) checks.push('Check afternoon heat and how quickly the soil dries.')
  if (plantKey(entry.name) === 'mint') checks.push('Use its own pot to contain spreading roots.')
  if (light === 2 && plantKey(entry.name) === 'basil') checks.push('Try Thai basil in the brightest part of the bed.')
  if (light === 2 && plantKey(entry.name) === 'radish') checks.push('Use the brightest edge and allow extra time for roots to size up.')
  if (spot.shelter === 'very-exposed' && profile.needsShelter) { score -= 5; checks.push('Choose shelter or provide support in this exposed position.') }
  if (spot.setup?.groundType === 'seed-raising-mix' && profile.method !== 'trays') checks.push('Seed-raising mix is for establishment. Check the final growing setup.')
  if (spot.setup?.growingSystemType === 'hydroponic' || spot.setup?.growingSystemType === 'aquaponic') checks.push('Check the crop with your system-specific guidance before planting.')
  if (spot.large) checks.push('Apply this to a suitable patch or row with enough room and water.')
  if (spot.occupied.length && spot.room !== 'available' && !following) checks.push('Plants are recorded here. Check that there is room before planting.')
  if (spot.room === 'occupied' && !following) reject('Wait until there is room or start elsewhere.')
  if (profile.beforePlanting) checks.push(profile.beforePlanting)
  const window = profile.method === 'nursery' || profile.plantingTiming ? [] : windowMonths(entry.windows?.[zoneIndex] ?? '')
  const inWindow = window.includes(month)
  // A seed chart cannot establish a nursery transplant window.
  if (profile.method !== 'nursery') score += inWindow ? 5 : window.length ? -5 : 0
  const target = spot.containerSurface ? 'a suitable container here' : spot.container ? 'this container' : undefined
  const action = profile.method === 'direct' ? (target ? 'Sow in ' + target : 'Sow directly') :
    profile.method === 'trays' ? 'Start in trays' : profile.method === 'nursery' ?
      (target ? 'Transplant into ' + target : 'Plant a nursery plant') : (target ? 'Plant in ' + target : 'Plant in place')
  const timing = profile.plantingTiming ?? (profile.method === 'nursery' ? 'Check the nursery label and local conditions for planting out.' :
    !window.length ? 'Local dates are unavailable. Check local guidance or the seed packet.' :
    inWindow ? 'This month is in the usual regional window.' : `Wait for the regional window (${entry.windows?.[zoneIndex]}), then check local conditions.`)
  const evidence = plantingEvidenceFor([entry.name, ...entry.aliases], spot.localEvidence)
  // Older records linked to the area don't say whether the crop grew in
  // the soil or in a container. Show them as context, not a tie-breaker.
  if (!spot.growingMode || spot.growingMode === 'ground') score += evidence.rankingBonus
  const fit = unsuitable ? 'Poor fit here' : !reasons.length ? 'Possible, but check this spot' :
    checks.length ? 'Could suit with a few checks' : 'Fits the conditions recorded'
  const source = profile.source ?? (heatSeason && profile.benefitsFromAfternoonShadeInHeat ? growingSources.lettuceHeat : plantKey(entry.name) === 'apple' ? growingSources.apples : plantKey(entry.name) === 'pear' ? growingSources.pears :
    plantKey(entry.name) === 'impatiens' ? growingSources.impatiens : undefined)
  return { entry, profile, score, reasons, checks, unsuitable, window, inWindow, action, timing, fit, evidence, source, minimumContainerLitres }
}

export function assessPlantingCandidates(
  candidates: PlantingEntry[], spot: PlantingPlace, zoneIndex: number, month: string, following = false, priorFamily?: string,
) {
  const ranked = candidates.flatMap(entry => {
    const result = recommendPlanting(entry, spot, zoneIndex, month, following)
    return result ? [result] : []
  })
  const choices = ranked.filter(item => !item.unsuitable && (!following || !priorFamily ||
    (item.profile.family ?? growingFamily(item.entry.name)) !== priorFamily))
  choices.sort((a, b) => Number(b.inWindow) - Number(a.inWindow) || b.score - a.score)
  return { ranked, choices, notAssessed: candidates.length - ranked.length, assessed: ranked.length }
}

export function isGardenPea(name: string) {
  return canonicalCropKey(name) === 'peas'
}

export const peaSuccessors = [
  { crops: 'Lettuce or spinach', timing: 'Use the space for a short leafy crop while conditions are still cool.' },
  { crops: 'Radish or turnip', timing: 'Sow a quick root crop if the local sowing window is open.' },
  { crops: 'Beetroot', timing: 'Sow after the trellis comes down if the next sowing window suits.' },
]

export const peaCompanions = [
  { crop: 'Leaf lettuce', placement: 'Grow along the bright edge of the trellis and harvest before the peas fill out.' },
  { crop: 'Baby spinach', placement: 'Use a short row beside the trellis while there is enough light.' },
  { crop: 'Radishes', placement: 'Sow a quick row outside the pea stems so you can pull the roots without disturbing them.' },
]

export function growingFamily(name: string) {
  return cropFamilyFor(name) ?? profiles[plantKey(name)]?.family
}

export function cropCare(name: string) {
  const key = canonicalCropKey(name) ?? plantKey(name)
  if (key === 'potato') return {
    competition: 'Keep sprawling squash and pumpkin runners out of the potato row. Leave the sides clear so you can hill the stems and dig the tubers without disturbing another crop.',
    prevention: 'Use certified seed potatoes, cover exposed tubers as they grow, and water the soil evenly. Potato and tomato can share early blight.',
    inspect: 'Look for brown spots with rings on older leaves and check whether they are spreading. Early blight is one possibility. Check both sides of several leaves before deciding.',
    soil: 'After lifting potatoes, collect missed tubers and watch for volunteers. Check soil moisture and use a soil test before adding more fertiliser. Choose a different crop family for the next planting.',
    source: 'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/growing-potatoes',
  }
  if (key === 'tomato') return {
    competition: 'Put basil on the sunny side of the tomato and keep pumpkin runners outside the cage. Use a separate pot if the tomato would shade the basil or crowd its roots.',
    prevention: 'Stake or cage the tomato, mulch beneath it and water at the base. Start checking older lower leaves for spots after wet weather.',
    inspect: 'Check where spotting began and whether it is moving up the plant. Several tomato leaf diseases start on lower leaves. Compare the spots and their spread before choosing a treatment.',
    soil: 'If potatoes or other nightshades grew in this patch, consider putting the tomato in a different patch or a pot with fresh mix.',
    source: 'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/growing-tomatoes',
  }
  if (isGardenPea(name)) return {
    competition: 'Train climbing peas up their own trellis and leave room to pick pods. Harvest short crops along the bright edge before the pea canopy closes.',
    prevention: 'Keep the vines on a support with airflow, and water at soil level. Remove declining vines after the last picking.',
    soil: 'Try lettuce, spinach or radishes after the peas finish if they suit your sowing window. Peas can fix nitrogen with root bacteria. Harvest removes some of that nitrogen, and any benefit from healthy residues comes as they break down.',
    source: growingSources.peas,
  }
  if (growingFamily(name) === 'cucurbit') return {
    competition: 'Give squash and pumpkin runners a clear direction away from short crops. Trellis suitable cucumbers to keep paths and neighbouring rows open.',
    prevention: 'Leave room around the canopy and water at soil level. Check older leaves for powdery patches and compare both sides before treating.',
    inspect: 'Check older and newer leaves separately. Record whether the marks rub off, spread or also appear on stems.',
    soil: 'If disease affected this cucurbit, check the history for cucumber, squash and pumpkin before using the same patch again.',
    source: growingSources.pest,
  }
  if (growingFamily(name) === 'brassica') return {
    competition: 'Keep tall neighbours from shading the developing head and leave access to inspect the undersides of leaves.',
    prevention: 'Inspect seedlings for caterpillars and eggs before fitting fine insect mesh. Seal the edges of the mesh.',
    inspect: 'Look inside the head and under leaves for caterpillars, eggs or droppings. Look for slime trails if the chewing happens overnight.',
    soil: 'Check for broccoli, cauliflower, cabbage and radish in the same patch before repeating a brassica. If roots were swollen and distorted, identify the cause before planting another brassica there.',
    source: growingSources.prevention,
  }
  if (profiles[key]) return {
    competition: profiles[key].space === 'compact'
      ? 'Check where nearby taller crops cast shade and keep room to reach this crop at harvest.'
      : 'Reserve its mature footprint before filling the edges with shorter plants.',
    prevention: profiles[key].water === 'lower'
      ? 'Compare drainage and irrigation with neighbouring crops before sharing a pot or watering zone.'
      : 'Check moisture at the roots during establishment and compare watering needs before sharing a pot.',
    source: growingSources.spacing,
  }
}

export function plantingCompanion(name: string, spot?: PlantingPlace) {
  const plant = canonicalCropKey(name) ?? plantKey(name)
  const cramped = spot?.space === 'compact' || (spot?.container && spot.space !== 'roomy') || spot?.room === 'occupied'
  const roomy = spot && !cramped && (spot.space === 'roomy' || spot.room === 'available')
  if (plant === 'tomato' || plant === 'basil') return {
    title: 'Tomato with basil', evidence: 'Context-dependent',
    text: cramped ? 'Put basil in a separate pot nearby. Both want sun and regular water, and a mature tomato can crowd basil’s roots and shade it.' :
      roomy && !spot.container ? 'Try basil at the sunny bed edge. Give both plants their mature spacing and leave airflow around the tomato.' :
        'Use a separate pot unless you have verified room for both plants at mature size. Give both sun and regular water.',
    extra: 'Shared growing conditions make this a practical pairing. A yield or pest benefit depends on conditions and is worth testing.',
  }
  if (isGardenPea(name)) return {
    title: 'Companions for peas',
    evidence: 'Planting options',
    text: cramped ? 'Give the peas their own container and use a separate pot for these short crops.' :
      'Give climbing peas a trellis and use the bright edge for short crops while both are in season.',
    extra: 'Peas can fix nitrogen with root bacteria. How much remains for the next crop depends on the harvest and what plant material breaks down in the soil.',
  }
  if (cropCare(name)?.source.endsWith('/growing-potatoes')) return {
    title: 'Bush beans in a separate row',
    evidence: 'Well-supported growing practice',
    text: cramped ? 'Keep the potatoes in their own bag and put bush beans in another container if they are in season.' :
      'Try bush beans in a nearby row if they are in season. Leave a clear strip along the potato row for hilling and lifting.',
    extra: 'Use the two rows to share space while keeping access to the tubers. For the next crop after lifting, compare beans in When to Sow.',
  }
  if (growingFamily(plant) === 'cucurbit') return {
    title: 'Flowering edge for pollinators',
    evidence: 'Context-dependent',
    text: 'Try a pot or edge planting of alyssum where runners will leave it exposed. Keep it clear of the path used to pick cucumbers or squash.',
    extra: 'The flowers provide insect habitat. Check flowers and fruit set on the crop separately.',
  }
  if (growingFamily(plant) === 'brassica') return {
    title: 'Alyssum near brassicas', evidence: 'Context-dependent',
    text: cramped ? 'Try alyssum in a separate pot near the brassica. Keep the crop’s root space, light and airflow clear.' :
      'Try alyssum along a sunny edge or between roomy rows, with space around the mature crop. Its flowers can feed some beneficial insects.',
    extra: 'Flowering companions are habitat. Inspect the crop and use a suitable barrier where pest prevention is the goal.',
  }
  return {
    title: name ? 'No verified companion pairing for this crop yet' : 'Choose a plant to look for companions', evidence: 'Well-supported growing practice',
    text: cramped ? 'Keep a second plant in its own pot unless both will fit at mature size with room for roots and airflow.' :
      'Use the edge, a separate pot, or another row if the two plants need different light, soil, water or feeding.',
    extra: 'Check the mature spread for both varieties. Tall plants can shade low neighbours, and dense growth restricts airflow.',
  }
}
