import { useState } from 'react'
import type { GrowingPlace } from '../../types'
import PlaceGrowingMethod from './PlaceGrowingMethod'
import { containerLitresBands, directSunLabels, type PlaceAnswers, type PlantingPlace } from '../../utils/placePlanting'

export default function PlaceConditions({ spot, answers, onAnswers, onSave }: {
  spot: PlantingPlace
  answers: PlaceAnswers
  onAnswers: (answers: PlaceAnswers) => void
  onSave: (place: GrowingPlace) => Promise<boolean>
}) {
  const [showAll, setShowAll] = useState(false)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const { place } = spot
  const saved = place.plantingConditions
  const lastMove = place.physicalMoves?.slice().reverse().sort((a, b) => b.date.localeCompare(a.date))[0]
  const reviewMove = lastMove && lastMove.id !== saved?.reviewedMoveId
  const changed = Boolean(
    (spot.canChooseGrowingMode && answers.growingMode !== undefined && spot.growingMode !== saved?.growingMode) ||
    (answers.sunlight && answers.sunlight !== place.sunlight) ||
    (answers.directSunHours !== undefined && (answers.directSunHours === '' ? undefined : answers.directSunHours) !== saved?.directSunHours) ||
    (answers.directSun !== undefined && (answers.directSun || undefined) !== saved?.directSun) ||
    (answers.space && answers.space !== spot.savedSpace) ||
    (answers.drainage && answers.drainage !== spot.savedDrainage) ||
    (answers.shelter && answers.shelter !== place.shelter) ||
    (!spot.container && answers.bedAreaM2 !== undefined && (answers.bedAreaM2 || undefined) !== saved?.plantableAreaM2),
  )

  function update(next: PlaceAnswers) {
    setNotice('')
    onAnswers({ ...answers, ...next })
  }

  async function save() {
    setSaving(true)
    setNotice('')
    try {
      const completed = await onSave({
        ...place,
        sunlight: spot.recordedLight,
        shelter: spot.ownShelter,
        plantingConditions: {
          ...saved,
          ...(spot.canChooseGrowingMode ? { growingMode: spot.growingMode } : {}),
          ...(spot.usingAreaContainers
            ? { containerSpace: spot.space, containerDrainage: spot.drainage }
            : { space: spot.space, drainage: spot.drainage }),
          ...(!spot.container && answers.bedAreaM2 !== undefined ? { plantableAreaM2: answers.bedAreaM2 || undefined } : {}),
          directSun: spot.ownSun,
          directSunHours: typeof spot.ownHours === 'number' ? spot.ownHours : undefined,
          reviewedMoveId: showAll && reviewMove ? lastMove.id : saved?.reviewedMoveId,
        },
        updatedAt: new Date().toISOString(),
      })
      setNotice(completed ? `Conditions saved for ${place.name}.` : 'The conditions could not be saved. Please try again.')
    } catch {
      setNotice('The conditions could not be saved. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return <div className="field-history">
    {reviewMove && <p>Moved to {lastMove.location}. Has its light or shelter changed?</p>}
    <button type="button" className="field-button" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
      {showAll ? 'Hide place conditions' : reviewMove ? 'Check conditions after the move' : 'Light, including morning or afternoon sun, and other conditions'}
    </button>
    <fieldset className="field-condition-inputs" disabled={saving}>
      <div className="field-controls">
        {spot.canChooseGrowingMode && <PlaceGrowingMethod value={spot.growingMode} onChange={value => {
          setShowAll(true)
          update({ growingMode:value, adviceMode:undefined, space:undefined, drainage:undefined, room:undefined })
        }} />}
        {spot.growingMode === 'both' && <div className="field-actions" role="group" aria-label="Which planting advice do you want?">
          <button className="field-button" type="button" aria-pressed={!spot.usingAreaContainers}
            onClick={() => update({ adviceMode:'ground', space:undefined, drainage:undefined, room:undefined })}>Beds or ground</button>
          <button className="field-button" type="button" aria-pressed={spot.usingAreaContainers}
            onClick={() => update({ adviceMode:'containers', space:undefined, drainage:undefined, room:undefined })}>Pots or grow bags</button>
        </div>}

        {(showAll || spot.question === 'sunlight' || answers.sunlight) && <label>How much direct light does this spot get?
          <select value={spot.recordedLight ?? ''} onChange={event => update({ sunlight: (event.target.value || undefined) as PlaceAnswers['sunlight'] })}>
            <option value="">{place.sunlight ? 'Use saved light' : 'I’m not sure yet'}</option>
            <option value="full-sun">Full sun</option><option value="mostly-sun">Mostly sun</option>
            <option value="part-sun">Part sun</option><option value="dappled-light">Dappled light</option>
            <option value="mostly-shade">Mostly shade</option><option value="deep-shade">Deep shade</option>
            <option value="mixed">{spot.usingAreaContainers ? 'Varies by container' : 'Varies by patch'}</option>
          </select>
        </label>}
        {showAll && <label>When does it get direct sun?
          <select value={spot.ownSun ?? ''} onChange={event => update({ directSun: event.target.value as PlaceAnswers['directSun'], ...(event.target.value === 'none' ? { directSunHours: '' } : {}) })}>
            <option value="">Not recorded</option>
            {Object.entries(directSunLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>}
        {showAll && spot.ownSun !== 'none' && <label>Hours of direct sun (optional)
          <select value={spot.ownHours ?? ''} onChange={event => update({
            directSunHours: event.target.value ? Number(event.target.value) : '',
          })}>
            <option value="">Not sure</option>
            {Array.from({ length: 16 }, (_, index) => index + 1).map(hours => <option key={hours} value={hours}>{hours} {hours === 1 ? 'hour' : 'hours'}</option>)}
          </select>
        </label>}
        {!spot.container && <label>How much of this bed or patch is free to plant?
          <select value={answers.freeBed ?? ''} onChange={event => update({ freeBed: (event.target.value || undefined) as PlaceAnswers['freeBed'] })}>
            <option value="">Not sure yet</option><option value="all">All of it</option><option value="half">About half</option>
            <option value="patch">A small patch or scattered gaps</option><option value="none">None right now</option>
          </select>
        </label>}
        {(showAll && !spot.container || answers.space) && <label>{spot.usingAreaContainers ? 'How much space is in a typical pot or bag?' : 'How much growing space is there?'}
          <select value={spot.space ?? ''} onChange={event => update({ space: (event.target.value || undefined) as PlaceAnswers['space'] })}>
            <option value="">{spot.savedSpace ? 'Use saved space' : 'I’m not sure yet'}</option>
            <option value="compact">Small space</option><option value="roomy">Roomy space</option><option value="mixed">Varies by patch</option>
          </select>
        </label>}
        {showAll && <>
          <label>{spot.usingAreaContainers ? 'How do the pots or grow bags drain?' : 'After you water, how does it drain?'}
            <select value={spot.drainage ?? ''} onChange={event => update({ drainage: (event.target.value || undefined) as PlaceAnswers['drainage'] })}>
              <option value="">{spot.savedDrainage ? 'Use saved drainage' : 'I’m not sure yet'}</option>
              <option value="free-draining">Drains freely</option><option value="stays-wet">Stays wet</option>
            </select>
          </label>
          <label>How sheltered is it?
            <select value={spot.ownShelter ?? ''} onChange={event => update({ shelter: (event.target.value || undefined) as PlaceAnswers['shelter'] })}>
              <option value="">{place.shelter ? 'Use saved shelter' : 'I’m not sure yet'}</option>
              <option value="very-exposed">Very exposed</option><option value="some-shelter">Some shelter</option>
              <option value="well-sheltered">Well sheltered</option><option value="fully-protected">Fully protected</option>
              <option value="changes-with-season">Changes with the season</option><option value="not-sure">Unknown shelter</option>
            </select>
          </label>
        </>}
      </div>
    </fieldset>
    {!spot.container && <details className="field-planting-context">
      <summary>Size of this bed or patch (optional)</summary>
      <p>For a wonky bed, use square metres instead of its overall length × width. Leave out paths and other unplantable sections.</p>
      <div className="field-controls">
        <label>Approximate plantable area (m²)<input type="number" min=".01" step="any"
          value={spot.bedAreaM2 ?? ''} onChange={event => update({ bedAreaM2: event.target.valueAsNumber > 0 ? event.target.valueAsNumber : '' })} /></label>
        <label>Usable length of one free patch (cm)<input type="number" min="1" step="any"
          value={answers.freeLengthCm ?? ''} onChange={event => update({ freeLengthCm: event.target.valueAsNumber > 0 ? event.target.valueAsNumber : undefined })} /></label>
        <label>Usable width of that free patch (cm)<input type="number" min="1" step="any"
          value={answers.freeWidthCm ?? ''} onChange={event => update({ freeWidthCm: event.target.valueAsNumber > 0 ? event.target.valueAsNumber : undefined })} /></label>
      </div>
      <p>Free patch measurements are for these suggestions only. Save the square metres to keep the bed size.</p>
    </details>}
    {spot.container && <details className="field-planting-context">
      <summary>Pot or grow bag sizes (optional)</summary>
      <p>Choose any sizes you have free, or enter litres for one pot. This helps with suitability, not how many plants fit.</p>
      <div className="field-actions">
        <button type="button" className="field-button" aria-pressed={Boolean(answers.browseVolumes)}
          onClick={() => update({ browseVolumes: true, containerLitres: undefined, containerVolumeBands: [] })}>Show all sizes</button>
        <button type="button" className="field-button" aria-pressed={!answers.browseVolumes && !answers.containerLitres && !answers.containerVolumeBands?.length}
          onClick={() => update({ browseVolumes: false, containerLitres: undefined, containerVolumeBands: [] })}>Not sure</button>
      </div>
      <fieldset className="field-condition-inputs" disabled={saving}>
        <legend>Sizes you can plant in</legend>
        <div className="field-controls">
          {containerLitresBands.map(band => <label className="field-check" key={band.id}>
            <input type="checkbox" checked={answers.containerVolumeBands?.includes(band.id) ?? false} onChange={event => {
              const bands = answers.containerVolumeBands ?? []
              update({ browseVolumes: false, containerLitres: undefined, containerVolumeBands: event.target.checked ? [...bands,band.id] : bands.filter(id => id !== band.id) })
            }} />{band.label}
          </label>)}
          <label>Exact litres for one pot<input type="number" min=".1" step="any" value={answers.containerLitres ?? ''}
            onChange={event => update({ browseVolumes: false, containerLitres: event.target.valueAsNumber > 0 ? event.target.valueAsNumber : undefined, containerVolumeBands: [] })} /></label>
        </div>
      </fieldset>
    </details>}
    {(changed || showAll && reviewMove || saving) && <div className="field-actions">
      <button type="button" className="field-button" disabled={saving} onClick={() => void save()}>
        {saving ? 'Saving…' : changed ? 'Save these conditions' : 'Confirm light and shelter'}
      </button>
      {changed && <button type="button" className="text-button" disabled={saving} onClick={() => {
        onAnswers({ ...answers, growingMode: undefined, sunlight: undefined, directSun: undefined, directSunHours: undefined, space: undefined, drainage: undefined, shelter: undefined, bedAreaM2: undefined }); setNotice('Back to the saved conditions.')
      }}>Use saved conditions</button>}
    </div>}
    {changed && !saving && <p>Sprig’s suggestions use your answers now. Save them to use next time.</p>}
    {notice && <p role="status">{notice}</p>}
  </div>
}
