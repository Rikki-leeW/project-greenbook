import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react'

import { growingPlaceKinds, mapContainerKinds } from '../../data/gardenMap'
import { directSunLabels, hasGrowingMethodChoice } from '../../utils/placePlanting'
import FormTemplate from '../templates/FormTemplate'
import PlaceGrowingMethod from '../knowledge/PlaceGrowingMethod'


import SprigPhotoPicker from '../photos/SprigPhotoPicker'

import type {
  GardenAspect,
  GrowingPlace,
  GrowingPlaceKind,
  ShelterLevel,
  SprigPhotoMetadata,
  SunlightLevel,
} from '../../types'


interface AddGrowingPlaceFormProps {
  placeToEdit?: GrowingPlace

  onAddPlace: (
    place: GrowingPlace,
  ) => void

  onUpdatePlace?: (
    place: GrowingPlace,
  ) => void

  onClose: () => void
}


interface SelectOption<
  T extends string
> {
  value: T
  label: string
}


const PLACE_KIND_OPTIONS = growingPlaceKinds


const ASPECT_OPTIONS:
  SelectOption<GardenAspect>[] = [
    {
      value: 'north',
      label: 'North',
    },
    {
      value: 'north-east',
      label: 'North-East',
    },
    {
      value: 'east',
      label: 'East',
    },
    {
      value: 'south-east',
      label: 'South-East',
    },
    {
      value: 'south',
      label: 'South',
    },
    {
      value: 'south-west',
      label: 'South-West',
    },
    {
      value: 'west',
      label: 'West',
    },
    {
      value: 'north-west',
      label: 'North-West',
    },
  ]


const SUNLIGHT_OPTIONS:
  SelectOption<SunlightLevel>[] = [
    {
      value: 'full-sun',
      label: 'Full Sun',
    },
    {
      value: 'mostly-sun',
      label: 'Mostly Sun',
    },
    {
      value: 'part-sun',
      label: 'Part Sun',
    },
    {
      value: 'dappled-light',
      label: 'Dappled Light',
    },
    {
      value: 'mostly-shade',
      label: 'Mostly Shade',
    },
    {
      value: 'deep-shade',
      label: 'Deep Shade',
    },
    { value: 'mixed', label: 'Varies by patch' },
  ]


const SHELTER_OPTIONS:
  SelectOption<ShelterLevel>[] = [
    {
      value: 'very-exposed',
      label: 'Very Exposed',
    },
    {
      value: 'some-shelter',
      label: 'Some Shelter',
    },
    {
      value: 'well-sheltered',
      label: 'Well Sheltered',
    },
    {
      value: 'fully-protected',
      label: 'Fully Protected',
    },
    {
      value: 'changes-with-season',
      label: 'Changes With Season',
    },
    {
      value: 'not-sure',
      label: 'Not Sure',
    },
  ]


function createGrowingPlaceId(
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


  return `${
    safeName ||
    'growing-place'
  }-${Date.now()}`
}


export default function AddGrowingPlaceForm({
  placeToEdit,
  onAddPlace,
  onUpdatePlace,
  onClose,
}: AddGrowingPlaceFormProps) {

  const formRef =
    useRef<HTMLFormElement>(
      null,
    )


  const isEditing =
    Boolean(
      placeToEdit,
    )


  const [
    name,
    setName,
  ] =
    useState(
      placeToEdit?.name ??
      '',
    )


  const [
    kind,
    setKind,
  ] =
    useState<GrowingPlaceKind>(
      placeToEdit?.kind ??
      'garden-area',
    )


  const [
    customKindLabel,
    setCustomKindLabel,
  ] =
    useState(
      placeToEdit
        ?.customKindLabel ??
      '',
    )


  const [
    aspect,
    setAspect,
  ] =
    useState<
      GardenAspect |
      ''
    >(
      placeToEdit?.aspect ??
      '',
    )


  const [
    sunlight,
    setSunlight,
  ] =
    useState<
      SunlightLevel |
      ''
    >(
      placeToEdit?.sunlight ??
      '',
    )


  const [
    shelter,
    setShelter,
  ] =
    useState<
      ShelterLevel |
      ''
    >(
      placeToEdit?.shelter ??
      '',
    )


  const [plantingConditions, setPlantingConditions] = useState<NonNullable<GrowingPlace['plantingConditions']>>(
    placeToEdit?.plantingConditions ?? {},
  )
  const [measurements, setMeasurements] = useState<NonNullable<GrowingPlace['mapDimensionsCm']>>(
    placeToEdit?.mapDimensionsCm ?? {},
  )
  const [
    notes,
    setNotes,
  ] =
    useState(
      placeToEdit?.notes ??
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
      placeToEdit?.photoUrls ??
      [],
    )


  const [
    photoMetadata,
    setPhotoMetadata,
  ] =
    useState<
      Array<
        SprigPhotoMetadata |
        undefined
      >
    >(
      placeToEdit
        ?.photoMetadata ??
      [],
    )


  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      if (formRef.current) {
        formRef.current.scrollTop = 0
      }
    })

    return () => window.cancelAnimationFrame(frame)
  }, [])


  function handleSubmit(
    event:
      FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()


    const trimmedName =
      name.trim()


    if (
      !trimmedName
    ) {
      return
    }


    const now =
      new Date()
        .toISOString()


    const mapDimensionsCm = Object.values(measurements).some(value => value !== undefined) ? measurements : undefined

    if (
      placeToEdit
    ) {
      const updatedPlace:
        GrowingPlace = {
          ...placeToEdit,
          plantingConditions,
          mapDimensionsCm,

          name:
            trimmedName,

          kind,

          customKindLabel:
            kind ===
              'other'
              ? (
                  customKindLabel
                    .trim() ||
                  undefined
                )
              : undefined,

          aspect:
            aspect ||
            undefined,

          sunlight:
            sunlight ||
            undefined,

          shelter:
            shelter ||
            undefined,

          notes:
            notes.trim() ||
            undefined,

          photoUrls,

          photoMetadata,

          updatedAt:
            now,
        }


      onUpdatePlace?.(
        updatedPlace,
      )

      return
    }


    const newPlace:
      GrowingPlace = {
        plantingConditions,
        mapDimensionsCm,
        id:
          createGrowingPlaceId(
            trimmedName,
          ),

        name:
          trimmedName,

        kind,

        customKindLabel:
          kind ===
            'other'
            ? (
                customKindLabel
                  .trim() ||
                undefined
              )
            : undefined,

        aspect:
          aspect ||
          undefined,

        sunlight:
          sunlight ||
          undefined,

        shelter:
          shelter ||
          undefined,

        notes:
          notes.trim() ||
          undefined,

        photoUrls,

        photoMetadata,

        createdAt:
          now,
      }


    onAddPlace(
      newPlace,
    )
  }


  return (
    <div
      className="form-backdrop"
      role="presentation"
    >
      <FormTemplate ariaLabelledBy="add-growing-place-title" onClose={onClose}>

          <div className="form-heading">
            <div>
              <p className="section-label">
                Growing · Where
              </p>

              <h2 id="add-growing-place-title">
                {
                  isEditing
                    ? 'Edit Growing Place'
                    : 'Add a Growing Place'
                }
              </h2>

              <p className="form-whisper">
                A Growing Place remembers
                where something physically
                grows.
              </p>
            </div>


            <button
              type="button"
              className="close-button"
              onClick={
                onClose
              }
              aria-label="Close"
            >
              ×
            </button>
          </div>


          <form
            ref={
              formRef
            }
            className="add-plant-form"
            onSubmit={
              handleSubmit
            }
          >

            <label>
              What do you call this place?

              <input
                type="text"
                value={
                  name
                }
                onChange={
                  event =>
                    setName(
                      event.target.value,
                    )
                }
                placeholder="Top Garden, west wall, greenhouse..."
                required
              />
            </label>


            <label>
              What kind of place is it?

              <select
                value={
                  kind
                }
                onChange={
                  event =>
                    setKind(
                      event.target.value as GrowingPlaceKind,
                    )
                }
              >
                {PLACE_KIND_OPTIONS.map(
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
            </label>


            {hasGrowingMethodChoice(kind) && <PlaceGrowingMethod
              value={plantingConditions.growingMode}
              onChange={value => setPlantingConditions({ ...plantingConditions, growingMode: value || undefined })}
            />}

            {kind ===
              'other' && (
              <label>
                What do you call this kind of place?

                <input
                  type="text"
                  value={
                    customKindLabel
                  }
                  onChange={
                    event =>
                      setCustomKindLabel(
                        event.target.value,
                      )
                  }
                  placeholder="Your own place type"
                />
              </label>
            )}


            <div>
              <p className="section-label">
                Conditions
              </p>

              <p className="form-whisper">
                Optional. Add what is useful
                now and change it whenever
                the garden changes.
              </p>
            </div>


            <label>
              Aspect

              <select
                value={
                  aspect
                }
                onChange={
                  event =>
                    setAspect(
                      event.target.value as
                        | GardenAspect
                        | '',
                    )
                }
              >
                <option value="">
                  Not recorded
                </option>

                {ASPECT_OPTIONS.map(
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
            </label>


            <label>
              Sunlight

              <select
                value={
                  sunlight
                }
                onChange={
                  event =>
                    setSunlight(
                      event.target.value as
                        | SunlightLevel
                        | '',
                    )
                }
              >
                <option value="">
                  Not recorded
                </option>

                {SUNLIGHT_OPTIONS.map(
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
            </label>


            <label>When does it get direct sun?
              <select value={plantingConditions.directSun ?? ''} onChange={event => setPlantingConditions({
                ...plantingConditions, directSun: (event.target.value || undefined) as typeof plantingConditions.directSun,
                directSunHours: event.target.value === 'none' ? undefined : plantingConditions.directSunHours,
              })}>
                <option value="">Not recorded</option>
                {Object.entries(directSunLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>

            {plantingConditions.directSun !== 'none' && <label>Hours of direct sun (optional)
              <select value={plantingConditions.directSunHours ?? ''} onChange={event => setPlantingConditions({
                ...plantingConditions, directSunHours: event.target.value ? Number(event.target.value) : undefined,
              })}>
                <option value="">Not sure</option>
                {Array.from({ length: 16 }, (_, index) => index + 1).map(hours => <option key={hours} value={hours}>{hours} {hours === 1 ? 'hour' : 'hours'}</option>)}
              </select>
            </label>}

            <label>
              Shelter

              <select
                value={
                  shelter
                }
                onChange={
                  event =>
                    setShelter(
                      event.target.value as
                        | ShelterLevel
                        | '',
                    )
                }
              >
                <option value="">
                  Not recorded
                </option>

                {SHELTER_OPTIONS.map(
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
            </label>


            {(!hasGrowingMethodChoice(kind) || plantingConditions.growingMode !== 'containers') && <>
            <label>Planting space (optional)
              <select value={plantingConditions.space ?? ''} onChange={event => setPlantingConditions({
                ...plantingConditions, space: (event.target.value || undefined) as typeof plantingConditions.space,
              })}>
                <option value="">Unknown</option><option value="compact">Compact</option><option value="roomy">Roomy</option><option value="mixed">Varies by patch</option>
              </select>
            </label>
            <label>Drainage (optional)
              <select value={plantingConditions.drainage ?? ''} onChange={event => setPlantingConditions({
                ...plantingConditions, drainage: (event.target.value || undefined) as typeof plantingConditions.drainage,
              })}>
                <option value="">Unknown</option><option value="free-draining">Drains freely</option><option value="stays-wet">Stays wet</option>
              </select>
            </label>
            </>}
            {hasGrowingMethodChoice(kind) && (plantingConditions.growingMode === 'containers' || plantingConditions.growingMode === 'both') && <>
              <label>Typical pot or grow bag size (optional)
                <select value={plantingConditions.containerSpace ?? ''} onChange={event => setPlantingConditions({
                  ...plantingConditions, containerSpace: (event.target.value || undefined) as typeof plantingConditions.containerSpace,
                })}>
                  <option value="">I'm not sure yet</option><option value="compact">Small or shallow</option><option value="roomy">Roomy or deep</option><option value="mixed">Varies by container</option>
                </select>
              </label>
              <label>Pot or grow bag drainage (optional)
                <select value={plantingConditions.containerDrainage ?? ''} onChange={event => setPlantingConditions({
                  ...plantingConditions, containerDrainage: (event.target.value || undefined) as typeof plantingConditions.containerDrainage,
                })}>
                  <option value="">I'm not sure yet</option><option value="free-draining">Drains freely</option><option value="stays-wet">Stays wet</option>
                </select>
              </label>
            </>}
            <label>Water access (optional)
              <select value={plantingConditions.water ?? ''} onChange={event => setPlantingConditions({
                ...plantingConditions, water: (event.target.value || undefined) as typeof plantingConditions.water,
              })}>
                <option value="">Unknown</option><option value="regular">Regular water available</option><option value="limited">Limited water</option>
              </select>
            </label>
            <details>
              <summary>Actual planting size (optional)</summary>
              <p className="form-whisper">Measure the space you can plant in, not the drawing. For a round pot or bag, use the inside diameter rather than length and width.</p>
              <div className="form-row">
                {hasGrowingMethodChoice(kind) && plantingConditions.growingMode !== 'containers' &&
                  <label>Approximate plantable area (m²)
                    <input type="number" min="0.01" step="any" inputMode="decimal" value={plantingConditions.plantableAreaM2 ?? ''} onChange={event => {
                      const value = event.target.valueAsNumber
                      setPlantingConditions({ ...plantingConditions, plantableAreaM2: value > 0 ? value : undefined })
                    }} />
                    <small>For an irregular bed, enter this instead of the overall length and width.</small>
                  </label>}
                {(mapContainerKinds.has(kind) ? ['length', 'width', 'depth', 'diameter'] as const : ['length', 'width', 'depth'] as const)
                  .map(field => <label key={field}>{field === 'diameter' ? 'Inside diameter' : 'Usable ' + field} (cm)
                    <input type="number" min="0.1" step="any" inputMode="decimal" value={measurements[field] ?? ''} onChange={event => {
                      const raw = event.target.value
                      const value = raw ? Number(raw) : undefined
                      setMeasurements(current => ({ ...current, [field]: value !== undefined && Number.isFinite(value) && value > 0 ? value : undefined }))
                    }} />
                  </label>)}
              </div>
            </details>

            <label>
              Notes about this place

              <textarea
                value={
                  notes
                }
                onChange={
                  event =>
                    setNotes(
                      event.target.value,
                    )
                }
                placeholder="Heat reflection, afternoon shade, wind, seasonal changes..."
                rows={
                  5
                }
              />
            </label>


            {/* =======================================
                PHOTOGRAPHS
            ======================================= */}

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

              showPhotoContext

              title="Photographs"

              helperText="Keep photographs of this Growing Place here. You can optionally add what the photograph shows so Sprig can remember the place and its conditions more clearly later."

              addButtonText="Add photographs"

              photoAltPrefix="Growing Place photograph"
            />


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
                {
                  isEditing
                    ? 'Save changes'
                    : 'Add this place'
                }
              </button>
            </div>

          </form>
      </FormTemplate>
    </div>
  )
}
