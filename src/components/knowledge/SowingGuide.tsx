import { useLayoutEffect, useRef, useState } from 'react'
import type { GardenData, GardenPlan, GrowingPlace, StartMethod } from '../../types'
import { getHarvestEstimate, getHarvestReadiness, harvestEstimateEntries } from '../../data/harvestEstimates'
import { climates, months, seedStarting, seedStartingSource, sowingRows, sowingSource, windowMonths } from '../../data/sowingWindows'
import { assessPlantingCandidates, describePlantingPlace, fitsPlantingGoal, growingFamily, hasPlantingProfile, plantingCategory, recommendPlanting, supportedSowingRegion, type PlantingGoal, type PlaceAnswers } from '../../utils/placePlanting'
import type { LocalWeatherForecast } from '../../utils/localWeatherForecast'
import PlacePlantingAdvice, { type PlantingChoice } from './PlacePlantingAdvice'
import { PlantingHistory } from './PlantingHistory'
import PlantingCapacity from './PlantingCapacity'
import { spacingForCrop } from '../../utils/plantingCapacity'
import PlantingCompanions, { type PlantingTrialDraft } from './PlantingCompanions'
import { localDay, plantIllustrationTile, shiftDay } from './fieldGuideUtils'
import { canonicalCropKey, cropKey, cropMatchesQuery, sameCrop } from '../../data/cropIdentity'
import { builtInVarieties, compactPlantName, suggestPlantSpellings, varietyMatches, varietyParent, varietyTimingName, type Variety } from '../../data/plantVarieties'
import { plantReferences, type PlantReference } from '../../data/plantEncyclopaedia'
import { plantCareFor, plantCareLabels, plantingGuidanceFor } from '../../data/plantCareProfiles'
import './field-guide.css'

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
const ornamentalIndex = (entry: GuideEntry) => ['Tropical ornamentals', 'Flowers', 'Bulbs, corms, tubers and rhizomes'].includes(entry.category)
const plantingForm = (entry: GuideEntry) => entry.reference?.plantingStock || entry.reference?.start === 'bought-plant' || ornamentalIndex(entry)
const guide = Array.from(entries.values()).sort((a, b) => a.name.localeCompare(b.name))
const categories = Array.from(new Set(guide.flatMap(entry => [entry.category, plantingCategory(entry), ...(referenceCategories.get(key(entry.name)) ?? [])]))).sort()
const plantingMethods: Record<string, StartMethod> = {
  potato: 'seed-potato', 'sweet potato': 'cutting', garlic: 'bulb', 'asparagus crowns': 'division', 'jerusalem artichoke': 'tuber',
  ginger: 'rhizome', turmeric: 'rhizome', galangal: 'rhizome',
}
const direct = new Set(['carrot', 'parsnip', 'radish', 'turnip', 'beetroot', 'peas', 'broad beans', 'bush beans', 'climbing beans', 'sweet corn'])
const trays = new Set(['tomato', 'capsicum', 'chilli', 'eggplant', 'broccoli', 'cauliflower', 'cabbage', 'celery', 'leek'])
const growingTips: Record<string, { spacing: string; light: string; container: string; harvest: string }> = {
  tomato: { spacing: '45–60 cm', light: 'Full sun', container: 'A large pot with support', harvest: 'Fruit takes on its ripe colour and gives slightly when gently squeezed.' },
  cauliflower: { spacing: '45–60 cm', light: 'Full sun', container: 'One plant in a large container', harvest: 'Cut while the head is firm and tightly packed.' },
  carrot: { spacing: '3–8 cm after thinning', light: 'Full sun', container: 'A deep pot with loose soil suits shorter varieties', harvest: 'Check the root shoulder at soil level and lift a sample.' },
  potato: { spacing: '30–40 cm', light: 'Full sun', container: 'A deep grow bag or pot with drainage', harvest: 'Lift a few early potatoes after flowering, or wait for the tops to die back for a main crop.' },
  lettuce: { spacing: '20–30 cm for heads', light: 'Sun or afternoon shade in hot weather', container: 'A wide pot or window box', harvest: 'Take outer leaves as needed, or cut the whole head.' },
  peas: { spacing: '5–10 cm', light: 'Full sun', container: 'A pot with a trellis for climbing varieties', harvest: 'Pick shelling peas when the pods fill out.' },
}
const monthNames = new Intl.DateTimeFormat('en-AU', { month: 'long' })

function MonthStrip({ label, activeMonths, currentMonth }: { label: string; activeMonths: string[]; currentMonth: string }) {
  return <div className="field-months" role="group" aria-label={`${label}: ${activeMonths.join(', ')}`}>
    {months.map((month, index) => <span key={month} data-in-season={activeMonths.includes(month)} title={monthNames.format(new Date(2026, index, 1))}
      aria-label={`${month}, ${activeMonths.includes(month) ? 'in window' : 'outside window'}`} aria-current={month === currentMonth ? 'date' : undefined}>{month}</span>)}
  </div>
}

export function FieldIllustration({ tile }: { tile: number }) {
  return <span className="field-illustration" aria-hidden="true" style={{ backgroundPosition: `${tile % 4 * 100 / 3}% ${Math.floor(tile / 4) * 100 / 3}%` }} />
}

interface Props {
  initialQuery?: string
  initialPlaceId?: string
  initialStoryId?: string
  initialFollowing?: boolean
  initialOnlyNow?: boolean
  initialTopic?: string
  garden: GardenData
  forecast?: LocalWeatherForecast | null
  onCheckForecast?: () => void
  forecastStatus?: string
  onSavePlans: (plans: GardenPlan[]) => Promise<boolean>
  onSavePlace: (place: GrowingPlace) => Promise<boolean>
  onOpenPlant: (id: string) => void
  onPlantingTrial: (draft: PlantingTrialDraft) => void
  onExplore: (question: string) => void
}

export default function SowingGuide({ initialQuery = '', initialPlaceId = '', initialStoryId = '', initialFollowing = false, initialOnlyNow = false, initialTopic, garden, forecast, onCheckForecast, forecastStatus, onSavePlans, onSavePlace, onOpenPlant, onPlantingTrial, onExplore }: Props) {
  const [climate, setClimate] = useState(() => {
    const saved = localStorage.getItem('sprig-sowing-climate')
    return climates.find(zone => zone === saved) ?? ''
  })
  const [month, setMonth] = useState(months[new Date().getMonth()])
  const [selectedTypes, setSelectedTypes] = useState<string[]>([])
  const [query, setQuery] = useState(initialQuery)
  const [onlyNow, setOnlyNow] = useState(initialOnlyNow)
  const [limit, setLimit] = useState(18)
  const [placeId, setPlaceId] = useState(initialPlaceId)
  const [answers, setAnswers] = useState<PlaceAnswers>({})
  const [goal, setGoal] = useState<PlantingGoal>('')
  const [alternativeStart, setAlternativeStart] = useState(0)
  const [moreChoices, setMoreChoices] = useState(0)
  const [following, setFollowing] = useState(initialFollowing)
  const [comparePlaces, setComparePlaces] = useState(false)
  const [useLocality, setUseLocality] = useState(true)
  const [selectedVariety, setSelectedVariety] = useState<{ crop: string; option: Variety }>()
  const [varietyFilter, setVarietyFilter] = useState('')
  const [ownVariety, setOwnVariety] = useState('')
  const varietyIndex = builtInVarieties()
  for (const story of garden.plantStories) {
    const name = story.variety?.trim()
    const parent = canonicalCropKey(story.plantName) ?? cropKey(story.plantName)
    const entry = entries.get(parent)
    if (!name || cropKey(name) === parent || !entry) continue
    const options = varietyIndex.get(parent) ?? []
    if (options.some(option => cropKey(option.name) === cropKey(name) || option.aliases?.some(alias => cropKey(alias) === cropKey(name)))) continue
    varietyIndex.set(parent, [...options, { name, group: 'From your garden', local: true }])
  }
  const matchingVarieties = (entry: GuideEntry, search: string) =>
    (varietyIndex.get(key(entry.name)) ?? []).filter(variety => varietyMatches(entry.name, variety, search))
  const [dismissedResult, setDismissedResult] = useState('')
  const [manualChoice, setChosen] = useState(() => {
    if (!initialQuery) return undefined
    const parent = canonicalCropKey(initialQuery)
    const exact = guide.find(entry => [entry.name, ...entry.aliases].some(name => key(name) === key(initialQuery)))
    const named = guide.filter(entry => matchingVarieties(entry, initialQuery).length > 0)
    return (exact && (entries.get(varietyParent(exact.name) ?? '') ?? exact)) ?? (named.length === 1 ? named[0] : undefined) ??
      (parent ? guide.find(entry => key(entry.name) === parent) ?? guide.find(entry => sameCrop(entry.name, initialQuery)) : undefined)
  })
  const [plan, setPlan] = useState<{
    name: string; kind: 'sow' | 'plant-out' | 'plant'; storyId?: string; placeId?: string; method?: StartMethod; seedSowingLocation?: "direct" | "elsewhere"; crop?: string; notes?: string; successor: boolean
  }>()
  const savingPlan = useRef(false)
  const [planBusy, setPlanBusy] = useState(false)
  const [planVariety, setPlanVariety] = useState("")
  const [planQuantity, setPlanQuantity] = useState("")
  const planFormRef = useRef<HTMLFormElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    if (!plan) return
    planFormRef.current?.scrollIntoView({ block: 'center' })
    planFormRef.current?.focus({ preventScroll: true })
  }, [plan])
  const [date, setDate] = useState(localDay())
  const [followUp, setFollowUp] = useState('')
  const [spaceReminder, setSpaceReminder] = useState(false)
  const [notice, setNotice] = useState('')
  const location = garden.weatherLocation
  const approximateLocation = !location?.countryCode && location?.label === 'Approximate device location'
  const regionSupported = supportedSowingRegion(location) || approximateLocation
  const zoneIndex = regionSupported ? climates.findIndex(zone => zone === climate) : -1
  const place = garden.growingPlaces.find(item => item.id === placeId)
  const spot = place && describePlantingPlace(place, garden, answers)
  function showFollowing(next: boolean) {
    setFollowing(next)
    setMoreChoices(0)
    setPlan(undefined)
    if (next) {
      setQuery(''); setSelectedTypes([]); setChosen(undefined); setOnlyNow(false)
      requestAnimationFrame(() => document.getElementById('place-planting-title')?.focus())
    }
  }
  const typeMatches = guide.filter(entry => (!selectedTypes.length || selectedTypes.includes(entry.category) || selectedTypes.includes(plantingCategory(entry)) || selectedTypes.some(type => referenceCategories.get(key(entry.name))?.has(type))))
  const eligible = typeMatches.filter(entry => !onlyNow || zoneIndex < 0 || windowMonths(entry.windows?.[zoneIndex] ?? '').includes(month))
  const matchesReference = (entry: GuideEntry, search: string) => {
    const term = cropKey(search).replace(/s$/, '')
    return ['bulb', 'corm', 'tuber', 'rhizome'].includes(term) && (entry.reference?.plantingStock?.toLowerCase().includes(term) ||
      (term === 'bulb' && referenceCategories.get(key(entry.name))?.has('Bulbs, corms, tubers and rhizomes')))
  }
  const matchesGroup = (entry: GuideEntry, search: string) => !varietyParent(entry.name) &&
    (cropMatchesQuery([entry.name, ...entry.aliases], search) ||
      [entry.name, ...entry.aliases].some(name => compactPlantName(name) === compactPlantName(search)) ||
      matchingVarieties(entry, search).length > 0 || matchesReference(entry, search))
  const browseMatches = eligible.filter(entry => matchesGroup(entry, query))
  const searchKey = cropKey(query)
  const hiddenByFilters = Boolean(searchKey && !browseMatches.length && guide.some(entry => matchesGroup(entry, query)))
  const spellingSuggestions = searchKey && !browseMatches.length && !hiddenByFilters
    ? suggestPlantSpellings(query, guide.filter(entry => !varietyParent(entry.name)).flatMap(entry => [
      entry.name, ...entry.aliases, ...(varietyIndex.get(key(entry.name)) ?? []).flatMap(variant => [
        variant.name, ...(variant.aliases ?? []),
      ]),
    ]))
    : []
  const singleResult = Boolean(searchKey && browseMatches.length === 1)
  const chosen = manualChoice && (!searchKey || browseMatches.includes(manualChoice) || Boolean(spot)) ? manualChoice :
    singleResult && searchKey !== dismissedResult ? browseMatches[0] : undefined
  const matchingAdvice = spot ? typeMatches.filter(entry => matchesGroup(entry, following ? '' : query)) : []
  const recentAtPlace = spot?.previous.slice().sort((a, b) => (b.completedAt ?? b.plantedDate).localeCompare(a.completedAt ?? a.plantedDate))[0]
  const priorFamily = [...(spot?.occupied ?? []), ...(recentAtPlace ? [recentAtPlace] : [])]
    .map(story => growingFamily(story.plantName)).find(Boolean)
  const assessment = spot ? assessPlantingCandidates(matchingAdvice, spot, zoneIndex, month, following, priorFamily) : undefined
  const seasonActive = onlyNow && zoneIndex >= 0
  const spotFits = (assessment?.choices ?? []).filter(choice => fitsPlantingGoal(choice, goal))
  const choices = spotFits.filter(choice => choice.window.length > 0 && (!seasonActive || choice.inWindow))
  const checkTiming = spotFits.filter(choice => choice.window.length === 0 || (seasonActive && !choice.inWindow && Boolean(query.trim())))
  const unsuitableSearch = !following && query.trim() ? (assessment?.ranked ?? []).filter(choice => choice.unsuitable) : []
  const unassessedSearch = !following && query.trim() ? matchingAdvice.filter(entry => !hasPlantingProfile(entry)) : []
  const start = choices.length > 3 && alternativeStart < choices.length ? alternativeStart : 0
  const orderedChoices = [...choices.slice(start), ...choices.slice(0, start)]
  const cropForAdvice = chosen?.referenceOnly ? '' : chosen?.name || (query.trim() && (guide.some(entry => !entry.referenceOnly &&
    [entry.name, ...entry.aliases].some(name => key(name) === key(query) || (canonicalCropKey(query) && sameCrop(name, query)))) || initialTopic) ? query.trim() : '')
  const monthLabel = monthNames.format(new Date(2026, months.indexOf(month), 1))
  const seasonalFilter = onlyNow && zoneIndex >= 0
  const choiceCount = Math.min(choices.length, 3 + moreChoices)
  const chosenKey = key(chosen?.name ?? '')
  const chosenVarieties = varietyIndex.get(chosenKey) ?? []
  const inferredVarieties = chosen ? matchingVarieties(chosen, query) : []
  const bestVariety = (entry: GuideEntry, matches: Variety[]) => {
    if (matches.length === 1) return matches[0]
    const q = cropKey(query)
    const crop = cropKey(entry.name)
    const exact = matches.filter(option => [option.name, ...(option.aliases ?? [])].some(label => {
      const name = cropKey(label)
      return [name, crop + ' ' + name, name + ' ' + crop].some(label => compactPlantName(label) === compactPlantName(q))
    }))
    return exact.length === 1 ? exact[0] : undefined
  }
  const activeVariety = selectedVariety?.crop === chosenKey ? selectedVariety.option : (chosen ? bestVariety(chosen, inferredVarieties) : undefined)
  const care = chosen ? plantCareFor(chosen.name, activeVariety?.name) : undefined
  const startingGuidance = chosen ? plantingGuidanceFor(chosen.name) : undefined
  const shownVarieties = chosenVarieties.filter(option => !varietyFilter.trim() || (chosen && varietyMatches(chosen.name, option, varietyFilter)))
  const varietyGroups = [...new Set(shownVarieties.map(option => option.group))]
  const selectedPlantName = chosen && activeVariety ? (cropKey(activeVariety.name).startsWith(chosenKey + ' ') ? activeVariety.name : chosen.name + ' ' + activeVariety.name) : chosen?.name
  function changeSearch(value: string) {
    setQuery(value); setDismissedResult(''); setSelectedVariety(undefined); setVarietyFilter(''); setOwnVariety('')
    setLimit(18); setMoreChoices(0); setChosen(undefined); setGoal(''); setAlternativeStart(0); setPlan(undefined); setComparePlaces(false)
  }
  function openEntry(entry: GuideEntry, variety?: Variety) {
    setDismissedResult(''); setChosen(entry); setSelectedVariety(variety ? { crop: key(entry.name), option: variety } : undefined); setVarietyFilter(''); setOwnVariety('')
    setPlan(undefined); setNotice(''); setComparePlaces(false)
    requestAnimationFrame(() => {
      const result = document.getElementById('sprig-chosen-crop')
      result?.focus({ preventScroll: true })
      result?.scrollIntoView({ block: 'start' })
    })
  }
  const chartDetails = chosen ? seedStarting[chosenKey] ?? chosen.aliases.map(alias => seedStarting[key(alias)]).find(Boolean) : undefined
  const guidance = growingTips[chosenKey]
  const hasCapacitySpacing = chosen ? Boolean(spacingForCrop(chosen)) : false
  const startingNotes = chartDetails ? [
    !hasCapacitySpacing && chartDetails[1] ? chartDetails[1] + ' cm between plants' : '',
    chartDetails[2] ? 'Germinates in about ' + chartDetails[2] + ' days' : '',
    chartDetails[3] ? 'Flowers in about ' + chartDetails[3] + ' days' : '',
  ].filter(Boolean).join(' · ') : ''
  const previous = chosen && garden.plantStories.filter(story =>
    [chosen.name, ...chosen.aliases].some(name => key(name) === key(story.plantName) ||
      key(name) === key(`${story.variety ?? ''} ${story.plantName}`)),
  ).sort((a, b) => (b.sownDate || b.plantedDate).localeCompare(a.sownDate || a.plantedDate))[0]
  const harvests = previous ? (garden.harvests ?? []).filter(harvest => harvest.plantStoryIds.includes(previous.id)) : []
  const previousPlace = garden.growingPlaces.find(place => place.id === previous?.currentGrowingPlaceId)
  const originStory = chosen && garden.plantStories.find(story => story.id === initialStoryId &&
    [chosen.name, ...chosen.aliases].some(name => sameCrop(name, story.plantName)))
  const seasonalWindow = chosen?.windows?.[zoneIndex] ?? ''
  const sowMonths = windowMonths(seasonalWindow)
  const monthIndex = months.indexOf(month)
  const monthInWindow = sowMonths.includes(month)
  const nextWindow = monthInWindow ? undefined : Array.from({ length: 12 }, (_, offset) => (monthIndex + 1 + offset) % 12)
    .find(index => sowMonths.includes(months[index]))
  const nextWindowLabel = nextWindow === undefined ? '' : monthNames.format(new Date(2026, nextWindow, 1))
  const plantingMethod = chosen?.reference?.start && chosen.reference.start !== 'bought-plant' ? chosen.reference.start : plantingMethods[chosenKey]
  const trayOption = chartDetails?.[0].includes('R') ?? trays.has(chosenKey)
  const directOption = chartDetails?.[0].includes('D') ?? direct.has(chosenKey)
  const method = chosen?.reference?.plantingStock && chosen?.windows ? 'Sowing from seed' : plantingMethod ? 'Plant in place' : trayOption && directOption ? 'Sow directly or start in trays' : trayOption ? 'Start in trays' : directOption ? 'Sow directly' : 'Seasonal window'
  const nurseryTiming = chosen && harvestEstimateEntries.find(([name]) => key(name) === chosenKey)?.[1].nursery
  const plantingOutMonths = new Set<string>()
  if (trayOption && nurseryTiming) {
    const [minDays, maxDays] = nurseryTiming
    for (const name of sowMonths) {
      const index = months.indexOf(name)
      const start = new Date(2026, index, 1 + minDays)
      const end = new Date(2026, index + 1, maxDays)
      for (const date = start; date <= end; date.setMonth(date.getMonth() + 1, 1)) plantingOutMonths.add(months[date.getMonth()])
    }
  }
  const timingMethods: { label: string; method: StartMethod; plantedOut?: boolean }[] = [
    { label: 'From sowing', method: 'seed' }, { label: 'From planting out', method: 'seed', plantedOut: true },
    { label: 'From planting a seedling', method: 'seedling' }, { label: 'From planting a nursery plant', method: 'bought-plant' },
    { label: 'From planting seed potatoes', method: 'seed-potato' }, { label: 'From planting a division', method: 'division' },
    { label: 'From planting a cutting', method: 'cutting' }, { label: 'From planting a bulb', method: 'bulb' },
    { label: 'From planting a rhizome', method: 'rhizome' }, { label: 'From planting a tuber', method: 'tuber' },
  ]
  const exactTimingName = chosen && activeVariety && varietyTimingName(chosen.name, activeVariety)
  const timing = chosen ? timingMethods.flatMap(option => {
    const estimate = getHarvestEstimate(exactTimingName || chosen.name, '', option.method, Boolean(option.plantedOut))
    return estimate && (!option.plantedOut || estimate.reference === 'planted-out') ? [{ ...option, estimate }] : []
  }).filter((entry, i, all) => all.findIndex(other => other.estimate.reference === entry.estimate.reference && other.estimate.daysMin === entry.estimate.daysMin && other.estimate.daysMax === entry.estimate.daysMax) === i) : []
  const readiness = chosen && getHarvestReadiness(chosen.name, '')
  const begin = (name: string, kind: 'sow' | 'plant-out' | 'plant', storyId?: string, choice?: PlantingChoice) => {
    const today = new Date()
    const monthIndex = months.indexOf(month)
    const next = ((months.indexOf(month) - today.getMonth()) + 12) % 12
    const extra = choice?.window.length && !choice.inWindow
      ? Array.from({ length: 12 }, (_, offset) => offset).find(offset => choice.window.includes(months[(monthIndex + offset) % 12])) ?? 0 : 0
    setDate(choice && !choice.window.length ? '' : next + extra ? localDay(new Date(today.getFullYear(), today.getMonth() + next + extra, 1)) : localDay(today))
    setFollowUp('')
    setSpaceReminder(following && Boolean(place))
    setNotice('')
    const method = choice?.profile.method
    const crop = canonicalCropKey(name) ?? key(name)
    const reference = choice ? entries.get(key(choice.entry.name))?.reference :
      chosen && (name === chosen.name || name.startsWith(chosen.name + ' ')) ? chosen.reference : undefined
    const start = storyId ? undefined : method === 'nursery' ? 'bought-plant' : kind === 'plant' ? reference?.start ?? plantingMethods[crop] : kind === 'sow' ? 'seed' : undefined
    const sowingNote = method === 'trays' ? 'Start in trays. The Growing Place is the intended destination.' :
      method === 'direct' && !spot?.containerSurface ? 'Sow directly at the Growing Place.' : undefined
    setPlanVariety(choice ? name.slice(choice.entry.name.length).trim() : activeVariety?.name ?? (chosen && name.startsWith(chosen.name + ' ') ? name.slice(chosen.name.length).trim() : ''))
    setPlanQuantity('')
    setPlan({ name, kind, storyId, crop: choice?.entry.name ?? chosen?.name, seedSowingLocation: kind === 'sow' && method === 'direct' ? 'direct' : kind === 'sow' && method === 'trays' && place ? 'elsewhere' : undefined, placeId: place?.id, method: start, successor: following,
      notes: [reference?.plantingStock && 'Planting stock: ' + reference.plantingStock + '.', sowingNote, spot?.containerSurface && 'Use suitable pots or grow bags at this place.', following && 'Check the space is free before planting.'].filter(Boolean).join(' ') || undefined })
  }

  const monthlyPicks = !spot && !chosen && !query.trim() && !selectedTypes.length && !onlyNow && <section className="field-crop">
      <h3>What to plant in {monthNames.format(new Date(2026, months.indexOf(month), 1))}</h3>
      {zoneIndex >= 0 ? <>
        <p>Seasonal picks for {climate.toLowerCase()} gardens</p>
        <div className="field-index">{guide.filter(entry => entry.category === 'Food crops' && windowMonths(entry.windows?.[zoneIndex] ?? '').includes(month))
          .sort((a, b) => Number(plantIllustrationTile(b.name) !== 11) - Number(plantIllustrationTile(a.name) !== 11)).slice(0, 8).map(entry =>
            <button key={entry.name} type="button" className="field-index-entry" onClick={() => openEntry(entry)}>
              <FieldIllustration tile={plantIllustrationTile(entry.name)} />
              <span><strong>{entry.name}</strong><small>{entry.windows?.[zoneIndex]}</small></span>
            </button>)}</div>
        <button type="button" className="field-button" onClick={() => { setOnlyNow(true); setSelectedTypes([]); requestAnimationFrame(() => document.getElementById('sprig-sowing-results')?.scrollIntoView({ block: 'start' })) }}>Browse all in season</button>
      </> : <p>{regionSupported ? 'Choose your Australian growing climate to see what to plant each month.' :
        'The saved locality is outside the Australian date guide. Use local seasonal advice or browse by growing conditions.'}</p>}
    </section>

  const showCatalogue = !(singleResult && chosen === browseMatches[0])
  const catalogue = showCatalogue && <div className="field-sowing-catalogue">
    <h3 className="field-results" id="sprig-sowing-results">{seasonalFilter ? `Plants to sow in ${monthLabel} · ${climate}` : searchKey ? 'Matching plants' : 'Plant encyclopedia'}</h3>
    <p role="status">Showing {Math.min(limit, browseMatches.length)} of {browseMatches.length} {seasonalFilter ? 'plants with a crop-level sowing window this month' : 'plant groups matching your filters'}.</p>
    <div className="field-index">{browseMatches.slice(0, limit).map(entry => {
      const found = matchingVarieties(entry, query)
      const familyHint = key(entry.name) === 'tomato' && /^cherry tomatoes?$/.test(key(query)) ? 'Cherry and small-fruited tomatoes' : ''
      const count = varietyIndex.get(key(entry.name))?.length ?? 0
      const name = key(entry.name)
      const inSeason = windowMonths(entry.windows?.[zoneIndex] ?? '').includes(month)
      return <button type="button" key={entry.name} className="field-index-entry" aria-pressed={chosen?.name === entry.name} onClick={() => openEntry(entry, bestVariety(entry, found))}>
        <FieldIllustration tile={plantIllustrationTile(name) === 11 ? (ornamentalIndex(entry) ? 9 : entry.category === 'Herbs' ? 8 : 11) : plantIllustrationTile(name)} />
      <span><strong>{entry.name}</strong><small>{entry.reference?.plantingStock ? entry.reference.plantingStock + ' · ' : ''}{inSeason ? `${found.length ? "Crop window" : "Sow in"} ${monthLabel} · ${entry.category}` : entry.category}</small>
        {found.length ? <small>{found.slice(0, 3).map(option => option.name).join(' · ')}{found.length > 3 && ' · and more'}</small> :
          familyHint ? <small>{familyHint}</small> : count > 0 && <small>{count} {ornamentalIndex(entry) ? 'species and varieties' : 'varieties to explore'}</small>}</span>
      </button>
    })}</div>
    {limit < browseMatches.length && <button type="button" className="field-button" onClick={() => setLimit(limit + 36)}>Show more plants</button>}
    {searchKey && !browseMatches.length && <div>
      {hiddenByFilters ? <p>This plant may be hidden by the filters. <button type="button" className="field-button" onClick={() => { setOnlyNow(false); setSelectedTypes([]); setLimit(18) }}>Search all plant types and months</button></p> : <>
        {spellingSuggestions.length ? <><p><strong>Did you mean one of these?</strong></p>
          <div className="field-actions">{spellingSuggestions.map(name =>
            <button type="button" className="field-button" key={name} onClick={() => changeSearch(name)}>{name}</button>)}</div></> :
          <p>Sprig has no entry for this name yet.</p>}
        <button type="button" className="field-button" onClick={() => begin(query.trim(), 'sow')}>Plan a sowing for {query.trim()}</button>
      </>}
    </div>}
  </div>
  const plantDetail = chosen && <article className="field-crop" id="sprig-chosen-crop" tabIndex={-1}>
      <div className="field-heading">
        <div><p className="section-label">{chosen.category}</p><h3>{chosen.name}</h3></div>
        <FieldIllustration tile={plantIllustrationTile(chosenKey) === 11 ? (ornamentalIndex(chosen) ? 9 : chosen.category === 'Herbs' ? 8 : 11) : plantIllustrationTile(chosenKey)} />
        <button type="button" className="field-button" onClick={() => { setDismissedResult(searchKey); setChosen(undefined); setSelectedVariety(undefined); setPlan(undefined); setComparePlaces(false); searchRef.current?.focus() }}>Close plant</button>
      </div>
      <section className="field-sowing-window" aria-label="When to sow or plant">
        <h4>When to sow or plant</h4>
        {!chosen.referenceOnly && sowMonths.length > 0 ? <>
          <p className="field-sowing-status"><strong>{monthInWindow ? "In the usual window" : "Outside the usual window"} in {monthLabel}.</strong>{nextWindowLabel && <> Next opens in {nextWindowLabel}.</>}</p>
        <p><strong>{method}</strong> · {climate} · {seasonalWindow}</p>
        <MonthStrip label={method} activeMonths={sowMonths} currentMonth={month} />
        <p className="field-sowing-legend">Green months are in the window. The outline marks the selected month.</p>
        {plantingOutMonths.size > 0 && <>
          <p><strong>Estimated planting-out window</strong> · From tray sowing plus {nurseryTiming?.join('–')} days to establish seedlings.</p>
          <MonthStrip label="Plant out" activeMonths={months.filter(name => plantingOutMonths.has(name))} currentMonth={month} />
        </>}
        {trayOption && <p>Plant out once seedlings are established and local conditions are suitable.</p>}
        </> : startingGuidance ? <p><strong>{startingGuidance.method}</strong>{' '}
          {startingGuidance.guidance}{' '}
          <a href={startingGuidance.source} target="_blank" rel="noreferrer">Read planting guidance</a>
        </p> : chosenKey === 'tulip' && zoneIndex >= 0 ? <p><strong>Plant bulbs in autumn once the soil cools.</strong>{' '}
          {climate === 'Subtropical' ? 'An Australian bulb grower suggests waiting until mid to late May in warm areas. Check whether your bulbs are already chilled and follow the supplier’s directions.' : 'Check your bulb supplier for the best local timing and chilling instructions.'}{' '}
          <a href="https://www.tesselaar.net.au/growing-guides/tulips" target="_blank" rel="noreferrer">Australian tulip timing guide</a>
        </p> : <p>{!regionSupported ? "No Australian calendar is shown for this locality. Check local growing guidance." : chosen.referenceOnly ?
          "No verified month-by-month calendar for this plant and starting method. Check the plant label or a local guide." : !climate ?
          "Choose your Australian growing climate above to see regional dates." :
          "No regional window is available for this plant. Check the seed packet or local growing guidance."}</p>}
      </section>
      {!chosen.referenceOnly && <section className="field-plant-care" aria-label="Growing and harvest timing">
        <h4>Growing and harvest timing</h4>
        {timing.length > 0 && <p><strong>First harvest or maturity{activeVariety ? exactTimingName ? ' · ' + activeVariety.name : ' · general crop estimate' : ''}</strong></p>}
      {timing.length > 0 ? <>
        <table className="field-timing" aria-label="Time to first harvest or maturity"><thead><tr><th scope="col">Starting point</th><th scope="col">Estimated time</th></tr></thead><tbody>{timing.map(({ label, estimate }) => {
          const scale = estimate.unit === 'months' ? 30.44 : 1
          const min = Math.round(estimate.daysMin / scale)
          const max = Math.round(estimate.daysMax / scale)
          return <tr key={label}><th scope="row">{label}</th><td><strong>{min}{min !== max && `–${max}`} {estimate.unit === 'months' ? 'months' : 'days'}</strong><small>{estimate.mode === 'production-start' ? 'To first picking or production' : 'To harvest maturity'}</small></td></tr>
        })}</tbody></table></> : <p><strong>First harvest or maturity:</strong> No verified estimate for this entry. Check the seed packet, plant label or local growing guidance.</p>}
        {canonicalCropKey(chosen.name) === 'tomato' ? <>
          <p><strong>Flowering to ready to pick:</strong> Utah State Extension gives about 25–35 days from flowering to mature fruit, depending on variety and temperature. This is not 25–35 days from sowing. Pick when the fruit reaches the colour and size expected for the variety.</p>
          <p><strong>How long it produces:</strong> Bush (determinate) varieties often give a concentrated flush. Minnesota Extension describes roughly four to six weeks of ripening for bush types in its growing guide. Vining (indeterminate) types can keep flowering and ripening while conditions suit; there is no fixed end date.</p>
          <p><strong>Winter:</strong> Frost can end the crop. Don’t count on the same plant returning next season.</p>
          <p><a href="https://extension.usu.edu/yardandgarden/research/tomatoes-in-the-garden" target="_blank" rel="noreferrer">Utah State Extension: fruit maturity</a>{' · '}<a href="https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/growing-tomatoes" target="_blank" rel="noreferrer">Minnesota Extension: tomato harvest patterns</a></p>
        </> : <>
          <p><strong>Ready to pick:</strong> {readiness?.text ?? guidance?.harvest ?? care?.notes[3] ?? 'No verified picking cue for this entry. Check the plant label or a local guide.'}</p>
          <p><strong>Harvest pattern and duration:</strong> {care?.notes[3] && (readiness?.text || guidance?.harvest) ? care.notes[3] + ' ' : ''}No separate duration estimate is available. A first-harvest estimate doesn’t tell you how long picking will continue.</p>
          {care?.notes[4] && <p><strong>Winter and regrowth:</strong> {care.notes[4]}</p>}
        </>}
      </section>}
      <section className="field-plant-care" aria-label="What this plant needs">
        <h4>What this plant needs</h4>
        {care ? <>
          {activeVariety && <p className="field-care-scope">{care.cultivarSpecific ? <>Care for {activeVariety.name} specifically.</> :
            <>This is the guide for {care.crop.toLowerCase()} in general. Check the {activeVariety.name} label where its needs differ.</>}</p>}
          <dl>{plantCareLabels.map((label, index) => <div key={label}>
            <dt>{label}</dt><dd>{care.notes[index]}</dd>
          </div>)}</dl>
          <a href={care.source} target="_blank" rel="noreferrer">Read the {care.crop.toLowerCase()} growing source</a>
        </> : <>
          <p>A full growing guide for {chosen.name.toLowerCase()} isn't available yet. That doesn't mean it won't grow in your garden.</p>
          {chosen.reference && <a href={chosen.reference.source} target="_blank" rel="noreferrer">Check the plant reference</a>}
        </>}
      </section>
      {chosen.reference?.plantingStock && <p><strong>Planting stock:</strong> {chosen.reference.plantingStock}.</p>}
      {chosen.referenceOnly && <p><strong>Plant reference.</strong> {hasPlantingProfile(chosen) ? 'Sprig can check this plant against the spot, but has no month-by-month window for this planting method.' : "Sprig hasn't assessed this plant for your spot yet."} <a href={chosen.reference?.source} target="_blank" rel="noreferrer">Check the plant source</a> for more information.</p>}
      {activeVariety && <section className="field-history" aria-label="Selected variety">
        <p className="section-label">{activeVariety.group}</p><h4>{activeVariety.name}</h4>
        {activeVariety.note && <p>{activeVariety.note}</p>}
        {activeVariety.source && <p><a href={activeVariety.source} target="_blank" rel="noreferrer">Variety source</a></p>}
        <p>{chosen.referenceOnly || ornamentalIndex(chosen) ? 'Check the supplier label or a local reference for this plant’s growing conditions.' : 'The sowing window above and growing notes below are for the crop, not a recommendation for this variety.'}</p>
      </section>}
      {chosenVarieties.length > 0 && <details className="field-source" open={inferredVarieties.length > 1 && !activeVariety ? true : undefined} key={chosen.name + ':' + (activeVariety?.name ?? '')}>
        <summary>Browse {chosenVarieties.length} {ornamentalIndex(chosen) ? 'species and varieties' : 'varieties'} of {chosen.name.toLowerCase()}</summary>
        <p>A growing reference, not a complete list. An entry is not a recommendation for this place or month.</p>
        <label>Filter varieties<input type="search" value={varietyFilter} onChange={event => setVarietyFilter(event.target.value)} /></label>
        {varietyGroups.map(group => <div key={group}><h4>{group}</h4>
          <div className="field-actions">{shownVarieties.filter(option => option.group === group).sort((a,b) => a.name.localeCompare(b.name)).map(option =>
            <button key={option.name} type="button" className="field-button" aria-pressed={activeVariety?.name === option.name} onClick={() => openEntry(chosen, option)}>{option.name}</button>
          )}</div></div>)}
        {!shownVarieties.length && <p>No varieties match that search.</p>}
      </details>}
      <details className="field-source" key={chosen.name + ':own'}><summary>Plan your own variety</summary>
        <p>Not listed? Use the name on your label. Varieties you record in Plant Stories also appear in this plant’s list.</p>
        <label>Variety name<input value={ownVariety} maxLength={100} onChange={event => setOwnVariety(event.target.value)} /></label>
        <button type="button" className="field-button" disabled={!ownVariety.trim()} onClick={() =>
          begin(chosen.name + ' ' + ownVariety.trim(), plantingMethod || plantingForm(chosen) ? 'plant' : 'sow')}>Plan this variety</button>
      </details>
      {!chosen.referenceOnly && <>
      <button type="button" className="field-button" aria-expanded={comparePlaces} onClick={() => setComparePlaces(!comparePlaces)}>Where in my garden would this grow best?</button>
      {comparePlaces && <div className="field-history">
        {garden.growingPlaces.length === 0 ? <p>Add a Growing Place to compare conditions.</p> : (() => {
          const rankedPlaces = garden.growingPlaces.flatMap(candidate => {
            const result = recommendPlanting(chosen, describePlantingPlace(candidate, garden), zoneIndex, month)
            return result ? [{ place: candidate, result }] : []
          }).sort((a, b) => b.result.score - a.result.score).slice(0, 4)
          return rankedPlaces.length ? <ul>{rankedPlaces.map(candidate => <li key={candidate.place.id}>
            <button type="button" className="field-button" onClick={() => { setPlaceId(candidate.place.id); setAnswers({}); setMoreChoices(0); setFollowing(false); setComparePlaces(false); setPlan(undefined) }}>{candidate.place.name}</button>
            <p><strong>{candidate.result.fit}.</strong> {candidate.result.unsuitable ? candidate.result.checks[0] : candidate.result.reasons[0] ?? candidate.result.checks[0]}</p>
            <p>{candidate.result.timing} {candidate.result.evidence.summary}</p>
          </li>)}</ul> : <p>There isn’t enough plant guidance to rank places for this entry yet.</p>
        })()}
      </div>}
      <PlantingCapacity key={chosen.name + ':' + (place?.id ?? '') + ':' + Boolean(spot?.containerSurface)}
        entry={chosen} place={place} usingAreaContainers={spot?.containerSurface} />
      {(startingNotes || guidance) && <div><h4>Starting and harvest tips</h4>
        {startingNotes && <p>{startingNotes}</p>}
        {guidance && <>{!care && <p>{!chartDetails && !hasCapacitySpacing && `${guidance.spacing} between plants · `}{guidance.light} · {guidance.container}</p>}<p>{guidance.harvest}</p></>}
      </div>}
      {previous && <div className="field-history"><h4>Last time in your garden</h4>
        <button type="button" className="field-button" onClick={() => onOpenPlant(previous.id)}>{previous.displayName || previous.plantName}</button>
        <p>{previous.sownDate ? `Sown ${previous.sownDate}` : previous.plantedDate ? `Started ${previous.plantedDate}` : 'Start date unknown'}{previousPlace && ` · ${previousPlace.name}`}</p>
        <p>{harvests.length ? `${harvests.length} harvest record${harvests.length === 1 ? '' : 's'}. ${harvests.slice().sort((a, b) => b.date.localeCompare(a.date))[0].notes ?? ''}` : 'No harvest recorded yet.'}</p>
        <button type="button" className="field-button" onClick={() => begin(chosen.name, previous.startMethod === 'seed' ? 'sow' : 'plant', previous.id)}>Plan again</button>
      </div>}
      <details className="field-source"><summary>Sources and growing notes</summary><ul>{[...new Map([
        ...timing.map(({ estimate }) => [estimate.source.url, estimate.source.label] as const),
        ...(chartDetails ? [[seedStartingSource, 'Seed starting guide']] as const : []),
        ...(readiness ? [[readiness.url, 'Harvest guidance']] as const : []),
        ...(chosen.reference ? [[chosen.reference.source, 'Plant reference']] as const : []),
      ]).entries()].map(([url, label]) => <li key={url}><a href={url} target="_blank" rel="noreferrer">{label}</a></li>)}
      <li><a href={sowingSource} target="_blank" rel="noreferrer">Australian sowing chart</a></li></ul></details>
      </>}
      <div className="field-actions"><button type="button" className="field-button" onClick={() => begin(selectedPlantName ?? chosen.name, plantingMethod || plantingForm(chosen) ? 'plant' : 'sow')}>{plantingMethod || plantingForm(chosen) ? 'Plan planting' : 'Plan a sowing'}</button>
      {!chosen.referenceOnly && trayOption && !(activeVariety && chosen.reference?.plantingStock) && <button type="button" className="field-button" onClick={() => begin(selectedPlantName ?? chosen.name, 'plant-out')}>Plan planting out</button>}</div>
    </article>

  return <section className="field-guide" aria-label="When to Sow">
    <header className="field-heading"><div><p className="section-label">Plant encyclopedia</p><h2>When to Sow</h2><p>Browse crops, herbs, fruit, flowers and bulbs. Check a growing window where one is available.</p></div><FieldIllustration tile={11} /></header>
    <div className="field-controls">
      <label>Growing Place (optional)<select value={place?.id ?? ''} onChange={event => {
        setPlaceId(event.target.value); setAnswers({}); setMoreChoices(0); setFollowing(false); setPlan(undefined)
        setGoal(''); setAlternativeStart(0); setQuery(''); setChosen(undefined); setComparePlaces(false)
      }}><option value="">Regional view</option>{garden.growingPlaces.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>Find a plant<input ref={searchRef} type="search" value={query} placeholder="Try Genuwine, lemon myrtle or tulip" onChange={event => changeSearch(event.target.value)} /></label>
      <label>Australian growing climate<select aria-describedby="sowing-climate-help" value={climate} disabled={!regionSupported} onChange={event => {
        const next = climates.find(zone => zone === event.target.value) ?? ''
        setClimate(next)
        setMoreChoices(0)
        if (next) localStorage.setItem('sprig-sowing-climate', next)
        else { localStorage.removeItem('sprig-sowing-climate'); setOnlyNow(false) }
      }}><option value="">Choose your climate</option>{climates.map(zone => <option key={zone}>{zone}</option>)}</select></label>
      <label>Month<select aria-label="Month" value={month} onChange={event => { setMonth(event.target.value); setMoreChoices(0) }}>{months.map(label => <option key={label}>{label}</option>)}</select></label>
      <details className="field-type-picker">
        <summary>{spot ? 'Filter suggestions by plant type' : 'Plant type'} · {selectedTypes.length ? selectedTypes.join(', ') : 'All plants'}</summary>
        <fieldset>
          <legend>Choose any plant types</legend>
          {categories.map(label => <label key={label} className="field-check">
            <input type="checkbox" checked={selectedTypes.includes(label)} onChange={event => {
              const checked = event.target.checked
              setSelectedTypes(types => checked ? [...types, label] : types.filter(type => type !== label))
              setLimit(18)
              setMoreChoices(0)
              setAlternativeStart(0)
              setChosen(undefined)
              setComparePlaces(false)
              setPlan(undefined)
            }} /> {label}
          </label>)}
          {selectedTypes.length > 0 && <button type="button" className="field-button" onClick={() => {
            setSelectedTypes([])
            setLimit(18)
            setMoreChoices(0)
          }}>Clear plant types</button>}
        </fieldset>
      </details>
      <label className="field-check"><input type="checkbox" disabled={zoneIndex < 0} checked={zoneIndex >= 0 && onlyNow} onChange={event => { setOnlyNow(event.target.checked); setMoreChoices(0) }} /> {spot ? 'Limit dated suggestions to' : 'Show plants to sow in'} {monthLabel}</label>
    </div>
    <p id="sowing-climate-help">{regionSupported
      ? !climate ? 'Choose an Australian climate to see which suggestions are in season. If you’re unsure, you can still browse what fits; dates stay unconfirmed.' : 'You can browse by climate alone or use a saved locality for weather checks.'
      : 'Browse what fits without Australian sowing dates; check local guidance for timing.'}</p>
    {!spot && monthlyPicks}
    {(searchKey || !spot) && <>{catalogue}{plantDetail}</>}
    {spot && <>
      {(query || selectedTypes.length > 0) && <button type="button" className="field-button" onClick={() => {
        setQuery(''); setSelectedTypes([]); setChosen(undefined); setMoreChoices(0); setComparePlaces(false)
      }}>Show other plants for this place</button>}
      <PlacePlantingAdvice spot={spot} choices={orderedChoices.slice(0, choiceCount)} answers={answers}
        checkTiming={checkTiming} unsuitableSearch={unsuitableSearch} unassessedSearch={unassessedSearch}
        varietyCount={entry => varietyIndex.get(key(entry.name))?.length ?? 0}
        varietyLabel={entry => query.trim() ? bestVariety(entry, matchingVarieties(entry, query))?.name : undefined}
        onOpenReference={entry => openEntry(entry, bestVariety(entry, matchingVarieties(entry, query)))}
        goal={goal} onGoal={value => {
          setGoal(value); setAlternativeStart(0); setMoreChoices(0); setChosen(undefined); setQuery('')
          setComparePlaces(false); setPlan(undefined)
        }} onDifferent={() => { setAlternativeStart((start + 3) % choices.length); setMoreChoices(0) }}
        onAnswers={update => { setAnswers(update); setMoreChoices(0); setAlternativeStart(0) }}
        onSavePlace={async updated => {
          if (!await onSavePlace(updated)) return false
          setAnswers(current => ({
            room: current.room, adviceMode: current.adviceMode, freeBed: current.freeBed,
            freeLengthCm: current.freeLengthCm, freeWidthCm: current.freeWidthCm, browseVolumes: current.browseVolumes,
            containerLitres: current.containerLitres, containerVolumeBands: current.containerVolumeBands,
          }))
          return true
        }}
        onChoose={choice => openEntry(choice.entry, bestVariety(choice.entry, matchingVarieties(choice.entry, query)))}
        onPlan={choice => {
          const cultivar = query.trim() && bestVariety(choice.entry, matchingVarieties(choice.entry, query))
          begin(choice.entry.name + (cultivar ? ' ' + cultivar.name : ''), ['plant', 'nursery'].includes(choice.profile.method) ? 'plant' : 'sow', undefined, choice)
        }}
        totalChoices={choices.length} assessedCount={assessment?.assessed ?? 0} notAssessedCount={assessment?.notAssessed ?? 0} seasonalLabel={seasonalFilter ? `${monthLabel} · ${climate}` : undefined}
        onMore={() => setMoreChoices(count => count + 6)}
        onIncludeLater={() => { setOnlyNow(false); setMoreChoices(0) }}
        forecast={useLocality && month === months[new Date().getMonth()] ? forecast : undefined}
        following={following} onFollow={() => showFollowing(!following)}
        onExplore={() => onExplore(`Help me choose what to plant in a ${spot.place.kind.replaceAll('-', ' ')}. ${spot.usingAreaContainers ? 'I am growing in pots or grow bags here, not planting into the ground. ' : ''}${spot.sunlight ? `Light: ${spot.sunlight}. ` : ''}${spot.space ? `Space: ${spot.space}. ` : ''}Explain options and when to plant, flag any missing facts, and distinguish general advice from more uncertain ideas.`)}
      />
      {following && <p>{priorFamily && `The shortlist skips known ${priorFamily} choices so you can consider a different family. `}
        If the space will sit empty, compare a locally suitable cover crop with planting another crop right away. Allow time for the cover crop to finish before the next planting.</p>}
    </>}
    {spot && !searchKey && <>{plantDetail}{catalogue}</>}
    {plan && <form ref={planFormRef} tabIndex={-1} aria-labelledby="field-sowing-plan-title" className="field-crop" onSubmit={async event => {
      event.preventDefault()
      if (savingPlan.current) return
      const gap = Number(followUp)
      const story = garden.plantStories.find(item => item.id === plan.storyId)
      const timestamp = new Date().toISOString()
      const create = (day: string, title: string): GardenPlan => ({
        id: crypto.randomUUID(), date: day, title, kind: plan.kind, status: 'planned', createdAt: timestamp,
        referencePlantStoryId: plan.storyId,
        growingPlaceIds: plan.placeId ? [plan.placeId] : [],
        notes: plan.notes,
        plannedPlant: { plantName: story?.plantName || plan.crop || plan.name, variety: planVariety.trim() || story?.variety,
          quantity: planQuantity ? Number(planQuantity) : undefined,
          seedSowingLocation: plan.seedSowingLocation,
          startMethod: plan.method ?? story?.startMethod },
      })
      const title = `${plan.kind === 'sow' ? 'Sow' : plan.kind === 'plant-out' ? 'Plant out' : 'Plant'} ${plan.name}`
      const batch = [create(date, title)]
      if (plan.kind === 'sow' && gap > 0) batch.push(create(shiftDay(date, gap), `Sow another batch of ${plan.name}`))
      const planPlace = garden.growingPlaces.find(item => item.id === plan.placeId)
      if (spaceReminder && plan.successor && planPlace) batch.push({
        id: crypto.randomUUID(),
        title: `Check if ${planPlace.name} has room for ${plan.name}`,
        date,
        kind: 'garden-task',
        status: 'planned',
        createdAt: timestamp,
        growingPlaceIds: [planPlace.id],
        notes: `Check whether the current plants are finished and there is space for ${plan.name}. If the space is still occupied, move the planting plan to a later date.`,
      })
      savingPlan.current = true
      setPlanBusy(true)
      setNotice("")
      try {
        if (!await onSavePlans(batch)) { setNotice("Could not save the plan. Your draft is still here; try again."); return }
      } catch { setNotice("Could not save the plan. Your draft is still here; try again."); return }
      finally { savingPlan.current = false; setPlanBusy(false) }
      setPlan(current => current === plan ? undefined : current)
      setNotice(spaceReminder && plan.successor && planPlace ? 'Planting plan and space check added to Calendar.' :
        batch.length === 1 ? 'Plan added to Calendar.' : 'Both sowings were added to Calendar.')
    }}>
      <h3 id="field-sowing-plan-title">Plan {plan.name}</h3>
      {plan.successor && spot && <PlantingHistory spot={spot} crop={plan.name} />}
      {plan.placeId && <p>Growing Place: {garden.growingPlaces.find(item => item.id === plan.placeId)?.name}</p>}
      <div className="field-controls"><label>{plan.successor ? 'When do you hope to plant?' : 'Date'}<input type="date" required value={date} onChange={event => setDate(event.target.value)} /></label>
      <label>Variety (optional)<input value={planVariety} onChange={event => setPlanVariety(event.target.value)} /></label>
      <label>Intended quantity (optional)<input type="number" min="1" step="1" value={planQuantity} onChange={event => setPlanQuantity(event.target.value)} /></label>
      {plan.kind === 'sow' && <label>Second sowing in days (optional)<input type="number" min="1" max="365" value={followUp} onChange={event => setFollowUp(event.target.value)} /></label>}</div>
      {plan.successor && plan.placeId && <label className="field-check">
        <input type="checkbox" checked={spaceReminder} onChange={event => setSpaceReminder(event.target.checked)} />
        Add a Calendar reminder to check for room that day
      </label>}
      <div className="field-actions"><button className="field-button" type="submit" disabled={planBusy}>{planBusy ? "Saving…" : "Save to Calendar"}</button><button className="field-button" type="button" disabled={planBusy} onClick={() => setPlan(undefined)}>Cancel</button></div>
    </form>}
    {notice && <p role="status">{notice}</p>}
    {(cropForAdvice || initialTopic) && <PlantingCompanions
      initialTopic={initialTopic || (cropForAdvice ? 'pair' : undefined)} key={placeId + ':' + cropForAdvice}
      plant={cropForAdvice || undefined} plantStoryId={originStory?.id ?? previous?.id}
      spot={query.trim() && !cropForAdvice ? undefined : spot} onTrial={onPlantingTrial} onNext={() => showFollowing(true)} />}
    {spot && !query.trim() && !chosen && !initialTopic && <PlantingCompanions
      key={placeId + ':place-care'} spot={spot} plantStoryId={originStory?.id ?? previous?.id}
      onTrial={onPlantingTrial} onNext={() => showFollowing(true)} />}
    {garden.weatherLocation && <p>{useLocality ? `Locality from Garden Weather: ${garden.weatherLocation.label}.` : 'Climate-only view.'}
      {' '}<button type="button" className="field-button" onClick={() => setUseLocality(!useLocality)}>{useLocality ? 'Use climate only' : 'Use saved locality'}</button>
      {useLocality && spot && month === months[new Date().getMonth()] && onCheckForecast && !forecast && <>
        {' '}<button type="button" className="field-button" onClick={onCheckForecast}>Check regional forecast</button>
        {forecastStatus && <span role="status"> {forecastStatus}</span>}
      </>}
    </p>}
    {approximateLocation && <p>Device location supplies weather. Choose your Australian growing climate above to use the Australian sowing calendar.</p>}
    {!regionSupported && <p>Australian dates are hidden for this locality. Use local frost and seasonal guidance to confirm when to plant.</p>}

  </section>
}
