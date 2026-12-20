import { useState } from 'react'
import type { GrowingPlace } from '../../types'
import PlaceConditions from './PlaceConditions'
import PlantingCapacity from './PlantingCapacity'
import type { LocalWeatherForecast } from '../../utils/localWeatherForecast'
import {
  directSunLabels, growingSources, plantingCategory, pollinatorGuideSource, volumeGuideSource, type PlantingEntry, type PlantingGoal, type PlaceAnswers, type PlantingPlace, type recommendPlanting,
} from '../../utils/placePlanting'

export type PlantingChoice = NonNullable<ReturnType<typeof recommendPlanting>>

export default function PlacePlantingAdvice({
  spot, choices, checkTiming = [], unsuitableSearch = [], unassessedSearch = [], varietyCount, onOpenReference, varietyLabel, answers, goal, onGoal, onDifferent, onAnswers, onSavePlace, onPlan, onChoose, onMore, totalChoices, assessedCount, notAssessedCount, seasonalLabel, onIncludeLater, forecast, following, onFollow, onExplore,
}: {
  spot: PlantingPlace
  choices: PlantingChoice[]
  checkTiming?: PlantingChoice[]
  unsuitableSearch?: PlantingChoice[]
  unassessedSearch?: PlantingEntry[]
  varietyCount?: (entry: PlantingEntry) => number
  varietyLabel?: (entry: PlantingEntry) => string | undefined
  onOpenReference?: (entry: PlantingEntry) => void
  goal: PlantingGoal
  onGoal: (goal: PlantingGoal) => void
  onDifferent: () => void
  answers: PlaceAnswers
  onAnswers: (answers: PlaceAnswers) => void
  onSavePlace: (place: GrowingPlace) => Promise<boolean>
  onPlan: (choice: PlantingChoice) => void
  onChoose: (choice: PlantingChoice) => void
  onMore: () => void
  totalChoices: number
  assessedCount: number
  notAssessedCount: number
  seasonalLabel?: string
  onIncludeLater: () => void
  forecast?: LocalWeatherForecast | null
  following: boolean
  onFollow: () => void
  onExplore: () => void
}) {
  const [timingLimit, setTimingLimit] = useState(6)
  const forecastDays = forecast?.days ?? []
  const cold = forecastDays.some(day => day.min !== undefined && day.min <= 2)
  const heat = forecastDays.some(day => day.max !== undefined && day.max >= 35)
  return <section className="field-crop" aria-label="Place planting advice">
    <h3 id="place-planting-title" tabIndex={-1}>{following ? `What could go in ${spot.place.name} next?` : `What can I plant in ${spot.place.name}?`}</h3>
    {following && <p>Plan for after the current planting has finished and the space is free. Choose the month you expect to have room.</p>}
    {spot.large && <p>Use the shortlist for a patch or row with matching conditions. Sun, drainage and shelter can vary across this place.</p>}
    <button type="button" className="field-button" onClick={onFollow}>
      {following ? 'See what can grow here now' : 'Plan what goes here next'}
    </button>
    <PlaceConditions key={spot.place.id} spot={spot} answers={answers} onAnswers={onAnswers} onSave={onSavePlace} />
    <p><strong>Recorded here:</strong> {[
      spot.place.plantingConditions?.directSun ? directSunLabels[spot.place.plantingConditions.directSun] : spot.place.sunlight?.replaceAll('-', ' '),
      spot.place.plantingConditions?.directSunHours && `about ${spot.place.plantingConditions.directSunHours} h direct sun`, spot.place.aspect && `${spot.place.aspect.replaceAll('-', ' ')} aspect`,
      spot.place.shelter && spot.place.shelter !== 'not-sure' && spot.place.shelter.replaceAll('-', ' '),
      spot.setup?.name,
      spot.usingAreaContainers
        ? spot.savedDrainage && 'pot or bag drainage: ' + spot.savedDrainage.replaceAll('-', ' ')
        : spot.savedDrainage?.replaceAll('-', ' '),
      spot.water && `${spot.water} water access`,
    ].filter(Boolean).join(' · ') || 'No growing conditions saved yet.'}</p>
    <p>{spot.occupied.length ? `Plants recorded as growing here: ${spot.occupied.map(story => story.displayName || story.plantName).join(', ')}.` :
      'There are no current plants recorded here. Check what’s actually in the space.'}</p>
    {spot.previous.length > 0 && <p><strong>Garden history:</strong> {spot.previous.slice(0, 4).map(story => story.displayName || story.plantName).join(', ')} previously recorded at this place.</p>}
    {forecastDays.length > 0 && <p><strong>Regional forecast:</strong> {cold ? 'A cold night is possible. Delay planting out frost-sensitive seedlings or provide suitable protection. ' : ''}
      {heat ? 'Hot days are possible. Check water and shade and consider delaying transplanting. ' : ''}
      {!cold && !heat ? 'Check the forecast again before planting out. ' : ''}Conditions in this spot may differ.</p>}
    <details className="field-planting-context">
      <summary>How Sprig chose these suggestions</summary>
      {spot.usingAreaContainers ? <p><strong>Advice for pots and grow bags here.</strong> Sprig uses this spot’s light and shelter, and the container details if you enter them. The lawn or ground’s drainage isn’t used.</p> :
        spot.containerSurface ? <p>These suggestions are for containers on this surface. Open a specific pot to use its size, drainage and conditions.</p> :
        spot.canChooseGrowingMode && !spot.growingMode && <p>By default this list considers planting in the ground or a bed. Choose pots or grow bags above if that’s how you grow here.</p>}
      {(spot.usingAreaContainers || spot.growingMode === 'both') && <p>Past records for the area don’t always say whether plants were grown in containers or in the ground.</p>}
      {spot.parent && (spot.inheritedLight || spot.inheritedShelter) && <p>
        Using {spot.inheritedLight && spot.inheritedShelter ? 'light and shelter' : spot.inheritedLight ? 'light' : 'shelter'} recorded for {spot.parent.name}. Update this container if its conditions differ.
      </p>}
      {notAssessedCount > 0 && <p>
        Sprig assessed {assessedCount} {assessedCount === 1 ? 'plant' : 'plants'} for this spot.
        {' '}{notAssessedCount} {notAssessedCount === 1 ? 'other plant is' : 'other plants are'} in the matching encyclopaedia groups.
        Sprig doesn't yet have enough growing information to assess {notAssessedCount === 1 ? 'it' : 'them'} for this spot.
      </p>}
      {choices.length > 0 && <p>These suggestions use the conditions you’ve entered and published growing guidance. They are not a prediction of how the crop will do.</p>}
    </details>
    <header className="field-planting-results-heading">
      <h4>{seasonalLabel ? `Planting suggestions · ${seasonalLabel}` : 'Planting suggestions for this place'}</h4>
      <p role="status">Showing {choices.length} of {totalChoices} suggestions for {spot.place.name}.</p>
      <details className="field-planting-context">
        <summary>Show me another option</summary>
        <div className="field-controls">
          <label>What would you like instead?
            <select value={goal} onChange={event => onGoal(event.target.value as PlantingGoal)}>
              <option value="">Any suitable plant</option><option value="edible">Something edible</option>
              <option value="pollinators">Flowers for pollinators</option><option value="less-watering">Easier to look after: lower water needs once established</option>
            </select>
          </label>
          <button type="button" className="field-button" onClick={onDifferent} disabled={totalChoices <= 3}>Try a different set</button>
        </div>
        {goal === 'pollinators' && <p>Limited to plants with a known pollinator benefit in Sprig’s guide. <a href={pollinatorGuideSource} target="_blank" rel="noreferrer">Pollinator planting source</a></p>}
      </details>
    </header>
    {choices.length === 0 && <p>{!following && spot.room === 'occupied' ? 'Wait until room opens up, or use another spot to start a plant.' :
      assessedCount === 0 && notAssessedCount > 0
        ? 'No place-specific assessment is available for the plants in this filter. Check the regional catalogue below.'
        : goal ? 'No assessed matches for that preference here. Try another option without changing the place.' : checkTiming.length ? 'Nothing with a confirmed window in this list. See the options below and check their timing before planting.' :
          'No assessed matches for the current light, season and filters. Check which part of this place gets direct sun, or change the month to see what could fit later.'}</p>}
    {choices.map(choice => <article key={choice.entry.name} className="field-planting-card">
      <header className="field-planting-card-heading">
        <h5>{choice.entry.name}</h5>
        <span>{plantingCategory(choice.entry)}</span>
      </header>
      <div className="field-planting-card-body">
        {varietyLabel?.(choice.entry) && <p><strong>{varietyLabel(choice.entry)}</strong> matches this plant group. The fit and dates below are for {choice.entry.name.toLowerCase()} in general.</p>}
        <p><strong>Place fit:</strong> {choice.fit}.</p>
        <p><strong>When:</strong> {choice.timing}</p>
        <p><strong>Why here:</strong> {choice.reasons[0] ?? 'There isn’t enough recorded about this spot to confirm a good fit yet.'}</p>
        {choice.checks[0] && <p><strong>Check first:</strong> {choice.checks[0]}</p>}
        {spot.container && (answers.browseVolumes || spot.volumes.length > 0) && <p><strong>Pot size:</strong>{' '}
          {choice.minimumContainerLitres ? 'About ' + choice.minimumContainerLitres + ' L is a general starting point. Check soil depth and variety.' : 'Check the plant label for this variety’s container size.'}</p>}
        <PlantingCapacity key={spot.place.id + ':' + spot.containerSurface} entry={choice.entry}
          place={spot.place} usingAreaContainers={spot.containerSurface}
          areaM2={spot.bedAreaM2} freeBed={following ? 'all' : answers.freeBed} recordedOccupied={!following && spot.occupied.length > 0}
          freeLengthCm={following ? undefined : answers.freeLengthCm} freeWidthCm={following ? undefined : answers.freeWidthCm} />
        <p><strong>Your garden records:</strong> {choice.evidence.summary}</p>
        {(choice.reasons.length > 1 || choice.checks.length > 1 || choice.evidence.details.length > 0) && <details>
          <summary>More about {choice.entry.name}</summary>
          {choice.reasons.slice(1).map((reason, index) => <p key={index}>{reason}</p>)}
          {choice.checks.slice(1).map((check, index) => <p key={index}><strong>Check:</strong> {check}</p>)}
          {choice.evidence.details.length > 0 && <p><strong>What the records tell us:</strong> {choice.evidence.details.join(' ')}</p>}
        </details>}
        {choice.source && <a href={choice.source} target="_blank" rel="noreferrer">{choice.entry.name} growing guidance</a>}
        <div className="field-actions">
          <button className="field-button" type="button" onClick={() => onChoose(choice)}>See {choice.entry.name} guide{Boolean(varietyCount?.(choice.entry)) && ' and varieties'}</button>
          <button className="field-button" type="button" onClick={() => onPlan(choice)}>
            {choice.window.length && !choice.inWindow ? 'Plan for later' : `Plan: ${choice.action}`}
          </button>
        </div>
      </div>
    </article>
    )}
    {checkTiming.length > 0 && <section className="field-planting-results-heading" aria-label="Check planting timing">
      <h4>Could suit here. Check when to plant</h4>
      <p>These fit the spot on the information supplied, but may need a different month or a check of the plant label. They aren't a recommendation to plant today.</p>
      {checkTiming.slice(0, timingLimit).map(choice => <article key={choice.entry.name} className="field-planting-card">
        <header className="field-planting-card-heading"><h5>{choice.entry.name}</h5><span>{plantingCategory(choice.entry)}</span></header>
        <div className="field-planting-card-body">
          {varietyLabel?.(choice.entry) && <p><strong>{varietyLabel(choice.entry)}</strong> matches this plant group. The fit below is for {choice.entry.name.toLowerCase()} in general.</p>}
          <p><strong>Place fit:</strong> {choice.fit}. {choice.reasons[0]}</p>
          <p><strong>When:</strong> {choice.timing}</p>
          {choice.checks.map(check => <p key={check}><strong>Check:</strong> {check}</p>)}
          {choice.source && <a href={choice.source} target="_blank" rel="noreferrer">{choice.entry.name} growing guidance</a>}
          <div className="field-actions">
            <button className="field-button" type="button" onClick={() => onChoose(choice)}>See {choice.entry.name} guide{Boolean(varietyCount?.(choice.entry)) && ' and varieties'}</button>
            <button className="field-button" type="button" onClick={() => onPlan(choice)}>{choice.window.length ? 'Plan for later' : 'Choose a date to plan'}</button>
          </div>
        </div>
      </article>)}
      {checkTiming.length > timingLimit && <button className="field-button" type="button" onClick={() => setTimingLimit(value => value + 6)}>Show more plants to check</button>}
    </section>}
    {unsuitableSearch.length > 0 && <details className="field-planting-context" open>
      <summary>Poor fit with the conditions entered</summary>
      <ul>{unsuitableSearch.slice(0, 12).map(choice => <li key={choice.entry.name}>
        <strong>{choice.entry.name}:</strong> {choice.checks.join(' ')}
      </li>)}</ul>
    </details>}
    {unassessedSearch.length > 0 && <details className="field-planting-context" open>
      <summary>Not assessed for this spot yet</summary>
      <p>Sprig knows these names, but doesn't have enough growing guidance to say whether they suit this spot.</p>
      {unassessedSearch.slice(0, 12).map(entry => <button className="field-button" key={entry.name} type="button" onClick={() => onOpenReference?.(entry)}>Open {entry.name} reference</button>)}
    </details>}
    <div className="field-actions">
      {choices.length < totalChoices && <button type="button" className="field-button" onClick={onMore}>
        Show {Math.min(6, totalChoices - choices.length)} more suggestions
      </button>}
      {seasonalLabel && <button type="button" className="field-button" onClick={onIncludeLater}>Include plants for other months</button>}
      <button type="button" className="field-button" onClick={onExplore}>Explore with Ask Sprig</button>
    </div>
    <details><summary>Sources and assumptions</summary>
      <p>Sprig ranks plants with published growing guidance. Missing details stay uncertain. A map marker or a harvest record doesn’t establish current conditions or available space.</p>
      {spot.place.notes && <p><strong>Your place notes:</strong> {spot.place.notes}</p>}
      <ul>{spot.container && <li><a href={volumeGuideSource} target="_blank" rel="noreferrer">Wisconsin Extension container volume guidance</a></li>}<li><a href={growingSources.containers} target="_blank" rel="noreferrer">RHS container growing</a></li>
        <li><a href={growingSources.spacing} target="_blank" rel="noreferrer">RHS siting and spacing</a></li>
        <li><a href={growingSources.native} target="_blank" rel="noreferrer">Native daisy growing conditions</a></li></ul>
    </details>
  </section>
}
