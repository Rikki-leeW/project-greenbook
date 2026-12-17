import { useState } from 'react'
import type { GrowingPlace } from '../../types'
import { directSunLabels, type PlaceAnswers, type PlantingPlace } from '../../utils/placePlanting'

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
    (answers.sunlight && answers.sunlight !== place.sunlight) ||
    (answers.directSunHours !== undefined && (answers.directSunHours === '' ? undefined : answers.directSunHours) !== saved?.directSunHours) ||
    (answers.directSun !== undefined && (answers.directSun || undefined) !== saved?.directSun) ||
    (answers.space && answers.space !== saved?.space) ||
    (answers.drainage && answers.drainage !== saved?.drainage) ||
    (answers.shelter && answers.shelter !== place.shelter),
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
        shelter: spot.shelter,
        plantingConditions: {
          ...saved, space: spot.space, drainage: spot.drainage, directSun: spot.directSun,
          directSunHours: typeof spot.directSunHours === 'number' ? spot.directSunHours : undefined,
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
      {showAll ? 'Hide place conditions' : reviewMove ? 'Check conditions after the move' : 'Update place conditions'}
    </button>
    <fieldset className="field-condition-inputs" disabled={saving}>
      <div className="field-controls">
        {(showAll || spot.question === 'sunlight' || answers.sunlight) && <label>How much direct light does this spot get?
          <select value={spot.recordedLight ?? ''} onChange={event => update({ sunlight: (event.target.value || undefined) as PlaceAnswers['sunlight'] })}>
            <option value="">{place.sunlight ? 'Use saved light' : 'I’m not sure yet'}</option>
            <option value="full-sun">Full sun</option><option value="mostly-sun">Mostly sun</option>
            <option value="part-sun">Part sun</option><option value="dappled-light">Dappled light</option>
            <option value="mostly-shade">Mostly shade</option><option value="deep-shade">Deep shade</option>
            <option value="mixed">Varies by patch</option>
          </select>
        </label>}
        {showAll && <label>When does it get direct sun?
          <select value={spot.directSun ?? ''} onChange={event => update({ directSun: event.target.value as PlaceAnswers['directSun'], ...(event.target.value === 'none' ? { directSunHours: '' } : {}) })}>
            <option value="">Not recorded</option>
            {Object.entries(directSunLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>}
        {showAll && spot.directSun !== 'none' && <label>Hours of direct sun (optional)
          <select value={spot.directSunHours ?? ''} onChange={event => update({
            directSunHours: event.target.value ? Number(event.target.value) : '',
          })}>
            <option value="">Not sure</option>
            {Array.from({ length: 16 }, (_, index) => index + 1).map(hours => <option key={hours} value={hours}>{hours} {hours === 1 ? 'hour' : 'hours'}</option>)}
          </select>
        </label>}
        {(spot.question === 'room' || answers.room) && <label>Is there room to plant now?
          <select value={answers.room ?? ''} onChange={event => update({ room: (event.target.value || undefined) as PlaceAnswers['room'] })}>
            <option value="">I’m not sure yet</option><option value="available">Yes, there’s room</option><option value="occupied">The space is occupied</option>
          </select>
        </label>}
        {(showAll || spot.question === 'space' || answers.space) && <label>How much growing space is there?
          <select value={spot.space ?? ''} onChange={event => update({ space: (event.target.value || undefined) as PlaceAnswers['space'] })}>
            <option value="">{saved?.space ? 'Use saved space' : 'I’m not sure yet'}</option>
            <option value="compact">Small space</option><option value="roomy">Roomy space</option><option value="mixed">Varies by patch</option>
          </select>
        </label>}
        {showAll && <>
          <label>After you water, how does it drain?
            <select value={spot.drainage ?? ''} onChange={event => update({ drainage: (event.target.value || undefined) as PlaceAnswers['drainage'] })}>
              <option value="">{saved?.drainage ? 'Use saved drainage' : 'I’m not sure yet'}</option>
              <option value="free-draining">Drains freely</option><option value="stays-wet">Stays wet</option>
            </select>
          </label>
          <label>How sheltered is it?
            <select value={spot.shelter ?? ''} onChange={event => update({ shelter: (event.target.value || undefined) as PlaceAnswers['shelter'] })}>
              <option value="">{place.shelter ? 'Use saved shelter' : 'I’m not sure yet'}</option>
              <option value="very-exposed">Very exposed</option><option value="some-shelter">Some shelter</option>
              <option value="well-sheltered">Well sheltered</option><option value="fully-protected">Fully protected</option>
              <option value="changes-with-season">Changes with the season</option><option value="not-sure">Unknown shelter</option>
            </select>
          </label>
        </>}
      </div>
    </fieldset>
    {(changed || showAll && reviewMove || saving) && <div className="field-actions">
      <button type="button" className="field-button" disabled={saving} onClick={() => void save()}>
        {saving ? 'Saving…' : changed ? 'Save these conditions' : 'Confirm light and shelter'}
      </button>
      {changed && <button type="button" className="text-button" disabled={saving} onClick={() => {
        onAnswers({ room: answers.room }); setNotice('Back to the saved conditions.')
      }}>Use saved conditions</button>}
    </div>}
    {changed && !saving && <p>Sprig’s suggestions use your answers now. Save them to use next time.</p>}
    {notice && <p role="status">{notice}</p>}
  </div>
}
