import { groundTypePresets, growingSystemPresets } from '../../data/growingPresets'
import {
  useState,
  type FormEvent,
} from 'react'

import FormTemplate from '../templates/FormTemplate'


import AddGrowingPlaceForm from './AddGrowingPlaceForm'

import SprigPicker from '../sprig/SprigPicker'
import SprigPhotoPicker from '../photos/SprigPhotoPicker'

import type {
  PlantStorySplitAllocationInput,
  PlantStorySplitRequest,
} from '../../utils/plantLineage'

import type {
  GardenPlan,
  GardenProduct,
  GrowingGroundMethod,
  GrowingGroundType,
  GrowingPlace,
  GrowingSetup,
  GrowingSetupCategory,
  Ingredient,
  PlantGrowingHistoryEntry,
  PlantHarvestTimingUnit,
  PlantHarvestTimingMode,
  PlantOriginType,
  PlantStory,
  SeedlingFloweringState,
  StartMethod,
  SprigPhotoMetadata,
} from '../../types'


import type { GardenData, HistoricalWeatherDay } from '../../types'
import WeatherDateContext from '../weather/WeatherDateContext'
import HistoricalWeatherAction from '../weather/HistoricalWeatherAction'
import useHistoricalWeather from '../../hooks/useHistoricalWeather'
import { weatherOnDay } from '../../utils/weatherEvidence'
import { getHarvestEstimate, getHarvestReadiness, getMissingHarvestEstimateMessage, type HarvestEstimateReference } from '../../data/harvestEstimates'
import HarvestCalendarReminder from '../HarvestCalendarReminder'
import { calculateGardenTimingWindow, formatGardenTimingDate, formatGardenTimingWindow } from '../../utils/gardenTimingUtils'

interface AddPlantFormProps {
  onAddPlan: (plan: GardenPlan) => void
  weather: Pick<GardenData, 'weatherReadings' | 'weatherLocation'>
  onSaveWeatherHistory: (days: HistoricalWeatherDay[]) => number
  GrowingPlaces: GrowingPlace[]
  GrowingSetups: GrowingSetup[]
  PlantStories?: PlantStory[]
  Ingredients: Ingredient[]
  Products: GardenProduct[]

  onAddPlant: (
    plant: PlantStory,
  ) => void

  onAddPlantWithSplit?: (
    plant: PlantStory,
    request: PlantStorySplitRequest,
  ) => string | undefined

  onUpdatePlant?: (
    plant: PlantStory,
  ) => void

  plantToEdit?: PlantStory

  variationFrom?: PlantStory

  planToRecord?: GardenPlan
  observation?: import('../../types').GardenNote

  onAddGrowingPlace: (
    place: GrowingPlace,
  ) => void

  onAddRecipe: (
    recipe: GrowingSetup,
  ) => void

  onUpdateRecipe?: (
    recipe: GrowingSetup,
  ) => void

  onDeleteRecipe?: (
    recipeId: string,
  ) => boolean | void

  onAddIngredient: (
    ingredient: Ingredient,
  ) => void

  onAddProduct: (
    product: GardenProduct,
  ) => void

  onClose: () => void
}


interface QuickPresetOption {
  value: string
  label: string
}


interface BatchAllocationDraft
  extends PlantStorySplitAllocationInput {
  id: string
}


const START_METHOD_NOUNS: Record<
  StartMethod,
  { singular: string; plural: string }
> = {
  seed: { singular: 'seed', plural: 'seeds' },
  seedling: { singular: 'seedling', plural: 'seedlings' },
  cutting: { singular: 'cutting', plural: 'cuttings' },
  sucker: { singular: 'sucker', plural: 'suckers' },
  'seed-potato': { singular: 'seed potato', plural: 'seed potatoes' },
  tuber: { singular: 'tuber', plural: 'tubers' },
  bulb: { singular: 'bulb', plural: 'bulbs' },
  rhizome: { singular: 'rhizome', plural: 'rhizomes' },
  division: { singular: 'division', plural: 'divisions' },
  'bought-plant': { singular: 'bought plant', plural: 'bought plants' },
  spores: { singular: 'spore', plural: 'spores' },
  'mushroom-spawn': { singular: 'spawn sample', plural: 'spawn samples' },
  'mushroom-kit': { singular: 'mushroom kit', plural: 'mushroom kits' },
  other: { singular: 'item', plural: 'items' },
}


function getStartingSetupQuestion(
  startMethod: StartMethod,
  quantity: string,
): string {
  const isPlural = Number(quantity) > 1

  if (startMethod === 'other' || startMethod === 'spores' || startMethod === 'mushroom-spawn') {
    return isPlural
      ? 'How were they started? (Optional)'
      : 'How was it started? (Optional)'
  }

  const nouns = START_METHOD_NOUNS[startMethod]

  return isPlural
    ? `How were the ${nouns.plural} started? (Optional)`
    : `How was this ${nouns.singular} started? (Optional)`
}


/* =======================================
   PLANT ID
======================================= */

function createPlantId(
  plantName: string,
): string {
  const safeName =
    plantName
      .trim()
      .toLowerCase()
      .replace(
        /[^a-z0-9]+/g,
        '-',
      )
      .replace(
        /^-|-$/g,
        '',
      )

  return `${
    safeName ||
    'plant'
  }-${Date.now()}`
}


/* =======================================
   GROWING SETUP ID
======================================= */

function createGrowingSetupId(
  name: string,
  category:
    GrowingSetupCategory,
): string {
  const safeName =
    name
      .trim()
      .toLowerCase()
      .replace(
        /[^a-z0-9]+/g,
        '-',
      )
      .replace(
        /^-|-$/g,
        '',
      )

  return `${
    category
  }-${
    safeName ||
    'growing-setup'
  }-${Date.now()}`
}


/* =======================================
   INGREDIENT ID
======================================= */

function createIngredientId(
  name: string,
): string {
  const safeName =
    name
      .trim()
      .toLowerCase()
      .replace(
        /[^a-z0-9]+/g,
        '-',
      )
      .replace(
        /^-|-$/g,
        '',
      )

  return `ingredient-${
    safeName ||
    'garden-material'
  }-${Date.now()}`
}


/* =======================================
   GROWING HISTORY ID
======================================= */

function createGrowingHistoryId(
  plantId: string,
  suffix: string,
): string {
  return `${plantId}-growing-history-${Date.now()}-${suffix}`
}


/* =======================================
   UNIQUE IDS
======================================= */

function uniqueIds(
  ids: Array<
    string |
    undefined
  >,
): string[] {
  return Array.from(
    new Set(
      ids.filter(
        (
          id,
        ): id is string =>
          Boolean(
            id,
          ),
      ),
    ),
  )
}


function arraysContainSameIds(
  first: string[],
  second: string[],
): boolean {
  if (
    first.length !==
    second.length
  ) {
    return false
  }

  const firstSorted =
    [...first].sort()

  const secondSorted =
    [...second].sort()

  return firstSorted.every(
    (
      value,
      index,
    ) =>
      value ===
      secondSorted[index],
  )
}


/* =======================================
   GROWING SETUP LABELS
======================================= */

function getGrowingSetupCategoryLabel(
  setup: GrowingSetup,
): string {
  switch (
    setup.category
  ) {
    case 'own-mix':
      return 'My Recipe'

    case 'bought-mix':
      return 'Bought Mix'

    case 'ground-type':
      return 'Ground Type'

    case 'growing-system':
      return 'Growing System'

    default:
      return 'Growing Record'
  }
}


function getGrowingSetupCategoryHeading(
  category:
    GrowingSetupCategory,
): string {
  switch (
    category
  ) {
    case 'own-mix':
      return 'My Recipes'

    case 'bought-mix':
      return 'Bought Mixes'

    case 'ground-type':
      return 'Ground Types'

    case 'growing-system':
      return 'Growing Systems'

    default:
      return 'Growing Records'
  }
}


function getGrowingSetupCategoryHelper(
  category:
    GrowingSetupCategory,
): string {
  switch (
    category
  ) {
    case 'own-mix':
      return 'A mix or recipe you put together yourself.'

    case 'bought-mix':
      return 'A prepared soil, potting mix or other medium you bought.'

    case 'ground-type':
      return 'The existing ground or soil this plant is growing directly in.'

    case 'growing-system':
      return 'The container or growing system, such as a grow bag, wicking bed or hydroponic system.'

    default:
      return ''
  }
}


/* =======================================
   PLANT ORIGIN LABEL
======================================= */

function getPlantOriginLabel(
  originType:
    PlantOriginType,
): string {
  switch (
    originType
  ) {
    case 'bought':
      return 'Bought'

    case 'saved-from-garden':
      return 'Saved from my garden'

    case 'propagated-from-plant':
      return 'Propagated from another plant'

    case 'gifted':
      return 'Given to me'

    case 'swapped':
      return 'Swapped'

    case 'found-or-existing':
      return 'Found or already growing'

    case 'unknown':
      return 'Not sure'

    case 'other':
      return 'Something else'

    default:
      return 'Not recorded'
  }
}


/* =======================================
   PLAN START METHOD
======================================= */

function getPlanStartingMethod(
  plan:
    GardenPlan | undefined,
): StartMethod {
  if (
    plan
      ?.plannedPlant
      ?.startMethod
  ) {
    return plan
      .plannedPlant
      .startMethod
  }

  if (
    plan?.kind ===
    'sow'
  ) {
    return 'seed'
  }

  return 'seedling'
}


/* =======================================
   PLAN TIMING REFERENCE
======================================= */

function getPlanHarvestTimingReference(
  plan:
    GardenPlan | undefined,
): PlantStory['harvestTimingReference'] {
  const timingAssumption =
    plan?.timingAssumption

  if (
    !timingAssumption
  ) {
    return undefined
  }

  return {
    sourceType:
      timingAssumption.referenceType,
  }
}


/* =======================================
   TIMING CONVERSION
======================================= */

function daysPerTimingUnit(
  unit:
    PlantHarvestTimingUnit,
): number {
  switch (
    unit
  ) {
    case 'weeks':
      return 7

    case 'months':
      return 30

    case 'days':
    default:
      return 1
  }
}


function formatHarvestEstimateInput(days: number | undefined, unit: PlantHarvestTimingUnit): string {
  if (days === undefined || !Number.isFinite(days)) return ''
  return String(Math.round(days / daysPerTimingUnit(unit)))
}

function convertDaysToDisplayValue(
  days:
    number | undefined,
  unit:
    PlantHarvestTimingUnit,
): string {
  if (
    days === undefined ||
    !Number.isFinite(
      days,
    )
  ) {
    return ''
  }

  const divisor =
    daysPerTimingUnit(
      unit,
    )

  const converted =
    days /
    divisor

  const rounded =
    Math.round(
      converted *
      100,
    ) /
    100

  return String(
    rounded,
  )
}


function convertDisplayValueToDays(
  value: string,
  unit:
    PlantHarvestTimingUnit,
): number | undefined {
  if (
    !value.trim()
  ) {
    return undefined
  }

  const numericValue =
    Number(
      value,
    )

  if (
    !Number.isFinite(
      numericValue,
    ) ||
    numericValue <
      0
  ) {
    return undefined
  }

  return Math.round(
    numericValue *
    daysPerTimingUnit(
      unit,
    ),
  )
}


function getHarvestTimingUnit(
  plant:
    PlantStory | undefined,
): PlantHarvestTimingUnit {
  return (
    plant
      ?.harvestTimingInputUnit ??
    'days'
  )
}


/* =======================================
   LEGACY + CURRENT SETUP IDS
======================================= */

function getPlantCurrentGrowingSetupIds(
  plant:
    PlantStory | undefined,
): string[] {
  if (
    !plant
  ) {
    return []
  }

  return uniqueIds([
    ...(
      plant
        .currentGrowingSetupIds ??
      []
    ),
    plant
      .currentGrowingSetupId,
  ])
}


/* =======================================
   QUICK CREATE SETUP
======================================= */

function createMinimalGrowingSetup(
  name: string,
  category:
    GrowingSetupCategory,
  today:
    string,
  structuredValue?:
    string,
): GrowingSetup {
  const baseSetup:
    GrowingSetup = {
      id:
        createGrowingSetupId(
          name,
          category,
        ),

      name:
        name.trim(),

      category,

      isFavourite:
        false,

      isArchived:
        false,

      createdAt:
        today,
    }

  if (
    category ===
      'ground-type' &&
    structuredValue
  ) {
    return {
      ...baseSetup,

      groundType:
        structuredValue as
          GrowingGroundType,
    }
  }

  if (
    category ===
      'growing-system' &&
    structuredValue
  ) {
    return {
      ...baseSetup,

      growingSystemType:
        structuredValue as
          GrowingGroundMethod,
    }
  }

  return baseSetup
}


/* =======================================
   ADD / EDIT PLANT
======================================= */

function PlantingWeather({ startedDate, plantedOutDate, weather, places, placeId, onSaveHistory }: {
  startedDate: string
  plantedOutDate?: string
  weather: AddPlantFormProps['weather']
  places: GrowingPlace[]
  placeId?: string
  onSaveHistory: AddPlantFormProps['onSaveWeatherHistory']
}) {
  const [show, setShow] = useState(false)
  const [plantOutWeather, setPlantOutWeather] = useState(false)
  const [notice, setNotice] = useState<{ date: string; message: string }>()
  const date = (plantOutWeather && plantedOutDate) || startedDate
  const archive = useHistoricalWeather(show ? weather.weatherLocation : undefined, date)
  return <section className="garden-weather-context" aria-label="Weather at planting">
    <label className="garden-weather-option"><input type="checkbox" checked={show}
      onChange={event => setShow(event.target.checked)} /> View weather for a planting date</label>
    {show && <>
      {plantedOutDate && <label>Planting milestone<select value={plantOutWeather ? 'planted' : 'start'}
        onChange={event => setPlantOutWeather(event.target.value === 'planted')}>
        <option value="start">Story start</option><option value="planted">Planted out</option>
      </select></label>}
      <WeatherDateContext date={date} readings={weatherOnDay(weather.weatherReadings ?? [], date, placeId ? [placeId] : [])}
        places={places} historical={archive.days?.[0]} />
      <HistoricalWeatherAction archive={archive} />
      {!!archive.days?.length && <button type="button" className="secondary-button" onClick={() => {
        try {
          const count = onSaveHistory(archive.days ?? [])
          setNotice({ date, message: count ? 'Saved this day to Garden Weather.' : 'This day is already saved.' })
        } catch { setNotice({ date, message: 'This estimate could not be saved.' }) }
      }}>Save this estimate to Garden Weather</button>}
      {notice?.date === date && <p role="status">{notice.message}</p>}
    </>}
  </section>
}

export default function AddPlantForm({
  onAddPlan,
  weather,
  onSaveWeatherHistory,
  GrowingPlaces,
  GrowingSetups,
  PlantStories = [],
  Ingredients,
  Products,
  onAddPlant,
  onAddPlantWithSplit,
  onUpdatePlant,
  plantToEdit,
  variationFrom,
  planToRecord,
  observation,
  onAddGrowingPlace,
  onAddRecipe,

  onUpdateRecipe,
  onDeleteRecipe,
  onAddIngredient,
  onAddProduct,
  onClose,
}: AddPlantFormProps) {
  void Products
  void onAddProduct


  const today =
    new Date()
      .toISOString()
      .slice(
        0,
        10,
      )

  const sourcePlant =
    plantToEdit ??
    variationFrom

  const recordingPlan =
    !plantToEdit &&
    !variationFrom
      ? planToRecord
      : undefined

  const isNewPlantOutFromPlan =
    recordingPlan?.kind ===
      'plant-out' &&
    (
      recordingPlan
        .plantStoryIds ??
      []
    ).length ===
      0

  const isEditing =
    Boolean(
      plantToEdit,
    )

  const isVariation =
    Boolean(
      variationFrom,
    )

  const isRecordingPlan =
    Boolean(
      recordingPlan,
    )


  /* =======================================
     BASIC PLANT INFORMATION
  ======================================= */

  const [
    plantName,
    setPlantName,
  ] =
    useState(
      sourcePlant?.plantName ??
      recordingPlan
        ?.plannedPlant
        ?.plantName ??
      (observation?.observationSubjects?.length === 1 ? observation.observationSubjects[0] : undefined) ??
      '',
    )

  const [
    variety,
    setVariety,
  ] =
    useState(
      sourcePlant?.variety ??
      recordingPlan
        ?.plannedPlant
        ?.variety ??
      '',
    )

  const [
    quantity,
    setQuantity,
  ] =
    useState(
      String(
        sourcePlant?.quantity ??
        recordingPlan
          ?.plannedPlant
          ?.quantity ??
        1,
      ),
    )

  const [
    hasAlreadySeparated,
    setHasAlreadySeparated,
  ] = useState(false)

  const [
    separationDate,
    setSeparationDate,
  ] = useState(today)

  const [
    batchAllocations,
    setBatchAllocations,
  ] = useState<BatchAllocationDraft[]>([])

  const [
    batchSplitError,
    setBatchSplitError,
  ] = useState('')

  function makeBatchAllocation(
    allocationQuantity: number,
    index: number,
  ): BatchAllocationDraft {
    const name =
      variety.trim() ||
      plantName.trim() ||
      'Plant Story'

    return {
      id: crypto.randomUUID(),
      quantity: allocationQuantity,
      outcome: 'plant-story',
      displayName: `${name} ${index + 1}`,
    }
  }

  function beginBatchSeparation() {
    const batchQuantity = Number(quantity)

    setHasAlreadySeparated(true)
    setBatchSplitError('')

    if (
      batchAllocations.length === 0 &&
      Number.isInteger(batchQuantity) &&
      batchQuantity > 1
    ) {
      const firstQuantity = Math.floor(batchQuantity / 2)

      setBatchAllocations([
        makeBatchAllocation(firstQuantity, 0),
        makeBatchAllocation(batchQuantity - firstQuantity, 1),
      ])
    }
  }

  function createOneStoryPerPlant() {
    const batchQuantity = Number(quantity)

    if (
      !Number.isInteger(batchQuantity) ||
      batchQuantity < 2
    ) {
      return
    }

    setBatchAllocations(
      Array.from(
        { length: batchQuantity },
        (_item, index) => makeBatchAllocation(1, index),
      ),
    )
  }

  function updateBatchAllocation(
    id: string,
    update: Partial<BatchAllocationDraft>,
  ) {
    setBatchAllocations(current =>
      current.map(allocation =>
        allocation.id === id
          ? { ...allocation, ...update }
          : allocation,
      ),
    )
  }


  /* =======================================
     BEGINNING
  ======================================= */

  const [
    startMethod,
    setStartMethod,
  ] =
    useState<StartMethod>(
      sourcePlant?.startMethod ??
      (observation ? 'other' : undefined) ??
      (
        isNewPlantOutFromPlan
          ? 'bought-plant'
          : getPlanStartingMethod(
              recordingPlan,
            )
      ),
    )

  const [
    customStartMethodLabel,
    setCustomStartMethodLabel,
  ] =
    useState(
      sourcePlant
        ?.customStartMethodLabel ??
      recordingPlan
        ?.plannedPlant
        ?.customStartMethodLabel ??
      '',
    )

  const [
    seedPotatoEyeCount,
    setSeedPotatoEyeCount,
  ] =
    useState(
      isVariation
        ? ''
        : sourcePlant
            ?.seedPotatoEyeCount !==
          undefined
          ? String(
              sourcePlant
                .seedPotatoEyeCount,
            )
          : '',
    )

  const [
    seedlingFloweringState,
    setSeedlingFloweringState,
  ] =
    useState<
      SeedlingFloweringState |
      ''
    >(
      isVariation
        ? ''
        : sourcePlant
            ?.seedlingFloweringState ??
          '',
    )

  const [
    startedDate,
    setStartedDate,
  ] =
    useState(
      sourcePlant?.plantedDate ??
      recordingPlan?.date ??
      (observation ? '' : today),
    )

  const [
    hasBeenPlantedOut,
    setHasBeenPlantedOut,
  ] =
    useState(
      Boolean(
        sourcePlant
          ?.plantedOutDate ||
        isNewPlantOutFromPlan,
      ),
    )

  const [
    plantedOutDate,
    setPlantedOutDate,
  ] =
    useState(
      sourcePlant
        ?.plantedOutDate ??
      (
        isNewPlantOutFromPlan
          ? recordingPlan?.date ??
            today
          : ''
      ),
    )


  /* =======================================
     ORIGIN
  ======================================= */

  const [
    originType,
    setOriginType,
  ] =
    useState<PlantOriginType>(
      sourcePlant?.originType ??
      'unknown',
    )

  const [
    source,
    setSource,
  ] =
    useState(
      sourcePlant?.source ??
      '',
    )

  const [
    customOriginLabel,
    setCustomOriginLabel,
  ] =
    useState(
      sourcePlant
        ?.customOriginLabel ??
      '',
    )


  /* =======================================
     GROWING PLACE
  ======================================= */

  const [
    isAddGrowingPlaceOpen,
    setIsAddGrowingPlaceOpen,
  ] =
    useState(
      false,
    )

  const [
    currentGrowingPlaceId,
    setCurrentGrowingPlaceId,
  ] =
    useState(
      sourcePlant
        ?.currentGrowingPlaceId ??
      recordingPlan
        ?.growingPlaceIds
        ?.[0] ??
      observation?.relationships?.find(link => link.targetType === 'growing-place')?.targetId ??
      '',
    )

  const [
    isGrowingPlacePickerOpen,
    setIsGrowingPlacePickerOpen,
  ] =
    useState(
      false,
    )


  /* =======================================
     START METHOD PICKER
  ======================================= */

  const [
    isStartMethodPickerOpen,
    setIsStartMethodPickerOpen,
  ] =
    useState(
      false,
    )

  const [
    startingSetupIds,
    setStartingSetupIds,
  ] = useState<string[]>(
    sourcePlant?.startingGrowingSetupIds ?? [],
  )

  const [
    isStartingSetupPickerOpen,
    setIsStartingSetupPickerOpen,
  ] = useState(false)

  const [
    isManagingStartingSetups,
    setIsManagingStartingSetups,
  ] = useState(false)

  const [
    editingStartingSetupId,
    setEditingStartingSetupId,
  ] = useState<string | null>(null)

  const [
    editingStartingSetupName,
    setEditingStartingSetupName,
  ] = useState('')

  function createStartingSetup(name: string): string | undefined {
    const trimmedName = name.trim()
    if (!trimmedName) return undefined

    const existing = GrowingSetups.find(
      setup =>
        setup.category === 'growing-system' &&
        setup.name.trim().toLowerCase() === trimmedName.toLowerCase(),
    )

    const setup = existing ?? createMinimalGrowingSetup(
      trimmedName,
      'growing-system',
      today,
    )

    if (!existing) {
      onAddRecipe(setup)
    }

    return setup.id
  }

  const startingSetupOptions = GrowingSetups
    .filter(setup => {
      if (setup.category !== 'growing-system') return false
      const name = setup.name.trim().toLowerCase()
      return name !== 'growing system adding test' &&
        name !== 'growing stem adding test'
    })
    .map(setup => ({
      value: setup.id,
      label: setup.name,
    }))

  function saveStartingSetupName() {
    const nextName = editingStartingSetupName.trim()
    const setup = GrowingSetups.find(
      item => item.id === editingStartingSetupId,
    )

    if (!setup || !nextName || !onUpdateRecipe) return

    onUpdateRecipe({
      ...setup,
      name: nextName,
      updatedAt: today,
    })
    setEditingStartingSetupId(null)
    setEditingStartingSetupName('')
  }

  function removeStartingSetup(setupId: string) {
    const setup = GrowingSetups.find(item => item.id === setupId)
    if (!setup || !onDeleteRecipe) return

    const confirmed = window.confirm(
      `Remove "${setup.name}" from Starting Setups?\n\nIf it is already used by a garden record, Sprig will protect it instead of deleting its history.`,
    )
    if (!confirmed) return

    const wasDeleted = onDeleteRecipe(setupId)
    if (wasDeleted === false) return

    setStartingSetupIds(current => current.filter(id => id !== setupId))
    if (editingStartingSetupId === setupId) {
      setEditingStartingSetupId(null)
      setEditingStartingSetupName('')
    }
  }


  /* =======================================
     WHAT THIS PLANT GROWS IN
  ======================================= */

  const startingGrowingSetupIds =
    sourcePlant
      ? getPlantCurrentGrowingSetupIds(
          sourcePlant,
        )
      : uniqueIds(
          recordingPlan
            ?.growingSetupIds ??
          [],
        )

  const [
    currentGrowingSetupIds,
    setCurrentGrowingSetupIds,
  ] =
    useState<string[]>(
      startingGrowingSetupIds,
    )

  const [
    openGrowingSetupCategory,
    setOpenGrowingSetupCategory,
  ] =
    useState<
      GrowingSetupCategory |
      null
    >(
      null,
    )

  const [
    quickCreateCategory,
    setQuickCreateCategory,
  ] =
    useState<
      GrowingSetupCategory |
      'ingredient' |
      null
    >(
      null,
    )

  const [
    quickCreateName,
    setQuickCreateName,
  ] =
    useState(
      '',
    )

  const [
    quickCreateStructuredValue,
    setQuickCreateStructuredValue,
  ] =
    useState(
      '',
    )


  /* =======================================
     HARVEST EXPECTATION
  ======================================= */

  const initialTimingUnit:
    PlantHarvestTimingUnit =
    sourcePlant
      ? getHarvestTimingUnit(
          sourcePlant,
        )
      : 'weeks'

  const [
    chosenHarvestTimingUnit,
    setHarvestTimingInputUnit,
  ] =
    useState<
      PlantHarvestTimingUnit | undefined
    >(
      sourcePlant ? initialTimingUnit : undefined,
    )

  /*
   * EXPECTED HARVEST / PRODUCTION MEANING
   *
   * Legacy Plant Stories may not yet have a
   * mode. We leave those undefined while
   * editing until the gardener chooses one.
   *
   * New Plant Stories default to a maturity
   * window. The gardener can switch this to
   * production-start for crops that continue
   * producing after the first harvest.
   */
  const [
    manualHarvestTimingMode,
    setHarvestTimingMode,
  ] =
    useState<
      PlantHarvestTimingMode | undefined
    >(
      sourcePlant
        ?.harvestTimingMode,
    )

  const sourceHarvestDaysMin =
    sourcePlant
      ?.expectedHarvestDaysMin ??
    recordingPlan
      ?.timingAssumption
      ?.daysMin

  const sourceHarvestDaysMax =
    sourcePlant
      ?.expectedHarvestDaysMax ??
    recordingPlan
      ?.timingAssumption
      ?.daysMax

  const [manualHarvestMin, setManualHarvestMin] = useState<{ days?: number; input?: string }>({ days: sourceHarvestDaysMin })
  const [manualHarvestMax, setManualHarvestMax] = useState<{ days?: number; input?: string }>({ days: sourceHarvestDaysMax })

  const [useBuiltInHarvestTiming, setUseBuiltInHarvestTiming] = useState(
    !sourcePlant && sourceHarvestDaysMin === undefined && sourceHarvestDaysMax === undefined,
  )
  const [editedHarvestReference, setEditedHarvestReference] = useState<HarvestEstimateReference>()
  const sownForHarvest = startMethod === 'seed'
  const [seedSowingLocation, setSeedSowingLocation] = useState<PlantStory['seedSowingLocation']>(
    sourcePlant?.seedSowingLocation ?? recordingPlan?.plannedPlant?.seedSowingLocation ?? (recordingPlan?.kind === 'sow' && recordingPlan.notes?.includes('Sow directly at the Growing Place.') ? 'direct' : undefined),
  )
  const recordedPlantOutDate = hasBeenPlantedOut ? plantedOutDate : ''
  const harvestEstimate = getHarvestEstimate(plantName, variety, startMethod, Boolean(recordedPlantOutDate))
  const seedPotatoEstimate = harvestEstimate ? undefined : getHarvestEstimate(plantName, variety, 'seed-potato', false)
  const seedPotatoPreview = seedPotatoEstimate
    ? formatGardenTimingWindow(calculateGardenTimingWindow(startedDate, {
      referenceType: 'planted',
      daysMin: seedPotatoEstimate.daysMin,
      daysMax: seedPotatoEstimate.daysMax,
    }))
    : undefined
  const appliedHarvestEstimate = useBuiltInHarvestTiming ? harvestEstimate : undefined
  const harvestTimingInputUnit = chosenHarvestTimingUnit ?? appliedHarvestEstimate?.unit ?? initialTimingUnit
  const harvestTimingMode = manualHarvestTimingMode ?? appliedHarvestEstimate?.mode ?? 'maturity-window'
  const minimumHarvestDays = appliedHarvestEstimate?.daysMin ?? manualHarvestMin.days
  const maximumHarvestDays = appliedHarvestEstimate?.daysMax ?? manualHarvestMax.days
  const expectedHarvestMin = (!appliedHarvestEstimate ? manualHarvestMin.input : undefined)
    ?? formatHarvestEstimateInput(minimumHarvestDays, harvestTimingInputUnit)
  const expectedHarvestMax = (!appliedHarvestEstimate ? manualHarvestMax.input : undefined)
    ?? formatHarvestEstimateInput(maximumHarvestDays, harvestTimingInputUnit)
  const editedReferenceStillApplies =
    (editedHarvestReference !== 'sown' || sownForHarvest) &&
    (editedHarvestReference !== 'planted-out' || Boolean(recordedPlantOutDate))
  const referenceOverride = appliedHarvestEstimate?.reference
    ?? (editedReferenceStillApplies ? editedHarvestReference : undefined)
  const harvestTimingReference: NonNullable<PlantStory['harvestTimingReference']> = referenceOverride
    ? { sourceType: referenceOverride }
    : sourcePlant?.harvestTimingReference ?? getPlanHarvestTimingReference(recordingPlan)
      ?? { sourceType: sownForHarvest ? 'sown' : 'planted' }
  const harvestReferenceType = harvestTimingReference.sourceType
  const harvestReferenceDate = {
    sown: sownForHarvest ? startedDate : sourcePlant?.sownDate,
    planted: startedDate,
    'planted-out': recordedPlantOutDate,
    'custom-date': harvestTimingReference.customDate,
    'garden-event': undefined,
    purchased: undefined,
  }[harvestReferenceType]
  const harvestWindow = harvestReferenceDate && harvestReferenceType !== 'purchased'
    ? calculateGardenTimingWindow(harvestReferenceDate, {
      referenceType: harvestReferenceType,
      daysMin: minimumHarvestDays,
      daysMax: maximumHarvestDays,
    })
    : undefined
  const harvestPreview = formatGardenTimingWindow(harvestWindow)
  const harvestReadiness = getHarvestReadiness(plantName, variety)
  const displayedMin = formatHarvestEstimateInput(minimumHarvestDays, harvestTimingInputUnit)
  const displayedMax = formatHarvestEstimateInput(maximumHarvestDays, harvestTimingInputUnit)
  const duration = displayedMin && displayedMax && displayedMin !== displayedMax
    ? `${displayedMin}–${displayedMax}`
    : displayedMin || displayedMax
  const durationQualifier = displayedMin && displayedMax ? 'About' : displayedMin ? 'At least' : 'Up to'
  const harvestDurationLabel = `${durationQualifier} ${duration} ${duration === '1' ? harvestTimingInputUnit.slice(0, -1) : harvestTimingInputUnit}`
  const harvestReferenceLabel = {
    sown: 'sowing',
    planted: 'planting',
    'planted-out': 'planting out',
    'custom-date': 'the chosen date',
    'garden-event': 'the garden event',
    purchased: 'purchase',
  }[harvestReferenceType]

  function editHarvestTiming(bound: 'min' | 'max', input: string) {
    if (appliedHarvestEstimate) {
      setEditedHarvestReference(appliedHarvestEstimate.reference)
      setHarvestTimingInputUnit(harvestTimingInputUnit)
    }
    setUseBuiltInHarvestTiming(false)
    const edited = { input, days: convertDisplayValueToDays(input, harvestTimingInputUnit) }
    setManualHarvestMin(bound === 'min' ? edited : { days: minimumHarvestDays, input: expectedHarvestMin })
    setManualHarvestMax(bound === 'max' ? edited : { days: maximumHarvestDays, input: expectedHarvestMax })
    setHarvestTimingMode(harvestTimingMode)
  }

  function refreshHarvestTimingForCropChange(previous: string, next: string) {
    if (sourcePlant || recordingPlan?.timingAssumption || previous.trim().toLowerCase() === next.trim().toLowerCase()) return

    setUseBuiltInHarvestTiming(true)
    setEditedHarvestReference(undefined)
    setManualHarvestMin({})
    setManualHarvestMax({})
    setHarvestTimingMode(undefined)
  }

    const initialProductionTimingUnit:
    PlantHarvestTimingUnit =
    sourcePlant
      ?.productionDurationInputUnit ??
    'weeks'

  const [
    productionDurationInputUnit,
    setProductionDurationInputUnit,
  ] =
    useState<
      PlantHarvestTimingUnit
    >(
      initialProductionTimingUnit,
    )

  const [
    expectedProductionMin,
    setExpectedProductionMin,
  ] =
    useState(
      convertDaysToDisplayValue(
        sourcePlant
          ?.expectedProductionDaysMin,
        initialProductionTimingUnit,
      ),
    )

  const [
    expectedProductionMax,
    setExpectedProductionMax,
  ] =
    useState(
      convertDaysToDisplayValue(
        sourcePlant
          ?.expectedProductionDaysMax,
        initialProductionTimingUnit,
      ),
    )

  /* =======================================
     NOTES
  ======================================= */

  const [
    notes,
    setNotes,
  ] =
    useState(
      isVariation
        ? ''
        : sourcePlant?.notes ??
          recordingPlan?.notes ??
          '',
    )

/* =======================================
   PHOTOGRAPHS
======================================= */

const [
  photoUrls,
  setPhotoUrls,
] =
  useState<string[]>(
    isVariation
      ? []
      : [
          ...(
            sourcePlant
              ?.photoUrls ??
            []
          ),
        ],
  )

const [
  photoDates,
  setPhotoDates,
] =
  useState<
    Array<
      string |
      undefined
    >
  >(
    isVariation
      ? []
      : (
          sourcePlant
            ?.photoUrls ??
          []
        ).map(
          (
            _photoUrl,
            index,
          ) =>
            sourcePlant
              ?.photoDates?.[
                index
              ],
        ),
  )

const [
  photoMetadata,
  setPhotoMetadata,
] =
  useState<
    (
      SprigPhotoMetadata |
      undefined
    )[]
  >(
    isVariation
      ? []
      : (
          sourcePlant
            ?.photoMetadata ??
          sourcePlant
            ?.photoUrls
            ?.map(
              (
                _photoUrl,
                index,
              ) => ({
                photoDate:
                  sourcePlant
                    .photoDates?.[
                      index
                    ],
              }),
            ) ??
          []
        ),
  )


const beganFromSeed =
  startMethod ===
  'seed'


  /* =======================================
     TIMING UNIT CHANGE
  ======================================= */

  function handleTimingUnitChange(
    nextUnit:
      PlantHarvestTimingUnit,
  ) {
    if (
      nextUnit ===
      harvestTimingInputUnit
    ) {
      return
    }

    setManualHarvestMin(previous => ({ days: previous.days }))
    setManualHarvestMax(previous => ({ days: previous.days }))
    setHarvestTimingInputUnit(nextUnit)
  }


  function handleProductionDurationUnitChange(
    nextUnit:
      PlantHarvestTimingUnit,
  ) {
    if (
      nextUnit ===
      productionDurationInputUnit
    ) {
      return
    }

    const minimumDays =
      convertDisplayValueToDays(
        expectedProductionMin,
        productionDurationInputUnit,
      )

    const maximumDays =
      convertDisplayValueToDays(
        expectedProductionMax,
        productionDurationInputUnit,
      )

    setExpectedProductionMin(
      convertDaysToDisplayValue(
        minimumDays,
        nextUnit,
      ),
    )

    setExpectedProductionMax(
      convertDaysToDisplayValue(
        maximumDays,
        nextUnit,
      ),
    )

    setProductionDurationInputUnit(
      nextUnit,
    )
  }


  /* =======================================
     GROWING SETUP TOGGLE
  ======================================= */

  function toggleGrowingSetup(
    setupId:
      string,
  ) {
    setCurrentGrowingSetupIds(
      current =>
        current.includes(
          setupId,
        )
          ? current.filter(
              id =>
                id !==
                setupId,
            )
          : [
              ...current,
              setupId,
            ],
    )
  }


  /* =======================================
     OPEN QUICK CREATE
  ======================================= */

  function openQuickCreate(
    category:
      GrowingSetupCategory |
      'ingredient',
  ) {
    setQuickCreateCategory(
      category,
    )

    setQuickCreateName(
      '',
    )

    setQuickCreateStructuredValue(
      '',
    )
  }


  /* =======================================
     CHOOSE QUICK PRESET
  ======================================= */

  function chooseQuickPreset(
    option:
      QuickPresetOption,
  ) {
    setQuickCreateStructuredValue(
      option.value,
    )

    setQuickCreateName(
      option.label,
    )
  }


  /* =======================================
     QUICK CREATE
  ======================================= */

  function handleQuickCreate(quickChoice?: { category: GrowingSetupCategory; preset: QuickPresetOption }) {
    const trimmedName = (quickChoice?.preset.label ?? quickCreateName).trim()
    const category = quickChoice?.category ?? quickCreateCategory
    const structured = quickChoice?.preset.value ?? quickCreateStructuredValue

    if (
      !trimmedName ||
      !category
    ) {
      return
    }

    if (
      category ===
      'ingredient'
    ) {
      const existingIngredient =
        Ingredients.find(
          ingredient =>
            ingredient.name
              .trim()
              .toLowerCase() ===
            trimmedName
              .toLowerCase(),
        )

      const ingredient =
        existingIngredient ??
        {
          id:
            createIngredientId(
              trimmedName,
            ),

          name:
            trimmedName,

          createdAt:
            today,
        }

      if (
        !existingIngredient
      ) {
        onAddIngredient(
          ingredient,
        )
      }

      setQuickCreateName(
        '',
      )

      setQuickCreateStructuredValue(
        '',
      )

      setQuickCreateCategory(
        null,
      )

      return
    }

    const existingSetup =
      GrowingSetups.find(
        setup =>
          setup.category ===
            category &&
          setup.name
            .trim()
            .toLowerCase() ===
          trimmedName
            .toLowerCase(),
      )

    if (
      existingSetup
    ) {
      setCurrentGrowingSetupIds(
        current =>
          uniqueIds([
            ...current,
            existingSetup.id,
          ]),
      )

      setQuickCreateName(
        '',
      )

      setQuickCreateStructuredValue(
        '',
      )

      setQuickCreateCategory(
        null,
      )

      return
    }

    const newSetup =
      createMinimalGrowingSetup(
        trimmedName,
        category,
        today,
        structured ||
          undefined,
      )

    onAddRecipe(
      newSetup,
    )

    setCurrentGrowingSetupIds(
      current =>
        uniqueIds([
          ...current,
          newSetup.id,
        ]),
    )

    setQuickCreateName(
      '',
    )

    setQuickCreateStructuredValue(
      '',
    )

    setQuickCreateCategory(
      null,
    )
  }


  /* =======================================
     PHOTO CHANGE
  ======================================= */

  function handlePhotoUrlsChange(
    nextPhotoUrls:
      string[],
  ) {
    setPhotoUrls(
      nextPhotoUrls,
    )

    setPhotoDates(
      currentDates =>
        nextPhotoUrls.map(
          (
            _photoUrl,
            index,
          ) =>
            currentDates[
              index
            ],
        ),
    )
  }


  /* =======================================
     SAVE PLANT STORY
  ======================================= */

  function handleSubmit(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    const trimmedPlantName =
      plantName.trim()

    const trimmedVariety =
      variety.trim()

    const trimmedSource =
      source.trim()

    const trimmedCustomOriginLabel =
      customOriginLabel.trim()

    const trimmedCustomStartMethodLabel =
      customStartMethodLabel.trim()

    if (
      !trimmedPlantName
    ) {
      return
    }

    const displayName =
      trimmedVariety ||
      trimmedPlantName

    const hasHarvestTiming =
      minimumHarvestDays !==
        undefined ||
      maximumHarvestDays !==
        undefined
        const minimumProductionDays =
        harvestTimingMode ===
          'production-start'
          ? convertDisplayValueToDays(
              expectedProductionMin,
              productionDurationInputUnit,
            )
          : undefined
  
      const maximumProductionDays =
        harvestTimingMode ===
          'production-start'
          ? convertDisplayValueToDays(
              expectedProductionMax,
              productionDurationInputUnit,
            )
          : undefined
  
      const hasProductionDuration =
        minimumProductionDays !==
          undefined ||
        maximumProductionDays !==
          undefined

    const selectedGrowingPlaceId =
      currentGrowingPlaceId ||
      undefined

    const selectedGrowingSetupIds =
      uniqueIds(
        currentGrowingSetupIds,
      )

    const selectedLegacyGrowingSetupId =
      selectedGrowingSetupIds
        .map(
          id =>
            GrowingSetups.find(
              setup =>
                setup.id ===
                id,
            ),
        )
        .find(
          setup =>
            setup &&
            setup.category !==
              'growing-system',
        )
        ?.id ??
      selectedGrowingSetupIds[0]


    const initialGrowingArrangementDate =
      (
        isNewPlantOutFromPlan ||
        (
          beganFromSeed &&
          hasBeenPlantedOut
        )
      ) &&
      plantedOutDate
        ? plantedOutDate
        : startedDate


    const savedPlantId =
      isEditing &&
      plantToEdit
        ? plantToEdit.id
        : createPlantId(
            displayName,
          )


    let nextPreviousGrowingPlaceIds:
      string[] =
      isEditing &&
      plantToEdit
        ? [
            ...(
              plantToEdit
                .previousGrowingPlaceIds ??
              []
            ),
          ]
        : []

    let nextPreviousGrowingSetupIds:
      string[] =
      isEditing &&
      plantToEdit
        ? [
            ...(
              plantToEdit
                .previousGrowingSetupIds ??
              []
            ),
          ]
        : []

    let nextPreviousGrowingSetupIdsV2:
      string[] =
      isEditing &&
      plantToEdit
        ? [
            ...(
              plantToEdit
                .previousGrowingSetupIdsV2 ??
              []
            ),
          ]
        : []


    let nextGrowingHistory:
      PlantGrowingHistoryEntry[] =
      isEditing &&
      plantToEdit
        ? (
            plantToEdit
              .growingHistory ??
            []
          ).map(
            entry => ({
              ...entry,

              growingSetupIds:
                entry
                  .growingSetupIds
                  ? [
                      ...entry
                        .growingSetupIds,
                    ]
                  : undefined,
            }),
          )
        : []

    if (
      isEditing &&
      plantToEdit
    ) {
      const oldGrowingSetupIds =
        getPlantCurrentGrowingSetupIds(
          plantToEdit,
        )

      const growingPlaceChanged =
        plantToEdit
          .currentGrowingPlaceId !==
        selectedGrowingPlaceId

      const growingSetupChanged =
        !arraysContainSameIds(
          oldGrowingSetupIds,
          selectedGrowingSetupIds,
        )

      const growingArrangementChanged =
        growingPlaceChanged ||
        growingSetupChanged

      if (
        growingPlaceChanged &&
        plantToEdit
          .currentGrowingPlaceId
      ) {
        nextPreviousGrowingPlaceIds =
          uniqueIds([
            ...nextPreviousGrowingPlaceIds,
            plantToEdit
              .currentGrowingPlaceId,
          ])
      }

      if (
        growingSetupChanged
      ) {
        nextPreviousGrowingSetupIdsV2 =
          uniqueIds([
            ...nextPreviousGrowingSetupIdsV2,
            ...oldGrowingSetupIds,
          ])

        if (
          plantToEdit
            .currentGrowingSetupId
        ) {
          nextPreviousGrowingSetupIds =
            uniqueIds([
              ...nextPreviousGrowingSetupIds,
              plantToEdit
                .currentGrowingSetupId,
            ])
        }
      }

      if (
        growingArrangementChanged
      ) {
        if (
          nextGrowingHistory.length ===
            0 &&
          (
            plantToEdit
              .currentGrowingPlaceId ||
            oldGrowingSetupIds.length >
              0
          )
        ) {
          nextGrowingHistory.push({
            id:
              createGrowingHistoryId(
                savedPlantId,
                'carried-forward',
              ),

            startedDate:
              plantToEdit
                .plantedOutDate ??
              plantToEdit
                .plantedDate,

            endedDate:
              today,

            growingPlaceId:
              plantToEdit
                .currentGrowingPlaceId,

            growingSetupId:
              plantToEdit
                .currentGrowingSetupId,

            growingSetupIds:
              oldGrowingSetupIds.length >
                0
                ? oldGrowingSetupIds
                : undefined,

            notes:
              'Earlier growing arrangement carried forward from this existing Plant Story. Its exact starting date was not separately recorded.',
          })
        }
        else {
          let openEntryIndex =
            -1

          for (
            let index =
              nextGrowingHistory.length -
              1;
            index >=
              0;
            index -=
              1
          ) {
            if (
              !nextGrowingHistory[
                index
              ].endedDate
            ) {
              openEntryIndex =
                index

              break
            }
          }

          if (
            openEntryIndex >=
            0
          ) {
            nextGrowingHistory[
              openEntryIndex
            ] = {
              ...nextGrowingHistory[
                openEntryIndex
              ],

              endedDate:
                today,
            }
          }
        }

        if (
          selectedGrowingPlaceId ||
          selectedGrowingSetupIds.length >
            0
        ) {
          nextGrowingHistory.push({
            id:
              createGrowingHistoryId(
                savedPlantId,
                'changed',
              ),

            startedDate:
              today,

            growingPlaceId:
              selectedGrowingPlaceId,

            growingSetupId:
              selectedLegacyGrowingSetupId,

            growingSetupIds:
              selectedGrowingSetupIds.length >
                0
                ? selectedGrowingSetupIds
                : undefined,
          })
        }
      }
    }
    else if (
      selectedGrowingPlaceId ||
      selectedGrowingSetupIds.length >
        0
    ) {
      nextGrowingHistory = [
        {
          id:
            createGrowingHistoryId(
              savedPlantId,
              'initial',
            ),

          startedDate:
            initialGrowingArrangementDate,

          growingPlaceId:
            selectedGrowingPlaceId,

          growingSetupId:
            selectedLegacyGrowingSetupId,

          growingSetupIds:
            selectedGrowingSetupIds.length >
              0
              ? selectedGrowingSetupIds
              : undefined,
        },
      ]
    }


    const numericEyeCount =
      seedPotatoEyeCount.trim()
        ? Number(
            seedPotatoEyeCount,
          )
        : undefined

    const savedSeedPotatoEyeCount =
      startMethod ===
        'seed-potato' &&
      numericEyeCount !==
        undefined &&
      Number.isFinite(
        numericEyeCount,
      ) &&
      numericEyeCount >=
        0
        ? numericEyeCount
        : undefined

    const savedSeedlingFloweringState =
      startMethod ===
        'seedling' &&
      seedlingFloweringState
        ? seedlingFloweringState
        : undefined


    const savedPlant:
      PlantStory = {
        id:
          savedPlantId,

        plantName:
          trimmedPlantName,

        variety:
          trimmedVariety ||
          undefined,

        displayName,

        personality:
          isVariation
            ? 'A story just beginning'
            : sourcePlant
                ?.personality,

        basedOnPlantStoryId:
          isVariation
            ? variationFrom?.id
            : sourcePlant
                ?.basedOnPlantStoryId,

        isFavourite:
          isVariation
            ? false
            : sourcePlant
                ?.isFavourite ??
              false,

        isArchived:
          isVariation
            ? false
            : sourcePlant
                ?.isArchived ??
              false,

        archivedAt:
          isVariation
            ? undefined
            : sourcePlant
                ?.archivedAt,

        completedAt:
          isVariation
            ? undefined
            : sourcePlant
                ?.completedAt,

        updatedAt:
          isEditing
            ? new Date()
                .toISOString()
            : undefined,

        quantity:
          quantity.trim()
            ? Number(
                quantity,
              )
            : undefined,

        currentQuantity:
          isVariation
            ? (
                quantity.trim()
                  ? Number(quantity)
                  : undefined
              )
            : sourcePlant
                ?.currentQuantity ??
              (
                quantity.trim()
                  ? Number(quantity)
                  : undefined
              ),

        parentPlantStoryId:
          isVariation
            ? undefined
            : sourcePlant
                ?.parentPlantStoryId,

        createdByLineageEventId:
          isVariation
            ? undefined
            : sourcePlant
                ?.createdByLineageEventId,

        startMethod,

        seedSowingLocation: beganFromSeed ? seedSowingLocation : undefined,

        customStartMethodLabel:
          startMethod ===
            'other'
            ? (
                trimmedCustomStartMethodLabel ||
                undefined
              )
            : undefined,

        startingGrowingSetupIds:
          startingSetupIds.length > 0
            ? startingSetupIds
            : undefined,

        seedPotatoEyeCount:
          savedSeedPotatoEyeCount,

        seedlingFloweringState:
          savedSeedlingFloweringState,

        sownDate:
          beganFromSeed
            ? startedDate
            : sourcePlant
                ?.sownDate,

        plantedDate:
          startedDate,

        plantedOutDate:
          hasBeenPlantedOut &&
          plantedOutDate
            ? plantedOutDate
            : undefined,

        enteredDate:
          isEditing &&
          plantToEdit
            ? plantToEdit
                .enteredDate
            : today,

        originType,

        source:
          trimmedSource ||
          undefined,

        originPurchaseId:
          sourcePlant
            ?.originPurchaseId,

        originPlantStoryId:
          sourcePlant
            ?.originPlantStoryId,

        customOriginLabel:
          originType ===
            'other'
            ? (
                trimmedCustomOriginLabel ||
                undefined
              )
            : undefined,

        status:
          isVariation
            ? 'growing'
            : sourcePlant
                ?.status ??
              'growing',

        currentGrowingSpaceId:
          sourcePlant
            ?.currentGrowingSpaceId,

        previousGrowingSpaceIds:
          isEditing
            ? sourcePlant
                ?.previousGrowingSpaceIds
            : undefined,

        currentGrowingSetupId:
          selectedLegacyGrowingSetupId,

        previousGrowingSetupIds:
          nextPreviousGrowingSetupIds,

        currentGrowingSetupIds:
          selectedGrowingSetupIds.length >
            0
            ? selectedGrowingSetupIds
            : undefined,

        previousGrowingSetupIdsV2:
          nextPreviousGrowingSetupIdsV2,

        currentGrowingPlaceId:
          selectedGrowingPlaceId,

        previousGrowingPlaceIds:
          nextPreviousGrowingPlaceIds,

        growingHistory:
          nextGrowingHistory,

        notes:
          notes.trim() ||
          undefined,

          photoUrls,
          photoDates,
          photoMetadata,

        expectedHarvestDaysMin:
          minimumHarvestDays,

        expectedHarvestDaysMax:
          maximumHarvestDays,

          harvestTimingInputUnit:
          hasHarvestTiming
            ? harvestTimingInputUnit
            : undefined,

        harvestTimingMode:
          hasHarvestTiming
            ? harvestTimingMode
            : undefined,

        expectedProductionDaysMin:
          hasProductionDuration
            ? minimumProductionDays
            : undefined,

        expectedProductionDaysMax:
          hasProductionDuration
            ? maximumProductionDays
            : undefined,

        productionDurationInputUnit:
          hasProductionDuration
            ? productionDurationInputUnit
            : undefined,

        harvestTimingReference:
          hasHarvestTiming
            ? harvestTimingReference
            : undefined,

        tags:
          isVariation
            ? [
                ...(
                  variationFrom
                    ?.tags ??
                  []
                ),
              ]
            : sourcePlant
                ?.tags,
      }


    if (
      isEditing &&
      onUpdatePlant
    ) {
      onUpdatePlant(
        savedPlant,
      )

      onClose()

      return
    }

    if (
      hasAlreadySeparated &&
      onAddPlantWithSplit
    ) {
      setBatchSplitError('')

      const splitError = onAddPlantWithSplit(
        savedPlant,
        {
          sourcePlantStoryId: savedPlant.id,
          date: separationDate,
          allocations: batchAllocations.map(allocation => ({
            quantity: allocation.quantity,
            outcome: allocation.outcome,
            displayName: allocation.displayName,
            growingPlaceId: allocation.growingPlaceId,
            growingSetupIds: allocation.growingSetupIds,
            notes: allocation.notes,
          })),
        },
      )

      if (splitError) {
        setBatchSplitError(splitError)
      }

      return
    }

    onAddPlant(
      savedPlant,
    )
  }


  /* =======================================
     OPTIONS
  ======================================= */

  const startMethodOptions = [
    {
      value:
        'seed',
      label:
        'Seed',
    },
    {
      value:
        'seedling',
      label:
        'Seedling',
    },
    {
      value:
        'cutting',
      label:
        'Cutting',
    },
    {
      value:
        'sucker',
      label:
        'Sucker',
    },
    {
      value:
        'seed-potato',
      label:
        'Seed potato',
    },
    {
      value:
        'tuber',
      label:
        'Tuber',
    },
    {
      value:
        'bulb',
      label:
        'Bulb',
    },
    {
      value:
        'rhizome',
      label:
        'Rhizome',
    },
    {
      value:
        'division',
      label:
        'Division',
    },
    {
      value:
        'bought-plant',
      label:
        'Bought plant',
    },
    { value: 'spores', label: 'Spores' },
    { value: 'mushroom-spawn', label: 'Mushroom spawn' },
    { value: 'mushroom-kit', label: 'Mushroom kit' },
    ...Array.from(new Map(PlantStories.filter(story => story.startMethod === 'other' && story.customStartMethodLabel?.trim())
      .map(story => {
        const label = story.customStartMethodLabel!.trim()
        return [label.toLowerCase(), label] as const
      })).values()).sort((a, b) => a.localeCompare(b, 'en-AU'))
      .map(label => ({ value: 'custom:' + label, label })),
    { value: 'other', label: 'Add your own starting method' },
  ]


  const originOptions = (
    [
      'bought',
      'saved-from-garden',
      'propagated-from-plant',
      'gifted',
      'swapped',
      'found-or-existing',
      'unknown',
      'other',
    ] as PlantOriginType[]
  ).map(
    value => ({
      value,

      label:
        getPlantOriginLabel(
          value,
        ),
    }),
  )


  const growingPlaceOptions =
    GrowingPlaces
      .filter(
        place =>
          Boolean(
            place.id,
          ),
      )
      .map(
        place => ({
          value:
            place.id,

          label:
            place.name,

          subtitle:
            place.kind
              .replaceAll(
                '-',
                ' ',
              ),
        }),
      )


  const activeGrowingSetups =
    GrowingSetups.filter(
      setup =>
        !setup.isArchived,
    )


  function getGrowingSetupOptions(
    category:
      GrowingSetupCategory,
  ) {
    return activeGrowingSetups
      .filter(
        setup =>
          setup.category ===
          category,
      )
      .sort(
        (
          first,
          second,
        ) =>
          first.name.localeCompare(
            second.name,
          ),
      )
      .map(
        setup => ({
          value:
            setup.id,

          label:
            setup.name,

          subtitle:
            getGrowingSetupCategoryLabel(
              setup,
            ),
        }),
      )
  }


  const selectedGrowingSetups =
    currentGrowingSetupIds
      .map(
        id =>
          GrowingSetups.find(
            setup =>
              setup.id ===
              id,
          ),
      )
      .filter(
        (
          setup,
        ): setup is GrowingSetup =>
          Boolean(
            setup,
          ),
      )


  const timingUnitOptions:
    Array<{
      value:
        PlantHarvestTimingUnit
      label:
        string
    }> = [
      {
        value:
          'days',
        label:
          'Days',
      },
      {
        value:
          'weeks',
        label:
          'Weeks',
      },
      {
        value:
          'months',
        label:
          'Months',
      },
    ]


  const seedlingFloweringOptions:
    Array<{
      value:
        SeedlingFloweringState
      label:
        string
      subtitle:
        string
    }> = [
      {
        value:
          'yes',
        label:
          'Yes',
        subtitle:
          'It already had flowers when this Plant Story began',
      },
      {
        value:
          'no',
        label:
          'No',
        subtitle:
          'It was not flowering yet',
      },
      {
        value:
          'not-sure',
        label:
          'Not sure',
        subtitle:
          'Leave the starting condition uncertain',
      },
    ]


  const growingSetupCategories:
    GrowingSetupCategory[] = [
      'own-mix',
      'bought-mix',
      'growing-system',
      'ground-type',
    ]


  const heading =
    isEditing
      ? 'Edit Plant Story'
      : isVariation
        ? 'Begin a Variation'
        : isRecordingPlan
          ? 'Record this Plant'
          : 'Add a Plant Story'

  const saveLabel =
    isEditing
      ? 'Save Plant Story'
      : isVariation
        ? 'Begin this variation'
        : isRecordingPlan
          ? 'Record this Plant Story'
          : 'Add this Plant Story'


  return (
    <div className="form-backdrop">
      <FormTemplate ariaLabelledBy="add-plant-title" onClose={onClose}>
          <h2
            id="add-plant-title"
            className="notebook-page-title"
          >
            {heading}
          </h2>


          <button
            type="button"
            className="close-button"
            onClick={
              onClose
            }
            aria-label="Close Plant Story form"
          >
            ×
          </button>


          <form
            className="add-plant-form"
            onSubmit={
              handleSubmit
            }
          >
            {isVariation && (
              <section className="sprig-form-section growing-setup-details">
                <p className="section-label">
                  New Plant Story
                </p>

                <h3>
                  Based on{' '}
                  {variationFrom
                    ?.displayName ??
                    'another Plant Story'}
                </h3>

                <p className="form-whisper">
                  Sprig has carried across useful
                  planting details as a starting
                  point. This is still a brand-new
                  Plant Story.
                </p>

                <p className="form-whisper">
                  Photographs, Journal history,
                  harvest history and personal
                  notes stay with the original
                  plant.
                </p>
              </section>
            )}


            {isRecordingPlan &&
              recordingPlan && (
                <section className="sprig-form-section growing-setup-details">
                  <p className="section-label">
                    From Garden Plan
                  </p>

                  <h3>
                    {recordingPlan.title}
                  </h3>

                  <p className="form-whisper">
                    The Plan remains the record
                    of what you intended. This
                    Plant Story records what
                    actually entered the garden.
                  </p>
                </section>
              )}


            <section className="sprig-form-section growing-setup-details">
              <p className="section-label">
                Plant
              </p>

              <label>
                What are you growing?

                <input
                  type="text"
                  value={
                    plantName
                  }
                  onChange={(
                    event,
                    ) => {
                    refreshHarvestTimingForCropChange(plantName, event.target.value)
                    setPlantName(
                      event.target.value,
                    )
                    }
                  }
                  placeholder="Potato, tomato, broccoli..."
                  required
                />
              </label>


              <label>
                Variety

                <input
                  type="text"
                  value={
                    variety
                  }
                  onChange={(
                    event,
                    ) => {
                    refreshHarvestTimingForCropChange(variety, event.target.value)
                    setVariety(
                      event.target.value,
                    )
                    }
                  }
                  placeholder="Royal Blue, Black Russian..."
                />
              </label>


              <label>
                How many?

                <input
                  type="number"
                  min="1"
                  step="1"
                  value={
                    quantity
                  }
                  onChange={(
                    event,
                  ) =>
                    setQuantity(
                      event.target.value,
                    )
                  }
                />
              </label>

              {!isEditing &&
              !isVariation &&
              Number(quantity) > 1 &&
              onAddPlantWithSplit && (
                <label className="plant-out-toggle batch-separated-toggle">
                  <input
                    type="checkbox"
                    checked={hasAlreadySeparated}
                    onChange={event => {
                      if (event.target.checked) {
                        beginBatchSeparation()
                      }
                      else {
                        setHasAlreadySeparated(false)
                        setBatchSplitError('')
                      }
                    }}
                  />

                  <span>
                    <strong>
                      This batch has already separated.
                    </strong>
                    <small>
                      Record the shared beginning and all of its current Plant Stories in this form.
                    </small>
                  </span>
                </label>
              )}
            </section>

            {hasAlreadySeparated && (
              <section className="sprig-form-section growing-setup-details batch-allocation-section">
                <p className="section-label">
                  Current Plant Stories
                </p>

                <h3>How did the shared batch separate?</h3>

                <p className="form-whisper">
                  The beginning recorded below belongs to the whole batch. These allocations record where each quantity is now. They can be seedlings, seeds, plants, cuttings, tubers or any other group that began together.
                </p>

                <label>
                  When did they separate?
                  <input
                    type="date"
                    value={separationDate}
                    onChange={event => setSeparationDate(event.target.value)}
                    required
                  />
                </label>

                <button
                  type="button"
                  className="secondary-button"
                  onClick={createOneStoryPerPlant}
                >
                  Create one Plant Story for each
                </button>

                <div className="batch-allocation-list">
                  {batchAllocations.map((allocation, index) => (
                    <article className="batch-allocation-card" key={allocation.id}>
                      <div className="section-heading">
                        <h4>Allocation {index + 1}</h4>
                        {batchAllocations.length > 2 && (
                          <button
                            type="button"
                            className="text-button"
                            onClick={() => setBatchAllocations(current =>
                              current.filter(item => item.id !== allocation.id),
                            )}
                          >
                            Remove
                          </button>
                        )}
                      </div>

                      <label>
                        What happened?
                        <select
                          value={allocation.outcome}
                          onChange={event => updateBatchAllocation(
                            allocation.id,
                            {
                              outcome: event.target.value as 'plant-story' | 'failed',
                            },
                          )}
                        >
                          <option value="plant-story">Still growing — create a Plant Story</option>
                          <option value="failed">Did not survive — record the quantity only</option>
                        </select>
                      </label>

                      <label>
                        Quantity
                        <input
                          type="number"
                          min="1"
                          step="1"
                          value={allocation.quantity}
                          onChange={event => updateBatchAllocation(
                            allocation.id,
                            { quantity: Number(event.target.value) },
                          )}
                          required
                        />
                      </label>

                      {allocation.outcome === 'plant-story' && (
                        <>
                          <label>
                            Plant Story name
                            <input
                              type="text"
                              value={allocation.displayName ?? ''}
                              onChange={event => updateBatchAllocation(
                                allocation.id,
                                { displayName: event.target.value },
                              )}
                              required
                            />
                          </label>

                          <label>
                            Growing Place now
                            <select
                              value={allocation.growingPlaceId ?? ''}
                              onChange={event => updateBatchAllocation(
                                allocation.id,
                                { growingPlaceId: event.target.value || undefined },
                              )}
                            >
                              <option value="">Keep the shared place / not recorded</option>
                              {GrowingPlaces.map(place => (
                                <option value={place.id} key={place.id}>
                                  {place.name}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label>
                            Growing Recipe or setup now
                            <select
                              value={allocation.growingSetupIds?.[0] ?? ''}
                              onChange={event => updateBatchAllocation(
                                allocation.id,
                                {
                                  growingSetupIds: event.target.value
                                    ? [event.target.value]
                                    : undefined,
                                },
                              )}
                            >
                              <option value="">Keep the shared setup / not recorded</option>
                              {GrowingSetups.map(setup => (
                                <option value={setup.id} key={setup.id}>
                                  {setup.name}
                                </option>
                              ))}
                            </select>
                          </label>
                        </>
                      )}

                      <label>
                        Notes — optional
                        <input
                          type="text"
                          value={allocation.notes ?? ''}
                          onChange={event => updateBatchAllocation(
                            allocation.id,
                            { notes: event.target.value },
                          )}
                          placeholder="Anything specific about this allocation"
                        />
                      </label>
                    </article>
                  ))}
                </div>

                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setBatchAllocations(current => [
                    ...current,
                    makeBatchAllocation(1, current.length),
                  ])}
                >
                  + Add another allocation
                </button>

                <p className="form-whisper">
                  Allocated {batchAllocations.reduce(
                    (total, allocation) => total + (Number(allocation.quantity) || 0),
                    0,
                  )} of {Number(quantity) || 0}
                </p>

                {batchSplitError && (
                  <p className="form-error" role="alert">
                    {batchSplitError}
                  </p>
                )}
              </section>
            )}


            <section className="sprig-form-section">
              <SprigPicker
                title="How did this story begin?"
                emptySummary="Choose how this plant began"
                options={
                  startMethodOptions
                }
                selectedValues={[
                  startMethod === 'other' && startMethodOptions.some(option => option.value === 'custom:' + customStartMethodLabel.trim())
                    ? 'custom:' + customStartMethodLabel.trim() : startMethod,
                ]}
                isOpen={
                  isStartMethodPickerOpen
                }
                onToggleOpen={() =>
                  setIsStartMethodPickerOpen(
                    current =>
                      !current,
                  )
                }
                onToggleValue={(
                  value,
                ) => {
                  if (value.startsWith('custom:')) {
                    setStartMethod('other')
                    setCustomStartMethodLabel(value.slice(7))
                  } else {
                    setStartMethod(value as StartMethod)
                    if (value === 'other') setCustomStartMethodLabel('')
                  }
                  setIsStartMethodPickerOpen(
                    false,
                  )
                }}
              />

              <div className="starting-setup-choice">
                <SprigPicker
                  title={getStartingSetupQuestion(
                    startMethod,
                    quantity,
                  )}
                  emptySummary="Choose a starting setup"
                  options={startingSetupOptions}
                  selectedValues={startingSetupIds}
                  isOpen={isStartingSetupPickerOpen}
                  onToggleOpen={() => setIsStartingSetupPickerOpen(
                    current => !current,
                  )}
                  onToggleValue={setupId => setStartingSetupIds(current =>
                    current.includes(setupId)
                      ? current.filter(id => id !== setupId)
                      : uniqueIds([...current, setupId]),
                  )}
                  allowCustomOption
                  customOptionLabel="Add a starting setup"
                  customInputLabel="What would you like to call this setup?"
                  customInputPlaceholder="Snaplock bag, seed snail, small pot..."
                  onCreateCustomOption={createStartingSetup}
                />

                {isStartingSetupPickerOpen && (
                  <div className="starting-setup-help">
                    <p className="form-whisper">
                      Record how you started the plant, independently of where it will grow. A snaplock bag or seed tray does not need a mapped place.
                    </p>
                    {startMethod === 'seed' && <button type="button" className="sprig-picker-custom-trigger" onClick={() => {
                      const id = createStartingSetup('Snaplock Bag')
                      if (id) {
                        setSeedSowingLocation('elsewhere')
                        setStartingSetupIds(current => uniqueIds([...current, id]))
                      }
                    }}>Use a snaplock bag</button>}

                    {(onUpdateRecipe || onDeleteRecipe) && (
                      <button
                        type="button"
                        className="sprig-picker-custom-trigger"
                        aria-expanded={isManagingStartingSetups}
                        onClick={() => setIsManagingStartingSetups(
                          current => !current,
                        )}
                      >
                        {isManagingStartingSetups
                          ? 'Done managing starting setups'
                          : 'Manage starting setups'}
                      </button>
                    )}

                    {isManagingStartingSetups && (
                      <div className="starting-setup-manager">
                        {startingSetupOptions.map(option => (
                          <div
                            className="starting-setup-manager-row"
                            key={option.value}
                          >
                            {editingStartingSetupId === option.value ? (
                              <>
                                <label>
                                  Starting setup name
                                  <input
                                    type="text"
                                    value={editingStartingSetupName}
                                    onChange={event => setEditingStartingSetupName(
                                      event.target.value,
                                    )}
                                    autoFocus
                                  />
                                </label>

                                <div className="starting-setup-manager-actions">
                                  <button
                                    type="button"
                                    className="sprig-picker-custom-cancel"
                                    onClick={() => {
                                      setEditingStartingSetupId(null)
                                      setEditingStartingSetupName('')
                                    }}
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    className="sprig-picker-custom-save"
                                    disabled={!editingStartingSetupName.trim()}
                                    onClick={saveStartingSetupName}
                                  >
                                    Save name
                                  </button>
                                </div>
                              </>
                            ) : (
                              <>
                                <strong>{option.label}</strong>
                                <div className="starting-setup-manager-actions">
                                  {onUpdateRecipe && (
                                    <button
                                      type="button"
                                      className="sprig-picker-custom-cancel"
                                      onClick={() => {
                                        setEditingStartingSetupId(option.value)
                                        setEditingStartingSetupName(option.label)
                                      }}
                                    >
                                      Rename
                                    </button>
                                  )}
                                  {onDeleteRecipe && (
                                    <button
                                      type="button"
                                      className="sprig-picker-custom-remove"
                                      onClick={() => removeStartingSetup(option.value)}
                                    >
                                      Remove
                                    </button>
                                  )}
                                </div>
                              </>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>


              {startMethod ===
                'other' && (
                <label>
                  Name your starting method

                  <input
                    type="text"
                    value={
                      customStartMethodLabel
                    }
                    onChange={(
                      event,
                    ) =>
                      setCustomStartMethodLabel(
                        event.target.value,
                      )
                    }
                    placeholder="Describe the starting material"
                  />
                </label>
              )}


              {startMethod ===
                'seed-potato' && (
                <label>
                  How many eyes did the seed potato have?

                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={
                      seedPotatoEyeCount
                    }
                    onChange={(
                      event,
                    ) =>
                      setSeedPotatoEyeCount(
                        event.target.value,
                      )
                    }
                    placeholder="Optional"
                  />

                  <span className="form-whisper">
                    Leave this blank if you
                    did not count them.
                  </span>
                </label>
              )}


              {startMethod ===
                'seedling' && (
                <div className="plant-beginning-choice">
                  <p className="section-label">
                    Was the seedling already flowering?
                  </p>

                  <div className="selection-card-grid">
                    {seedlingFloweringOptions.map(
                      option => {
                        const isSelected =
                          seedlingFloweringState ===
                          option.value

                        return (
                          <button
                            key={
                              option.value
                            }
                            type="button"
                            className={
                              isSelected
                                ? 'selection-card selected'
                                : 'selection-card'
                            }
                            aria-pressed={
                              isSelected
                            }
                            onClick={() =>
                              setSeedlingFloweringState(
                                current =>
                                  current ===
                                    option.value
                                    ? ''
                                    : option.value,
                              )
                            }
                          >
                            <strong>
                              {isSelected
                                ? '✓ '
                                : ''}
                              {option.label}
                            </strong>

                            <span>
                              {option.subtitle}
                            </span>
                          </button>
                        )
                      },
                    )}
                  </div>

                  <p className="form-whisper">
                    Optional. This records the
                    condition of this particular
                    seedling when its story began.
                  </p>
                </div>
              )}


              <label>
                When did this story begin?

                <input
                  type="date"
                  value={
                    startedDate
                  }
                  onChange={(
                    event,
                  ) =>
                    setStartedDate(
                      event.target.value,
                    )
                  }
                  required={!observation && plantToEdit?.plantedDate !== ''}
                />
              </label>


              {beganFromSeed && (
                <label>
                  Where were the seeds sown?
                  <select value={seedSowingLocation ?? 'unknown'} onChange={event => {
                    const location = event.target.value as NonNullable<PlantStory['seedSowingLocation']>
                    setSeedSowingLocation(location)
                    if (location === 'direct') setHasBeenPlantedOut(false)
                  }}>
                    <option value="direct">Directly where they will grow</option>
                    <option value="elsewhere">Started elsewhere for planting out later</option>
                    <option value="unknown">Not sure / not recorded</option>
                  </select>
                </label>
              )}

              {beganFromSeed && seedSowingLocation !== 'direct' && (
                <button
                  type="button"
                  className={
                    hasBeenPlantedOut
                      ? 'plant-out-toggle selected'
                      : 'plant-out-toggle'
                  }
                  aria-pressed={
                    hasBeenPlantedOut
                  }
                  onClick={() =>
                    setHasBeenPlantedOut(
                      current =>
                        !current,
                    )
                  }
                >
                  <span className="plant-out-toggle-mark">
                    {hasBeenPlantedOut
                      ? '✓'
                      : ''}
                  </span>

                  <span className="plant-out-toggle-copy">
                    <strong>
                      This plant has also been planted out
                    </strong>

                    <small>
                      Turn this on when the seed-starting
                      stage has already moved into its
                      growing place.
                    </small>
                  </span>
                </button>
              )}


              {(
                beganFromSeed &&
                hasBeenPlantedOut
              ) && (
                <label>
                  Planted out

                  <input
                    type="date"
                    value={
                      plantedOutDate
                    }
                    onChange={(
                      event,
                    ) =>
                      setPlantedOutDate(
                        event.target.value,
                      )
                    }
                  />
                </label>
              )}
            </section>


            <PlantingWeather startedDate={startedDate} plantedOutDate={beganFromSeed && hasBeenPlantedOut ? plantedOutDate : undefined}
              weather={weather} places={GrowingPlaces} placeId={currentGrowingPlaceId} onSaveHistory={onSaveWeatherHistory} />

            <section className="sprig-form-section growing-setup-details">
              <p className="section-label">
                Where did it come from?
              </p>

              <select
                value={
                  originType
                }
                onChange={(
                  event,
                ) =>
                  setOriginType(
                    event.target
                      .value as PlantOriginType,
                  )
                }
              >
                {originOptions.map(
                  option => (
                    <option
                      key={
                        option.value
                      }
                      value={
                        option.value
                      }
                    >
                      {option.label}
                    </option>
                  ),
                )}
              </select>


              <label>
                Source

                <input
                  type="text"
                  value={
                    source
                  }
                  onChange={(
                    event,
                  ) =>
                    setSource(
                      event.target.value,
                    )
                  }
                  placeholder="Nursery, seed packet, friend, my garden..."
                />
              </label>


              {originType ===
                'other' && (
                <label>
                  Describe its origin

                  <input
                    type="text"
                    value={
                      customOriginLabel
                    }
                    onChange={(
                      event,
                    ) =>
                      setCustomOriginLabel(
                        event.target.value,
                      )
                    }
                  />
                </label>
              )}
            </section>


            <section className="sprig-form-section">
              <p className="section-label">
                Where is it growing?
              </p>

              <p className="form-whisper">
                This is the physical place in
                your garden. What the plant is
                growing in is recorded separately
                below.
              </p>

              <SprigPicker
                title="Growing Place"
                emptySummary="No Growing Place chosen"
                options={
                  growingPlaceOptions
                }
                selectedValues={
                  currentGrowingPlaceId
                    ? [
                        currentGrowingPlaceId,
                      ]
                    : []
                }
                isOpen={
                  isGrowingPlacePickerOpen
                }
                onToggleOpen={() =>
                  setIsGrowingPlacePickerOpen(
                    current =>
                      !current,
                  )
                }
                onToggleValue={(
                  value,
                ) => {
                  setCurrentGrowingPlaceId(
                    current =>
                      current ===
                        value
                        ? ''
                        : value,
                  )

                  setIsGrowingPlacePickerOpen(
                    false,
                  )
                }}
              />


              <button
                type="button"
                className="secondary-button"
                onClick={() =>
                  setIsAddGrowingPlaceOpen(
                    true,
                  )
                }
              >
                + Add a Growing Place
              </button>
            </section>


            <section className="sprig-form-section plant-growing-in-section">
              <div className="plant-growing-in-heading">
                <p className="section-label">
                  Growing
                </p>

                <h3>
                  What is it growing in?
                </h3>

                <p className="form-whisper">
                  Choose everything that genuinely
                  describes this planting. A plant
                  can use more than one Growing
                  record, such as a fabric grow bag
                  and your own potato mix.
                </p>
              </div>


              {selectedGrowingSetups.length >
                0 && (
                <div className="plant-growing-selected">
                  <p className="section-label">
                    Selected for this Plant Story
                  </p>

                  <div className="plant-growing-selected-list">
                    {selectedGrowingSetups.map(
                      setup => (
                        <div
                          key={
                            setup.id
                          }
                          className="selected-item-row plant-growing-selected-row"
                        >
                          <div>
                            <strong>
                              {setup.name}
                            </strong>

                            <p className="form-whisper">
                              {getGrowingSetupCategoryLabel(
                                setup,
                              )}
                            </p>
                          </div>

                          <button
                            type="button"
                            className="plant-growing-remove"
                            onClick={() =>
                              toggleGrowingSetup(
                                setup.id,
                              )
                            }
                          >
                            Remove
                          </button>
                        </div>
                      ),
                    )}
                  </div>
                </div>
              )}


              <div className="plant-growing-category-list">
                {growingSetupCategories.map(
                  category => {
                    const options =
                      getGrowingSetupOptions(
                        category,
                      )

                    const presets = (category === 'growing-system' ? growingSystemPresets :
                      category === 'ground-type' ? groundTypePresets : []).filter(preset =>
                      !options.some(option => option.label.trim().toLowerCase() === preset.label.toLowerCase()))
                    const isOpen =
                      openGrowingSetupCategory ===
                      category

                    const selectedCount =
                      selectedGrowingSetups.filter(
                        setup =>
                          setup.category ===
                          category,
                      ).length

                    return (
                      <div
                        key={
                          category
                        }
                        className={
                          isOpen
                            ? 'plant-growing-category open'
                            : 'plant-growing-category'
                        }
                      >
                        <button
                          type="button"
                          className="plant-growing-category-button"
                          aria-expanded={
                            isOpen
                          }
                          onClick={() =>
                            setOpenGrowingSetupCategory(
                              current =>
                                current ===
                                  category
                                  ? null
                                  : category,
                            )
                          }
                        >
                          <span>
                            <strong>
                              {getGrowingSetupCategoryHeading(
                                category,
                              )}
                            </strong>

                            <small>
                              {getGrowingSetupCategoryHelper(
                                category,
                              )}
                            </small>
                          </span>

                          <span className="plant-growing-category-meta">
                            {selectedCount >
                              0 && (
                              <span className="plant-growing-count">
                                {selectedCount}
                              </span>
                            )}

                            <span aria-hidden="true">
                              {isOpen
                                ? '−'
                                : '+'}
                            </span>
                          </span>
                        </button>


                        {isOpen && (
                          <div className="plant-growing-category-content">
                            {options.length >
                            0 ? (
                              <SprigPicker
                                title={
                                  getGrowingSetupCategoryHeading(
                                    category,
                                  )
                                }
                                emptySummary="Choose any that apply"
                                options={
                                  options
                                }
                                selectedValues={
                                  currentGrowingSetupIds
                                }
                                isOpen={
                                  true
                                }
                                onToggleOpen={() => {
                                  /*
                                   * The category row owns
                                   * this open state.
                                   */
                                }}
                                onToggleValue={
                                  toggleGrowingSetup
                                }
                              />
                            ) : (
                              <p className="form-whisper">
                                Nothing has been saved
                                here yet. You can make a
                                quick record without
                                leaving this Plant Story.
                              </p>
                            )}


                            {presets.length > 0 && <details className="plant-growing-presets" open>
                              <summary>{category === 'growing-system' ? 'Common growing systems' : 'Common ground types'}</summary>
                              <p className="form-whisper">Choose a preset to save it for future use and add it to this story.</p>
                              <div className="plant-growing-preset-grid">
                                {presets.map(preset => <button key={preset.value} type="button" className="plant-growing-preset"
                                  onClick={() => handleQuickCreate({ category, preset })}>{preset.label}</button>)}
                              </div>
                            </details>}
                            <button
                              type="button"
                              className="plant-growing-add-link"
                              onClick={() =>
                                openQuickCreate(
                                  category,
                                )
                              }
                            >
                              + Add your own{' '}
                              {category ===
                                'own-mix'
                                ? 'recipe'
                                : category ===
                                    'bought-mix'
                                  ? 'bought mix'
                                  : category ===
                                      'growing-system'
                                    ? 'growing system'
                                    : 'ground type'}
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  },
                )}
              </div>


              <div className="plant-growing-ingredient-note">
                <div>
                  <strong>
                    Need an Ingredient first?
                  </strong>

                  <p className="form-whisper">
                    Ingredients are reusable
                    building blocks for Recipes,
                    such as compost, manure, coir
                    or guinea pig bedding. They do
                    not attach directly to the
                    Plant Story.
                  </p>
                </div>

                <button
                  type="button"
                  className="plant-growing-add-link"
                  onClick={() =>
                    openQuickCreate(
                      'ingredient',
                    )
                  }
                >
                  + Add Ingredient
                </button>
              </div>


              {quickCreateCategory && (
                <div className="plant-growing-quick-create">
                  <p className="section-label">
                    {quickCreateCategory ===
                    'ingredient'
                      ? 'Add Ingredient'
                      : quickCreateCategory ===
                          'own-mix'
                        ? 'Add Recipe'
                        : quickCreateCategory ===
                            'bought-mix'
                          ? 'Add Bought Mix'
                          : quickCreateCategory ===
                              'growing-system'
                            ? 'Add Growing System'
                            : 'Add Ground Type'}
                  </p>


                  {quickCreateCategory ===
                    'ground-type' && (
                    <div className="plant-growing-presets">
                      <p className="form-whisper">
                        Choose a common Ground Type
                        or type your own name below.
                      </p>

                      <div className="plant-growing-preset-grid">
                        {groundTypePresets.map(
                          option => (
                            <button
                              key={
                                option.value
                              }
                              type="button"
                              className={
                                quickCreateStructuredValue ===
                                option.value
                                  ? 'plant-growing-preset selected'
                                  : 'plant-growing-preset'
                              }
                              aria-pressed={
                                quickCreateStructuredValue ===
                                option.value
                              }
                              onClick={() =>
                                chooseQuickPreset(
                                  option,
                                )
                              }
                            >
                              {quickCreateStructuredValue ===
                              option.value
                                ? '✓ '
                                : ''}
                              {option.label}
                            </button>
                          ),
                        )}
                      </div>
                    </div>
                  )}


                  {quickCreateCategory ===
                    'growing-system' && (
                    <div className="plant-growing-presets">
                      <p className="form-whisper">
                        Choose a common Growing
                        System or type your own
                        name below.
                      </p>

                      <div className="plant-growing-preset-grid">
                        {growingSystemPresets.map(
                          option => (
                            <button
                              key={
                                option.value
                              }
                              type="button"
                              className={
                                quickCreateStructuredValue ===
                                option.value
                                  ? 'plant-growing-preset selected'
                                  : 'plant-growing-preset'
                              }
                              aria-pressed={
                                quickCreateStructuredValue ===
                                option.value
                              }
                              onClick={() =>
                                chooseQuickPreset(
                                  option,
                                )
                              }
                            >
                              {quickCreateStructuredValue ===
                              option.value
                                ? '✓ '
                                : ''}
                              {option.label}
                            </button>
                          ),
                        )}
                      </div>
                    </div>
                  )}


                  <label>
                    {quickCreateCategory ===
                      'ingredient'
                      ? 'Ingredient name'
                      : quickCreateCategory ===
                          'own-mix'
                        ? 'Recipe name'
                        : quickCreateCategory ===
                            'bought-mix'
                          ? 'Bought Mix name'
                          : quickCreateCategory ===
                              'growing-system'
                            ? 'Growing System name'
                            : 'Ground Type name'}

                    <input
                      type="text"
                      value={
                        quickCreateName
                      }
                      onChange={(
                        event,
                      ) => {
                        setQuickCreateName(
                          event.target.value,
                        )

                        /*
                         * If the gardener edits
                         * the preset label into
                         * something custom, do
                         * not falsely store the
                         * old preset type.
                         */
                        if (
                          quickCreateStructuredValue
                        ) {
                          const presetOptions =
                            quickCreateCategory ===
                              'ground-type'
                              ? groundTypePresets
                              : quickCreateCategory ===
                                  'growing-system'
                                ? growingSystemPresets
                                : []

                          const selectedPreset =
                            presetOptions.find(
                              option =>
                                option.value ===
                                quickCreateStructuredValue,
                            )

                          if (
                            selectedPreset &&
                            event.target.value !==
                              selectedPreset.label
                          ) {
                            setQuickCreateStructuredValue(
                              '',
                            )
                          }
                        }
                      }}
                      onKeyDown={(
                        event,
                      ) => {
                        if (
                          event.key ===
                          'Enter'
                        ) {
                          event.preventDefault()

                          handleQuickCreate()
                        }
                      }}
                      placeholder={
                        quickCreateCategory ===
                          'ingredient'
                          ? 'Guinea pig bedding, compost, perlite...'
                          : quickCreateCategory ===
                              'growing-system'
                            ? '43 L fabric grow bag, wicking bed...'
                            : quickCreateCategory ===
                                'ground-type'
                              ? 'Native clay, sandy loam...'
                              : quickCreateCategory ===
                                  'bought-mix'
                                ? 'Premium potting mix...'
                                : 'Potato Mix #3...'
                      }
                      autoFocus
                    />
                  </label>


                  {quickCreateCategory ===
                    'ingredient' ? (
                    <p className="form-whisper">
                      This creates a real reusable
                      Ingredient in Growing. It
                      does not attach the
                      Ingredient directly to this
                      Plant Story.
                    </p>
                  ) : (
                    <p className="form-whisper">
                      Sprig will save this as a
                      real Growing record and
                      select it for this Plant
                      Story. You can fill in its
                      fuller details later from
                      Growing.
                    </p>
                  )}


                  <div className="plant-growing-quick-actions">
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => {
                        setQuickCreateCategory(
                          null,
                        )

                        setQuickCreateName(
                          '',
                        )

                        setQuickCreateStructuredValue(
                          '',
                        )
                      }}
                    >
                      Cancel
                    </button>

                    <button
                      type="button"
                      className="enter-button"
                      disabled={
                        !quickCreateName.trim()
                      }
                      onClick={() => handleQuickCreate()}
                    >
                      {quickCreateCategory ===
                      'ingredient'
                        ? 'Add Ingredient'
                        : 'Add and select'}
                    </button>
                  </div>
                </div>
              )}
            </section>


            <section className="sprig-form-section growing-setup-details">
              <h3>
                Expected harvest
              </h3>

              {harvestPreview && (
                <p role="status" className="harvest-estimate-summary">
                  <strong>
                    {harvestTimingMode === 'production-start' ? 'Estimated first harvest' : 'Estimated ready-to-harvest window'}
                    {plantName.trim() && ` for ${appliedHarvestEstimate?.name ?? plantName.trim()}`}{' '}
                  </strong>
                  <span>{harvestPreview}</span>
                  <span>{harvestDurationLabel} from {harvestReferenceLabel}{harvestReferenceDate && ` on ${formatGardenTimingDate(harvestReferenceDate)}`}</span>
                </p>
              )}
              {harvestReadiness && (
                <p className="form-whisper">
                  <strong>How to tell it’s ready</strong><br />
                  {harvestReadiness.text}{' '}
                  <a href={harvestReadiness.url} target="_blank" rel="noreferrer">Growing guide</a>
                </p>
              )}
              <HarvestCalendarReminder cropName={[plantName, variety].filter(Boolean).join(' · ')}
                onAddPlan={onAddPlan} plantId={plantToEdit?.id}
                earliestDate={harvestWindow?.earliestDate} latestDate={harvestWindow?.laterDate} />
              {seedPotatoEstimate && (
                <>
                  {startMethod === 'seed' && (
                    <p className="form-whisper">{getMissingHarvestEstimateMessage(plantName, variety, startMethod)}</p>
                  )}
                  {seedPotatoPreview && !harvestPreview && (
                    <p role="status"><strong>Estimated harvest from a seed potato </strong>{seedPotatoPreview}</p>
                  )}
                  {!startedDate && <p className="form-whisper">Enter the planting date to see the estimated harvest.</p>}
                  <button type="button" className="secondary-button" onClick={() => {
                  setStartMethod('seed-potato')
                  setUseBuiltInHarvestTiming(true)
                  setHarvestTimingMode(undefined)
                  }}>Use this seed potato estimate</button>
                </>
              )}
              {appliedHarvestEstimate ? (
                <p className="form-whisper">
                  {appliedHarvestEstimate.matchKind === 'crop' && `Using Sprig’s general estimate for ${appliedHarvestEstimate.name}. `}
                  {appliedHarvestEstimate.headStartDays ? 'Rough guide assuming your seedling is about two weeks old. A well-established plant may be ready sooner.'
                    : `Sprig’s estimate from ${{
                    sown: 'sowing',
                    planted: 'planting',
                    'planted-out': 'planting out',
                  }[appliedHarvestEstimate.reference]}.`}{' '}
                  {appliedHarvestEstimate.note && `${appliedHarvestEstimate.note} `}
                  <a href={appliedHarvestEstimate.source.url} target="_blank" rel="noreferrer">{appliedHarvestEstimate.source.label}</a>
                </p>
              ) : harvestEstimate ? (
                <button type="button" className="text-button" onClick={() => setUseBuiltInHarvestTiming(true)}>
                  Use Sprig’s estimate for {harvestEstimate.name}
                </button>
              ) : !seedPotatoEstimate && plantName.trim() && (
                <p className="form-whisper">
                  {getMissingHarvestEstimateMessage(plantName, variety, startMethod)}{' '}
                  You can enter your own range or leave it blank.
                </p>
              )}
              {appliedHarvestEstimate && !harvestReferenceDate && (
                <p className="form-whisper">Enter when you planted or potted up your plant to see calendar dates.</p>
              )}
              {harvestPreview && !appliedHarvestEstimate && (
                <p className="form-whisper">Using your harvest estimate.</p>
              )}
              <div className="harvest-timing-unit-grid" role="group" aria-label="Show harvest estimate in">
                {timingUnitOptions.map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    className="secondary-button"
                    aria-pressed={harvestTimingInputUnit === value}
                    onClick={() => handleTimingUnitChange(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <details className="form-section">
                <summary>Enter your own harvest estimate</summary>
                <p className="form-whisper">Change Earliest or Latest to use your own timing. Sprig updates the dates beside the fields.</p>
                <fieldset className="form-fieldset harvest-timing-choice-fieldset">
                  <legend>How will you harvest it?</legend>

                  <div className="harvest-timing-choice-list">
                    <label className="harvest-timing-choice">
                      <input
                        type="radio"
                        name="harvest-timing-mode"
                        value="production-start"
                        checked={
                          harvestTimingMode ===
                          'production-start'
                        }
                        onChange={() => setHarvestTimingMode('production-start')}
                      />

                      <span className="harvest-timing-choice-copy">
                        <strong>
                          Pick repeatedly
                        </strong>

                        <small>
                          Estimate when you can start picking crops such as capsicums
                          and tomatoes. You can keep picking as the plant produces more.
                        </small>
                      </span>
                    </label>

                    <label className="harvest-timing-choice">
                      <input
                        type="radio"
                        name="harvest-timing-mode"
                        value="maturity-window"
                        checked={
                          harvestTimingMode ===
                          'maturity-window'
                        }
                        onChange={() => setHarvestTimingMode('maturity-window')}
                      />

                      <span className="harvest-timing-choice-copy">
                        <strong>
                          Harvest when the crop is ready
                        </strong>

                        <small>
                          Estimate when the crop is ready to lift or cut,
                          as with potatoes, carrots or cabbage.
                        </small>
                      </span>
                    </label>
                  </div>
                </fieldset>

                {([
                  ['min', 'Earliest', expectedHarvestMin, harvestWindow?.earliestDate],
                  ['max', 'Latest', expectedHarvestMax, harvestWindow?.laterDate],
                ] as const).map(([bound, label, value, date]) => (
                  <div className="harvest-estimate-row" key={bound}>
                    <label>
                      {label}
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={value}
                        onChange={event => editHarvestTiming(bound, event.target.value)}
                        placeholder="Optional"
                      />
                    </label>
                    {date && (
                      <div className="harvest-estimate-date">
                        <span>Est. date</span>
                        <time dateTime={date}>{formatGardenTimingDate(date)}</time>
                      </div>
                    )}
                  </div>
                ))}


                <p className="form-whisper harvest-estimate-help">
                  Count in <strong>{harvestTimingInputUnit}</strong> from the starting date
                  to {harvestTimingMode === 'production-start' ? 'the first picking' : 'when the crop is ready'}.
                </p>
              </details>

              {harvestTimingMode ===
                'production-start' && (
                <details className="form-section">
                  <summary>Picking period (optional)</summary>

                  <p className="field-helper">
                    How long do you expect to keep picking after the first harvest?
                  </p>

                  <div className="form-row">
                    <label>
                      Shortest
                      <input
                        type="number"
                        min="0"
                        step="0.1"
                        value={
                          expectedProductionMin
                        }
                        onChange={
                          event =>
                            setExpectedProductionMin(
                              event.target.value,
                            )
                        }
                      />
                    </label>

                    <label>
                      Longest
                      <input
                        type="number"
                        min="0"
                        step="0.1"
                        value={
                          expectedProductionMax
                        }
                        onChange={
                          event =>
                            setExpectedProductionMax(
                              event.target.value,
                            )
                        }
                      />
                    </label>

                    <label>
                      Unit
                      <select
                        value={
                          productionDurationInputUnit
                        }
                        onChange={
                          event =>
                            handleProductionDurationUnitChange(
                              event.target.value as
                                PlantHarvestTimingUnit,
                            )
                        }
                      >
                        <option value="days">
                          Days
                        </option>

                        <option value="weeks">
                          Weeks
                        </option>

                        <option value="months">
                          Months
                        </option>
                      </select>
                    </label>
                  </div>
                </details>
              )}
            </section>


            <section className="sprig-form-section growing-setup-details">
              <p className="section-label">
                Notes
              </p>

              <label>
                Anything worth remembering?

                <textarea
                  value={
                    notes
                  }
                  onChange={(
                    event,
                  ) =>
                    setNotes(
                      event.target.value,
                    )
                  }
                  rows={
                    5
                  }
                  placeholder="Anything useful about this plant as its story begins..."
                />
              </label>
            </section>


            <SprigPhotoPicker
              photoUrls={
                photoUrls
              }

              onChange={
                handlePhotoUrlsChange
              }

              photoDates={
                photoDates
              }

              onPhotoDatesChange={
                setPhotoDates
              }

              photoMetadata={
                photoMetadata
              }

              onPhotoMetadataChange={
                setPhotoMetadata
              }

              showPhotoContext

              defaultNewPhotosToToday

              title="Plant photographs"

              helperText={
                isVariation
                  ? 'This new variation begins with its own photograph story. Sprig already knows which Plant Story these photographs belong to; everything extra below is optional.'
                  : 'Keep photographs that belong directly to this Plant Story. Sprig already knows the plant; add the date, purpose or notes when they help future you.'
              }

              addButtonText="Add plant photographs"

              photoAltPrefix="Plant photograph"

              photoDateLabel="When was this photograph taken?"

              photoDateHelperText="New photographs begin with today. Change the date when the photograph was taken earlier."

              maxPhotos={
                20
              }
            />



            {isRecordingPlan &&
              recordingPlan && (
                <section className="sprig-form-section growing-setup-details">
                  <p className="section-label">
                    Plan and reality
                  </p>

                  <p className="form-whisper">
                    Saving this page creates the
                    separate Plant Story for what
                    actually happened.
                  </p>

                  <p className="form-whisper">
                    Your Garden Plan stays as the
                    record of what you meant to do.
                  </p>
                </section>
              )}


            <div className="form-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={
                  onClose
                }
              >
                Leave it for now
              </button>

              <button
                type="submit"
                className="enter-button"
              >
                {saveLabel}
              </button>
            </div>
          </form>
      </FormTemplate>


      {isAddGrowingPlaceOpen && (
        <AddGrowingPlaceForm
          onAddPlace={(
            place,
          ) => {
            onAddGrowingPlace(
              place,
            )

            setCurrentGrowingPlaceId(
              place.id,
            )

            setIsAddGrowingPlaceOpen(
              false,
            )
          }}

          onClose={() =>
            setIsAddGrowingPlaceOpen(
              false,
            )
          }
        />
      )}
    </div>
  )
}
