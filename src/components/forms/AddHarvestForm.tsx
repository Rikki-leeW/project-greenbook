import {
  useRef,
  useState,
  type FormEvent,
} from 'react'

import FormTemplate from '../templates/FormTemplate'

import PlantCard from '../cards/PlantCard'
import SprigPicker from '../sprig/SprigPicker'
import SprigPhotoPicker from '../photos/SprigPhotoPicker'


import {
  getPlantDisplayName,
} from '../../utils/plantDisplayName'

import {
  getPlantStoryCardContext,
} from '../../utils/plantStoryContext'

import {
  buildCropCategoryOptions,
  getCanonicalCropKey,
} from '../../utils/cropNames'

import type {
  GardenEvent,
  GardenPlan,
  GardenProduct,
  GrowingPlace,
  HarvestMeasurementUnit,
  HarvestPlantOutcome,
  HarvestQuality,
  HarvestRecord,
  HarvestType,
  PlantStory,
  SprigPhotoMetadata,
} from '../../types'


interface AddHarvestFormProps {
  plants: PlantStory[]

  growingPlaces: GrowingPlace[]

  events: GardenEvent[]

  harvests: HarvestRecord[]

  products: GardenProduct[]

  harvest?: HarvestRecord | null

  initialPlantStoryIds?: string[]
  initialCropDescription?: string
  lockPlantContext?: boolean
  quick?: boolean

  /*
   * Optional source intention.
   *
   * This Harvest remains its own real record.
   */
  planToRecord?: GardenPlan

  onSaveHarvest: (
    harvest: HarvestRecord,
  ) => void | Promise<void>

  onClose: () => void
}


/* =======================================
   TODAY
======================================= */

function getTodayDate(): string {
  const now =
    new Date()

  const year =
    now.getFullYear()

  const month =
    String(
      now.getMonth() +
        1,
    ).padStart(
      2,
      '0',
    )

  const day =
    String(
      now.getDate(),
    ).padStart(
      2,
      '0',
    )

  return `${year}-${month}-${day}`
}


const quickHarvestDateFormat = new Intl.DateTimeFormat('en-AU', {
  day: 'numeric', month: 'short', year: 'numeric',
})

function quickHarvestDate(date?: string) {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined
  const parsed = new Date(date + 'T12:00:00')
  return Number.isNaN(parsed.getTime()) ? undefined : quickHarvestDateFormat.format(parsed)
}

function quickHarvestDateLabel(plant: PlantStory) {
  const plantedOut = quickHarvestDate(plant.plantedOutDate)
  const sown = quickHarvestDate(plant.sownDate)
  const planted = quickHarvestDate(plant.plantedDate)
  return [
    plantedOut ? 'Planted out ' + plantedOut : !sown && planted ? 'Planted ' + planted : undefined,
    sown ? 'Sown ' + sown : undefined,
  ].filter(Boolean).join(' · ') || 'Planting date not recorded'
}


/* =======================================
   HARVEST TYPE OPTIONS
======================================= */

const HARVEST_TYPE_OPTIONS = [
  {
    value:
      'first',

    label:
      'First harvest',

    subtitle:
      'The first picking from this growing story',
  },
  {
    value:
      'regular',

    label:
      'Regular harvest',

    subtitle:
      'One of several pickings along the way',
  },
  {
    value:
      'main',

    label:
      'Main harvest',

    subtitle:
      'The main crop or primary harvest',
  },
  {
    value:
      'secondary',

    label:
      'Secondary harvest',

    subtitle:
      'More gathered after the main harvest',
  },
  {
    value:
      'final',

    label:
      'Final harvest',

    subtitle:
      'The last harvest from this growing story',
  },
  {
    value:
      'other',

    label:
      'Something else',

    subtitle:
      'Give this kind of harvest your own wording',
  },
]


/* =======================================
   MEASUREMENT UNIT OPTIONS
======================================= */

const MEASUREMENT_UNIT_OPTIONS = [
  {
    value:
      'gram',

    label:
      'Grams',
  },
  {
    value:
      'kilogram',

    label:
      'Kilograms',
  },
  {
    value:
      'millilitre',

    label:
      'Millilitres',
  },
  {
    value:
      'litre',

    label:
      'Litres',
  },
  {
    value:
      'centimetre',

    label:
      'Centimetres',
  },
  {
    value:
      'inch',

    label:
      'Inches',
  },
  {
    value:
      'bunch',

    label:
      'Bunches',
  },
  {
    value:
      'handful',

    label:
      'Handfuls',
  },
  {
    value:
      'basket',

    label:
      'Baskets',
  },
  {
    value:
      'container',

    label:
      'Containers',
  },
  {
    value:
      'other',

    label:
      'Something else',
  },
]


/* =======================================
   PLANT OUTCOME OPTIONS
======================================= */

const PLANT_OUTCOME_OPTIONS = [
  {
    value:
      'still-producing',

    label:
      'Still producing',

    subtitle:
      'More harvests are likely to come',
  },
  {
    value:
      'more-expected',

    label:
      'More expected',

    subtitle:
      'This harvest is only part of the story',
  },
  {
    value:
      'main-harvest-complete',

    label:
      'Main harvest complete',

    subtitle:
      'The main crop is gathered, but there may still be more',
  },
  {
    value:
      'finished',

    label:
      'Finished',

    subtitle:
      'This growing story has finished producing',
  },
  {
    value:
      'no-change',

    label:
      'No change',

    subtitle:
      'Leave the plant story as it is',
  },
  {
    value:
      'not-sure',

    label:
      'Not sure yet',

    subtitle:
      'Let the garden show us what happens next',
  },
  {
    value:
      'other',

    label:
      'Something else',

    subtitle:
      'Describe what happens next in your own words',
  },
]


/* =======================================
   QUALITY OPTIONS
======================================= */

const QUALITY_OPTIONS = [
  {
    value:
      'poor',

    label:
      'Poor',
  },
  {
    value:
      'fair',

    label:
      'Fair',
  },
  {
    value:
      'good',

    label:
      'Good',
  },
  {
    value:
      'excellent',

    label:
      'Excellent',
  },
]


/* =======================================
   PHOTO METADATA
======================================= */

function getStartingPhotoMetadata(
  harvest:
    HarvestRecord |
    null,
): (
  SprigPhotoMetadata |
  undefined
)[] {
  const photoUrls =
    harvest?.photoUrls ??
    []

  return photoUrls.map(
    (
      photoUrl,
      index,
    ) => {
      const existing =
        harvest
          ?.photoMetadata?.[
            index
          ]

      return {
        ...existing,

        photoUrl:
          existing
            ?.photoUrl ??
          photoUrl,

        photoDate:
          existing
            ?.photoDate ??
          harvest?.date,

        purpose:
          existing
            ?.purpose ??
          'harvest',
      }
    },
  )
}


/* =======================================
   HARVEST FORM
======================================= */

export default function AddHarvestForm({
  plants,
  growingPlaces,
  events,
  harvests,
  products,
  harvest = null,
  initialPlantStoryIds = [],
  initialCropDescription = '',
  lockPlantContext = false,
  quick = false,
  planToRecord,
  onSaveHarvest,
  onClose,
}: AddHarvestFormProps) {
  const [showFullForm, setShowFullForm] = useState(false)
  const isQuick = quick && !showFullForm
  const [cropDescription, setCropDescription] = useState(harvest?.cropDescription ?? initialCropDescription)
  const [chosenGrowingPlaceId, setGrowingPlaceId] = useState(harvest?.growingPlaceId)
  const [showHarvestPlacePicker, setShowHarvestPlacePicker] = useState(false)
  const today =
    getTodayDate()

  const isEditing =
    harvest !==
    null

  const isRecordingPlan =
    !isEditing &&
    Boolean(
      planToRecord,
    )

  const isSubmittingRef =
    useRef(false)

  const [
    isSubmitting,
    setIsSubmitting,
  ] =
    useState(
      false,
    )

  const fixedPlant = lockPlantContext && !isEditing && !isRecordingPlan && initialPlantStoryIds.length === 1
    ? plants.find(plant => plant.id === initialPlantStoryIds[0])
    : undefined

  const startingPlantIds =
    isRecordingPlan
      ? (
          planToRecord
            ?.plantStoryIds ??
          []
        )
      : initialPlantStoryIds


  /* =======================================
     DATE
  ======================================= */

  const [
    date,
    setDate,
  ] =
    useState(
      harvest?.date ??
      planToRecord?.date ??
      today,
    )


  /* =======================================
     PLANT PICKER
  ======================================= */

  const [
    plantStoryIds,
    setPlantStoryIds,
  ] =
    useState<string[]>(
      harvest?.plantStoryIds ??
      startingPlantIds,
    )

  const [
    isPlantPickerOpen,
    setIsPlantPickerOpen,
  ] =
    useState(
      true,
    )

  const [
    plantSearch,
    setPlantSearch,
  ] =
    useState(
      '',
    )

  const [
    plantCropFilter,
    setPlantCropFilter,
  ] =
    useState(
      'all',
    )

  const [
    plantPlaceFilter,
    setPlantPlaceFilter,
  ] =
    useState(
      'all',
    )

  const [
    plantStatusFilter,
    setPlantStatusFilter,
  ] =
    useState(
      'all',
    )


  /* =======================================
     HARVEST TYPE
  ======================================= */

  const [
    harvestType,
    setHarvestType,
  ] =
    useState<
      HarvestType |
      undefined
    >(
      harvest?.harvestType,
    )

  const [
    customHarvestTypeLabel,
    setCustomHarvestTypeLabel,
  ] =
    useState(
      harvest?.customHarvestTypeLabel ??
      '',
    )

  const [
    isHarvestTypePickerOpen,
    setIsHarvestTypePickerOpen,
  ] =
    useState(
      false,
    )


  /* =======================================
     AMOUNT
  ======================================= */

  const [
    count,
    setCount,
  ] =
    useState(
      harvest?.count !==
        undefined
        ? String(
            harvest.count,
          )
        : '',
    )

  const [
    measurementAmount,
    setMeasurementAmount,
  ] =
    useState(
      harvest?.measurementAmount !==
        undefined
        ? String(
            harvest.measurementAmount,
          )
        : '',
    )

  const [
    measurementUnit,
    setMeasurementUnit,
  ] =
    useState<
      HarvestMeasurementUnit |
      undefined
    >(
      harvest?.measurementUnit,
    )

  const [
    customMeasurementUnitLabel,
    setCustomMeasurementUnitLabel,
  ] =
    useState(
      harvest?.customMeasurementUnitLabel ??
      '',
    )

  const [
    isMeasurementPickerOpen,
    setIsMeasurementPickerOpen,
  ] =
    useState(
      false,
    )


  /* =======================================
     PLANT OUTCOME
  ======================================= */

  const [
    plantOutcome,
    setPlantOutcome,
  ] =
    useState<
      HarvestPlantOutcome |
      undefined
    >(
      harvest?.plantOutcome,
    )

  const [
    customPlantOutcomeLabel,
    setCustomPlantOutcomeLabel,
  ] =
    useState(
      harvest?.customPlantOutcomeLabel ??
      '',
    )

  const [
    isPlantOutcomePickerOpen,
    setIsPlantOutcomePickerOpen,
  ] =
    useState(
      false,
    )


  /* =======================================
     QUALITY
  ======================================= */

  const [
    quality,
    setQuality,
  ] =
    useState<
      HarvestQuality |
      undefined
    >(
      harvest?.quality,
    )

  const [
    isQualityPickerOpen,
    setIsQualityPickerOpen,
  ] =
    useState(
      false,
    )


  /* =======================================
     NOTES
  ======================================= */

  const [
    notes,
    setNotes,
  ] =
    useState(
      harvest?.notes ??
      planToRecord?.notes ??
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
      [
        ...(
          harvest?.photoUrls ??
          []
        ),
      ],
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
      getStartingPhotoMetadata(
        harvest,
      ),
    )


  /* =======================================
     PLANT STORY FILTERS
  ======================================= */

  const cropOptions =
    buildCropCategoryOptions(
      plants.map(
        plant =>
          plant.plantName,
      ),
    )

  const sortedPlants =
    [
      ...plants,
    ].sort(
      (
        first,
        second,
      ) =>
        getPlantDisplayName(
          first,
        ).localeCompare(
          getPlantDisplayName(
            second,
          ),
        ) ||
        new Date(
          second.plantedDate,
        ).getTime() -
        new Date(
          first.plantedDate,
        ).getTime(),
    )

  const filteredPlants =
    sortedPlants.filter(
      plant => {
        /*
         * Keep already-selected stories visible.
         * Filters should help find records, not
         * make the gardener wonder where a
         * selection disappeared to.
         */
        if (
          plantStoryIds.includes(
            plant.id,
          )
        ) {
          return true
        }

        const displayName =
          getPlantDisplayName(
            plant,
          ).toLocaleLowerCase()

        const search =
          plantSearch
            .trim()
            .toLocaleLowerCase()

        const growingPlace =
          growingPlaces.find(
            place =>
              place.id ===
              (plant.currentGrowingPlaceId || plant.currentGrowingSpaceId),
          )

        const matchesSearch =
          !search ||
          displayName.includes(
            search,
          ) ||
          plant
            .plantName
            .toLocaleLowerCase()
            .includes(
              search,
            ) ||
          (
            plant.variety ??
            ''
          )
            .toLocaleLowerCase()
            .includes(
              search,
            ) ||
          (isQuick && quickHarvestDateLabel(plant).toLocaleLowerCase().includes(search)) ||
          (
            growingPlace
              ?.name ??
            ''
          )
            .toLocaleLowerCase()
            .includes(
              search,
            )

        const matchesCrop =
          plantCropFilter ===
            'all' ||
          getCanonicalCropKey(
            plant.plantName,
          ) ===
            plantCropFilter

        const matchesPlace =
          plantPlaceFilter ===
            'all' ||
          (
            plantPlaceFilter ===
              'none'
              ? !plant.currentGrowingPlaceId
              : plant.currentGrowingPlaceId ===
                  plantPlaceFilter
          )

        const matchesStatus =
          plantStatusFilter ===
            'all' ||
          plant.status ===
            plantStatusFilter

        return (
          matchesSearch &&
          matchesCrop &&
          matchesPlace &&
          matchesStatus
        )
      },
    )

  const quickSelectedPlants = quick ? sortedPlants.filter(plant => plantStoryIds.includes(plant.id)) : []
  const quickPlants = isQuick ? [...filteredPlants].sort((first, second) => {
    const active = (plant: PlantStory) => plant.status === 'growing' || plant.status === 'harvesting'
    return Number(plantStoryIds.includes(second.id)) - Number(plantStoryIds.includes(first.id)) ||
      Number(active(second)) - Number(active(first))
  }) : []
  const sourcePlant = fixedPlant ?? (quickSelectedPlants.length === 1 ? quickSelectedPlants[0] : undefined)

  // A plant's current location is a useful default for today's harvest,
  // but not evidence of where an earlier harvest happened.
  const currentPlantPlaceId = sourcePlant?.currentGrowingPlaceId || sourcePlant?.currentGrowingSpaceId
  const defaultHarvestPlace = sourcePlant && date === today
    ? growingPlaces.find(place => place.id === currentPlantPlaceId)
    : undefined
  const growingPlaceId = chosenGrowingPlaceId ?? defaultHarvestPlace?.id ?? ''
  const harvestPlace = growingPlaces.find(place => place.id === growingPlaceId)
  const harvestPlaceOptions = <>
    <option value="">Not recorded</option>
    {growingPlaceId && !harvestPlace &&
      <option value={growingPlaceId}>Previously linked place</option>}
    {growingPlaces.map(place => <option key={place.id} value={place.id}>{place.name}</option>)}
  </>


  /* =======================================
     TOGGLES
  ======================================= */

  function togglePlant(
    plantId:
      string,
  ) {
    setPlantStoryIds(
      current =>
        current.includes(
          plantId,
        )
          ? current.filter(
              id =>
                id !==
                plantId,
            )
          : [
              ...current,
              plantId,
            ],
    )
  }


  function toggleHarvestType(
    value:
      string,
  ) {
    const nextType =
      value as
        HarvestType

    setHarvestType(
      current =>
        current ===
          nextType
          ? undefined
          : nextType,
    )

    if (
      nextType !==
      'other'
    ) {
      setCustomHarvestTypeLabel(
        '',
      )
    }

    setIsHarvestTypePickerOpen(
      false,
    )
  }


  function toggleMeasurementUnit(
    value:
      string,
  ) {
    const nextUnit =
      value as
        HarvestMeasurementUnit

    setMeasurementUnit(
      current =>
        current ===
          nextUnit
          ? undefined
          : nextUnit,
    )

    if (
      nextUnit !==
      'other'
    ) {
      setCustomMeasurementUnitLabel(
        '',
      )
    }

    setIsMeasurementPickerOpen(
      false,
    )
  }


  function togglePlantOutcome(
    value:
      string,
  ) {
    const nextOutcome =
      value as
        HarvestPlantOutcome

    setPlantOutcome(
      current =>
        current ===
          nextOutcome
          ? undefined
          : nextOutcome,
    )

    if (
      nextOutcome !==
      'other'
    ) {
      setCustomPlantOutcomeLabel(
        '',
      )
    }

    setIsPlantOutcomePickerOpen(
      false,
    )
  }


  function toggleQuality(
    value:
      string,
  ) {
    const nextQuality =
      value as
        HarvestQuality

    setQuality(
      current =>
        current ===
          nextQuality
          ? undefined
          : nextQuality,
    )

    setIsQualityPickerOpen(
      false,
    )
  }


  /* =======================================
     SAVE HARVEST
  ======================================= */

  const [saveError, setSaveError] = useState('')

  async function handleSubmit(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()
    setSaveError('')

    if (
      isSubmittingRef.current
    ) {
      return
    }

    if (
      plantStoryIds.length ===
      0 && !cropDescription.trim()
    ) {
      window.alert(
        'Enter a crop or description, or link a Plant Story.',
      )

      return
    }

    isSubmittingRef.current =
      true

    setIsSubmitting(
      true,
    )

    const numericCount =
      count.trim()
        ? Number(
            count,
          )
        : undefined

    const numericMeasurementAmount =
      measurementAmount.trim()
        ? Number(
            measurementAmount,
          )
        : undefined

    const savedPhotoMetadata =
      photoUrls.map(
        (
          photoUrl,
          index,
        ) => {
          const metadata =
            photoMetadata[
              index
            ]

          return {
            ...metadata,

            photoUrl:
              metadata
                ?.photoUrl ??
              photoUrl,

            photoDate:
              metadata
                ?.photoDate ??
              date,

            purpose:
              metadata
                ?.purpose ??
              'harvest',
          } satisfies SprigPhotoMetadata
        },
      )

    const savedHarvest:
      HarvestRecord = {
        sourceObservationId: harvest?.sourceObservationId,
        cropDescription: quick && plantStoryIds.length > 0 ? undefined : cropDescription.trim() || undefined,
        growingPlaceId: growingPlaceId || undefined,
        id:
          harvest?.id ??
          crypto.randomUUID(),

        plantStoryIds:
          [
            ...plantStoryIds,
          ],

        date,

        harvestType,

        customHarvestTypeLabel:
          harvestType ===
            'other'
            ? (
                customHarvestTypeLabel
                  .trim() ||
                undefined
              )
            : undefined,

        count:
          numericCount !==
            undefined &&
          Number.isFinite(
            numericCount,
          )
            ? numericCount
            : undefined,

        measurementAmount:
          numericMeasurementAmount !==
            undefined &&
          Number.isFinite(
            numericMeasurementAmount,
          )
            ? numericMeasurementAmount
            : undefined,

        measurementUnit,

        customMeasurementUnitLabel:
          measurementUnit ===
            'other'
            ? (
                customMeasurementUnitLabel
                  .trim() ||
                undefined
              )
            : undefined,

        plantOutcome,

        customPlantOutcomeLabel:
          plantOutcome ===
            'other'
            ? (
                customPlantOutcomeLabel
                  .trim() ||
                undefined
              )
            : undefined,

        quality,

        notes:
          notes.trim() ||
          undefined,

        photoUrls:
          [
            ...photoUrls,
          ],

        photoMetadata:
          savedPhotoMetadata,

        createdAt:
          harvest?.createdAt ??
          today,

        updatedAt:
          isEditing
            ? new Date()
                .toISOString()
            : undefined,
      }

    try {
      await onSaveHarvest(
        savedHarvest,
      )
    }
    catch (
      error
    ) {
      console.error(
        'Unable to save Harvest:',
        error,
      )
      setSaveError('The harvest could not be saved. Your entries are still here; please try again.')

      isSubmittingRef.current =
        false

      setIsSubmitting(
        false,
      )
    }
  }


  return (
    <div className="form-backdrop">
      <FormTemplate ariaLabelledBy="add-harvest-title" onClose={onClose}>
          <h2
            id="add-harvest-title"
            className="notebook-page-title"
          >
            {isEditing
              ? 'Edit Harvest'
              : isRecordingPlan
                ? 'Record what happened'
                : isQuick ? 'Quick harvest' : 'Gather a Harvest'}
          </h2>
          {saveError && <p role="alert">{saveError}</p>}

          <button
            type="button"
            className="close-button"
            onClick={
              onClose
            }
            aria-label="Close Harvest form"
          >
            ×
          </button>

          <form
            className="add-plant-form"
            onSubmit={
              handleSubmit
            }
          >
            {isRecordingPlan &&
              planToRecord && (
                <section className="sprig-form-section growing-setup-details">
                  <p className="section-label">
                    From Garden Plan
                  </p>

                  <h3>
                    {planToRecord.title}
                  </h3>

                  <p className="form-whisper">
                    Sprig has carried across the
                    Plant Stories, planned date and
                    notes.
                  </p>

                  <p className="form-whisper">
                    Change anything that happened
                    differently. The Plan stays as
                    intention; this Harvest becomes
                    reality.
                  </p>
                </section>
              )}
            {isQuick && <p className="form-whisper">Log what you picked today. Type a crop name or pick a plant you already track. No Plant Story needed.</p>}
            {!fixedPlant && !(quick && plantStoryIds.length > 0) && <label>
              Crop or description {plantStoryIds.length > 0 && '(optional)'}
              <input value={cropDescription} onChange={event => setCropDescription(event.target.value)}
                required={plantStoryIds.length === 0} placeholder="e.g. Potatoes or cherry tomatoes" />
            </label>}
            {isQuick ? (
              <>
                <details className="quick-harvest-picker">
                  <summary>Pick from my plants{quickSelectedPlants.length > 0 && ' (' + quickSelectedPlants.length + ' selected)'}</summary>
                  {plants.length ? <>
                    <label>Search your plants
                      <input type="search" value={plantSearch} onChange={event => setPlantSearch(event.target.value)}
                        placeholder="Plant, place or date" />
                    </label>
                    {quickPlants.length ? <ul className="quick-harvest-plant-list" aria-label="Plants you can harvest">
                      {quickPlants.map(plant => {
                        const place = growingPlaces.find(item => item.id === (plant.currentGrowingPlaceId || plant.currentGrowingSpaceId))
                        return <li key={plant.id}><label className="quick-harvest-option">
                          <input type="checkbox" checked={plantStoryIds.includes(plant.id)} onChange={() => togglePlant(plant.id)} />
                          <span>{getPlantDisplayName(plant)}
                            <small>{[place?.name, plant.status === 'finished' ? 'Finished' : plant.status === 'failed' ? 'Failed' : undefined].filter(Boolean).join(' · ')}</small>
                            <small>{quickHarvestDateLabel(plant)}</small>
                          </span>
                        </label></li>
                      })}
                    </ul> : <p className="form-whisper">No plants match that search. Try another name or type what you picked instead.</p>}
                  </> : <p className="form-whisper">No plants tracked yet? Type what you picked above. You can link a Plant Story later.</p>}
                </details>
                {quickSelectedPlants.length > 0 && <p className="form-whisper" role="status">
                  <strong>Selected:</strong>{' '}{quickSelectedPlants.slice(0, 2).map(getPlantDisplayName).join(', ')}
                  {quickSelectedPlants.length > 2 && ' and ' + (quickSelectedPlants.length - 2) + ' more'}
                  {harvestPlace && <> · {harvestPlace.name}</>}
                  {quickSelectedPlants.length === 1 && <> · {quickHarvestDateLabel(quickSelectedPlants[0])}</>}
                </p>}
                <div className="form-row">
                  <label>
                    Amount (optional)
                    <input type="number" min="0" step={measurementUnit ? '0.01' : '1'}
                      inputMode={measurementUnit ? 'decimal' : 'numeric'}
                      value={measurementUnit ? measurementAmount : count}
                      onChange={event => measurementUnit
                        ? setMeasurementAmount(event.target.value)
                        : setCount(event.target.value)}
                    />
                  </label>
                  <label>
                    Unit
                    <select value={measurementUnit ?? 'count'} onChange={event => {
                      const unit = event.target.value
                      if (unit === 'count') {
                        setCount(measurementAmount)
                        setMeasurementAmount('')
                        setMeasurementUnit(undefined)
                      } else {
                        if (!measurementUnit) {
                          setMeasurementAmount(count)
                          setCount('')
                        }
                        setMeasurementUnit(unit as HarvestMeasurementUnit)
                      }
                    }}>
                      <option value="count">Count</option>
                      {MEASUREMENT_UNIT_OPTIONS.filter(unit => unit.value !== 'other').map(unit => (
                        <option key={unit.value} value={unit.value}>{unit.label}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <div>
                  <button type="button" className="text-button" onClick={() => setShowFullForm(true)}>
                    Add more details
                  </button>
                </div>
                <details className="quick-harvest-help">
                  <summary>Other ways to log a harvest</summary>
                  <p className="form-whisper">Use Satchel → Harvests → Gather a harvest for the full form, or open a Plant Story and choose Add a harvest to carry the plant across.</p>
                </details>
              </>
            ) : <>
            {!fixedPlant && <label>
              Growing place (optional)
              <select value={growingPlaceId} onChange={event => setGrowingPlaceId(event.target.value)}>
                {harvestPlaceOptions}
              </select>
            </label>}


            {!isRecordingPlan && !fixedPlant && (
              <p className="form-whisper">
                🧺{' '}
                {isEditing
                  ? 'Tend the details Sprig remembers about this harvest.'
                  : 'Tuck this gathering into Sprig’s harvest story.'}
              </p>
            )}


            {/* =======================================
                PLANT CONTEXT
            ======================================= */}

            {fixedPlant ? (
              <section className="sprig-form-section growing-setup-details" aria-label="Harvesting from">
                <p className="section-label">Harvesting from</p>
                <h3>{getPlantDisplayName(fixedPlant)}</h3>

                {!showHarvestPlacePicker && <>
                  <p className="form-whisper">
                    <strong>Harvest location:</strong>{' '}
                    {harvestPlace?.name ?? 'Not recorded'}
                  </p>
                  {date !== today && chosenGrowingPlaceId === undefined && currentPlantPlaceId &&
                    <p className="form-whisper">For an earlier harvest, choose where it was picked if you know.</p>}
                  {growingPlaces.length > 0 && <button type="button" className="text-button"
                    onClick={() => setShowHarvestPlacePicker(true)}>
                    {harvestPlace ? 'Change harvest location' : 'Add harvest location'}
                  </button>}
                </>}
                {showHarvestPlacePicker && <>
                  <label>
                    Harvest location (optional)
                    <select value={growingPlaceId} onChange={event => setGrowingPlaceId(event.target.value)}>
                      {harvestPlaceOptions}
                    </select>
                  </label>
                  <button type="button" className="text-button" onClick={() => setShowHarvestPlacePicker(false)}>
                    Done choosing location
                  </button>
                </>}
              </section>
            ) : (
              <section
                className="sprig-form-section"
                style={{
                  display:
                    'block',
                  width:
                    '100%',
                  minWidth:
                    0,
                }}
              >
                <div
                  style={{
                    display:
                      'flex',
                    alignItems:
                      'flex-start',
                    justifyContent:
                      'space-between',
                    gap:
                      '12px',
                    width:
                      '100%',
                    marginBottom:
                      '10px',
                  }}
                >
                  <div
                    style={{
                      minWidth:
                        0,
                    }}
                  >
                    <p
                      className="section-label"
                      style={{
                        marginBottom:
                          '3px',
                      }}
                    >
                      Plant Stories
                    </p>

                    <h3
                      style={{
                        margin:
                          0,
                      }}
                    >
                      What did you gather from?
                    </h3>

                    <p
                      className="form-whisper"
                      style={{
                        marginTop:
                          '5px',
                        marginBottom:
                          0,
                      }}
                    >
                      {plantStoryIds.length >
                      0
                        ? `${plantStoryIds.length} ${
                            plantStoryIds.length ===
                            1
                              ? 'Plant Story'
                              : 'Plant Stories'
                          } selected`
                        : 'Optional. Link a Plant Story if you have one.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    className="text-button"
                    onClick={() =>
                      setIsPlantPickerOpen(
                        current =>
                          !current,
                      )
                    }
                    aria-expanded={
                      isPlantPickerOpen
                    }
                    style={{
                      flexShrink:
                        0,
                    }}
                  >
                    {isPlantPickerOpen
                      ? 'Hide'
                      : 'Choose'}
                  </button>
                </div>

                {isPlantPickerOpen && (
                  <div
                    style={{
                      display:
                        'block',
                      width:
                        '100%',
                      minWidth:
                        0,
                    }}
                  >
                    <label
                      style={{
                        display:
                          'block',
                        width:
                          '100%',
                        marginBottom:
                          '10px',
                      }}
                    >
                      <span
                        style={{
                          display:
                            'block',
                          marginBottom:
                            '5px',
                        }}
                      >
                        Find a Plant Story
                      </span>

                      <input
                        type="search"
                        value={
                          plantSearch
                        }
                        onChange={(
                          event,
                        ) =>
                          setPlantSearch(
                            event.target.value,
                          )
                        }
                        placeholder="Royal Blue, potato, west grass..."
                        style={{
                          display:
                            'block',
                          width:
                            '100%',
                          maxWidth:
                            '100%',
                          boxSizing:
                            'border-box',
                        }}
                      />
                    </label>

                    <div
                      style={{
                        display:
                          'grid',
                        gridTemplateColumns:
                          'repeat(auto-fit, minmax(120px, 1fr))',
                        gap:
                          '8px',
                        width:
                          '100%',
                        marginBottom:
                          '10px',
                      }}
                    >
                      <label
                        style={{
                          display:
                            'block',
                          minWidth:
                            0,
                        }}
                      >
                        <span
                          style={{
                            display:
                              'block',
                            marginBottom:
                              '4px',
                          }}
                        >
                          Crop
                        </span>

                        <select
                          value={
                            plantCropFilter
                          }
                          onChange={(
                            event,
                          ) =>
                            setPlantCropFilter(
                              event.target.value,
                            )
                          }
                          style={{
                            width:
                              '100%',
                            maxWidth:
                              '100%',
                            boxSizing:
                              'border-box',
                          }}
                        >
                          <option value="all">
                            All crops
                          </option>

                          {cropOptions.map(
                            crop => (
                              <option
                                key={
                                  crop.value
                                }
                                value={
                                  crop.value
                                }
                              >
                                {crop.label}
                              </option>
                            ),
                          )}
                        </select>
                      </label>

                      <label
                        style={{
                          display:
                            'block',
                          minWidth:
                            0,
                        }}
                      >
                        <span
                          style={{
                            display:
                              'block',
                            marginBottom:
                              '4px',
                          }}
                        >
                          Growing Place
                        </span>

                        <select
                          value={
                            plantPlaceFilter
                          }
                          onChange={(
                            event,
                          ) =>
                            setPlantPlaceFilter(
                              event.target.value,
                            )
                          }
                          style={{
                            width:
                              '100%',
                            maxWidth:
                              '100%',
                            boxSizing:
                              'border-box',
                          }}
                        >
                          <option value="all">
                            All places
                          </option>

                          {[
                            ...growingPlaces,
                          ]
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
                              place => (
                                <option
                                  key={
                                    place.id
                                  }
                                  value={
                                    place.id
                                  }
                                >
                                  {place.name}
                                </option>
                              ),
                            )}

                          <option value="none">
                            No Growing Place
                          </option>
                        </select>
                      </label>

                      <label
                        style={{
                          display:
                            'block',
                          minWidth:
                            0,
                        }}
                      >
                        <span
                          style={{
                            display:
                              'block',
                            marginBottom:
                              '4px',
                          }}
                        >
                          Status
                        </span>

                        <select
                          value={
                            plantStatusFilter
                          }
                          onChange={(
                            event,
                          ) =>
                            setPlantStatusFilter(
                              event.target.value,
                            )
                          }
                          style={{
                            width:
                              '100%',
                            maxWidth:
                              '100%',
                            boxSizing:
                              'border-box',
                          }}
                        >
                          <option value="growing">
                            Growing
                          </option>

                          <option value="finished">
                            Finished
                          </option>

                          <option value="all">
                            All stories
                          </option>
                        </select>
                      </label>
                    </div>

                    {(plantSearch ||
                      plantCropFilter !==
                        'all' ||
                      plantPlaceFilter !==
                        'all' ||
                      plantStatusFilter !==
                        'growing') && (
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => {
                          setPlantSearch(
                            '',
                          )

                          setPlantCropFilter(
                            'all',
                          )

                          setPlantPlaceFilter(
                            'all',
                          )

                          setPlantStatusFilter(
                            'growing',
                          )
                        }}
                      >
                        Clear filters
                      </button>
                    )}

                    <p
                      className="form-whisper"
                      style={{
                        marginTop:
                          '8px',
                        marginBottom:
                          '8px',
                      }}
                    >
                      {filteredPlants.length}{' '}
                      {filteredPlants.length ===
                      1
                        ? 'Plant Story'
                        : 'Plant Stories'}{' '}
                      shown
                    </p>

                    {filteredPlants.length >
                    0 ? (
                      <div
                        className="plant-story-picker-list"
                        style={{
                          display:
                            'grid',
                          gridTemplateColumns:
                            'minmax(0, 1fr)',
                          gap:
                            '8px',
                          width:
                            '100%',
                          minWidth:
                            0,
                        }}
                      >
                        {filteredPlants.map(
                          plant => {
                            const cardContext =
                              getPlantStoryCardContext(
                                plant,
                                events,
                                harvests,
                                growingPlaces,
                                products,
                              )

                            return (
                              <PlantCard
                                key={
                                  plant.id
                                }
                                plant={
                                  plant
                                }
                                growingPlaceName={
                                  cardContext
                                    .growingPlaceName
                                }
                                latestActivityDate={
                                  cardContext
                                    .latestActivityDate
                                }
                                latestActivitySummary={
                                  cardContext
                                    .latestActivitySummary
                                }
                                thumbnailPhotoUrl={
                                  cardContext
                                    .thumbnailPhotoUrl
                                }
                                selectionMode
                                isSelected={
                                  plantStoryIds.includes(
                                    plant.id,
                                  )
                                }
                                onToggleSelection={
                                  togglePlant
                                }
                              />
                            )
                          },
                        )}
                      </div>
                    ) : (
                      <p className="form-whisper">
                        No Plant Stories match those
                        filters.
                      </p>
                    )}
                  </div>
                )}

                <p
                  className="form-whisper"
                  style={{
                    marginTop:
                      '10px',
                  }}
                >
                  Choose several Plant Stories when
                  one harvest was gathered across
                  several plants.
                </p>
              </section>
            )}


            {/* =======================================
                HARVEST DATE
            ======================================= */}

            <section className="sprig-form-section growing-setup-details">
              <label>
                When did you gather it?

                <input
                  type="date"
                  value={
                    date
                  }
                  onChange={(
                    event,
                  ) =>
                    setDate(
                      event.target.value,
                    )
                  }
                  required
                />
              </label>

              {isRecordingPlan && (
                <p className="form-whisper">
                  This began with your planned date.
                  Change it to the actual harvest date.
                </p>
              )}
            </section>


            {/* =======================================
                HARVEST TYPE
            ======================================= */}

            <section className="sprig-form-section">
              <SprigPicker
                title="What kind of harvest was this?"
                emptySummary="Choose what this harvest meant"
                options={
                  HARVEST_TYPE_OPTIONS
                }
                selectedValues={
                  harvestType
                    ? [
                        harvestType,
                      ]
                    : []
                }
                isOpen={
                  isHarvestTypePickerOpen
                }
                onToggleOpen={() =>
                  setIsHarvestTypePickerOpen(
                    current =>
                      !current,
                  )
                }
                onToggleValue={
                  toggleHarvestType
                }
              />

              {harvestType ===
                'other' && (
                <label>
                  What would you call it?

                  <input
                    type="text"
                    value={
                      customHarvestTypeLabel
                    }
                    onChange={(
                      event,
                    ) =>
                      setCustomHarvestTypeLabel(
                        event.target.value,
                      )
                    }
                    placeholder="Side shoots, baby leaves, seed harvest..."
                  />
                </label>
              )}
            </section>


            {/* =======================================
                AMOUNT
            ======================================= */}

            <section className="sprig-form-section growing-setup-details">
              <p className="section-label">
                How much came in?
              </p>

              <p className="form-whisper">
                Use a count, a measurement, or both.
                Four tomatoes weighing 820 g can keep
                both pieces of information.
              </p>

              <div className="form-row">
                <label>
                  Count

                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={
                      count
                    }
                    onChange={(
                      event,
                    ) =>
                      setCount(
                        event.target.value,
                      )
                    }
                    placeholder="Optional"
                  />
                </label>

                <label>
                  Measurement

                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={
                      measurementAmount
                    }
                    onChange={(
                      event,
                    ) =>
                      setMeasurementAmount(
                        event.target.value,
                      )
                    }
                    placeholder="Optional"
                  />
                </label>
              </div>

              <SprigPicker
                title="Measurement unit"
                emptySummary="Choose a unit if you measured it"
                options={
                  MEASUREMENT_UNIT_OPTIONS
                }
                selectedValues={
                  measurementUnit
                    ? [
                        measurementUnit,
                      ]
                    : []
                }
                isOpen={
                  isMeasurementPickerOpen
                }
                onToggleOpen={() =>
                  setIsMeasurementPickerOpen(
                    current =>
                      !current,
                  )
                }
                onToggleValue={
                  toggleMeasurementUnit
                }
              />

              {measurementUnit ===
                'other' && (
                <label>
                  Your measurement unit

                  <input
                    type="text"
                    value={
                      customMeasurementUnitLabel
                    }
                    onChange={(
                      event,
                    ) =>
                      setCustomMeasurementUnitLabel(
                        event.target.value,
                      )
                    }
                    placeholder="Tray, bowl, punnet..."
                  />
                </label>
              )}
            </section>


            {/* =======================================
                OUTCOME
            ======================================= */}

            <section className="sprig-form-section">
              <SprigPicker
                title="What happens to the plant now?"
                emptySummary="Choose only if it helps tell the story"
                options={
                  PLANT_OUTCOME_OPTIONS
                }
                selectedValues={
                  plantOutcome
                    ? [
                        plantOutcome,
                      ]
                    : []
                }
                isOpen={
                  isPlantOutcomePickerOpen
                }
                onToggleOpen={() =>
                  setIsPlantOutcomePickerOpen(
                    current =>
                      !current,
                  )
                }
                onToggleValue={
                  togglePlantOutcome
                }
              />

              {plantOutcome ===
                'other' && (
                <label>
                  What happens next?

                  <input
                    type="text"
                    value={
                      customPlantOutcomeLabel
                    }
                    onChange={(
                      event,
                    ) =>
                      setCustomPlantOutcomeLabel(
                        event.target.value,
                      )
                    }
                    placeholder="Describe it in your own words"
                  />
                </label>
              )}
            </section>


            {/* =======================================
                QUALITY
            ======================================= */}

            <section className="sprig-form-section">
              <SprigPicker
                title="How was the harvest?"
                emptySummary="Leave unrated or choose a quality"
                options={
                  QUALITY_OPTIONS
                }
                selectedValues={
                  quality
                    ? [
                        quality,
                      ]
                    : []
                }
                isOpen={
                  isQualityPickerOpen
                }
                onToggleOpen={() =>
                  setIsQualityPickerOpen(
                    current =>
                      !current,
                  )
                }
                onToggleValue={
                  toggleQuality
                }
              />
            </section>


            {/* =======================================
                NOTES
            ======================================= */}

            <section className="sprig-form-section growing-setup-details">
              <label>
                Notes to the harvest

                <textarea
                  rows={
                    5
                  }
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
                  placeholder="Size, flavour, condition, anything surprising, what future you would like to remember..."
                />
              </label>
            </section>


            {/* =======================================
                PHOTOGRAPHS
            ======================================= */}

            </>}

            <SprigPhotoPicker
              photoUrls={
                photoUrls
              }

              onChange={
                setPhotoUrls
              }

              photoMetadata={
                photoMetadata
              }

              onPhotoMetadataChange={
                setPhotoMetadata
              }

              showPhotoContext={!isQuick}

              defaultNewPhotosToToday={
                true
              }

              title={isQuick ? "Photo (optional)" : "Harvest photographs"}

              helperText={isQuick ? '' : "Add photographs naturally. Sprig already knows the Harvest, its Plant Stories and its date. Any extra photograph details are optional."}

              addButtonText={isQuick ? "Add a photo" : "Add harvest photographs"}

              photoAltPrefix="Harvest photograph"

              photoDateLabel="When was this photograph taken?"

              photoDateHelperText="This begins with today for new photographs. Change it if the photograph was taken on another day."

              maxPhotos={
                12
              }
            />


            {/* =======================================
                ACTIONS
            ======================================= */}

            <div className="form-actions">
              <button
                type="button"
                className="secondary-button"
                disabled={
                  isSubmitting
                }
                onClick={
                  onClose
                }
              >
                Leave it for now
              </button>

              <button
                type="submit"
                className="enter-button"
                disabled={
                  isSubmitting
                }
              >
                {isSubmitting
                  ? 'Saving…'
                  : isEditing
                    ? 'Save harvest changes'
                    : isQuick ? 'Save harvest' : 'Gather this harvest'}
              </button>
            </div>
          </form>
      </FormTemplate>
    </div>
  )
}
