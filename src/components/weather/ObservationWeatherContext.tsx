import type { GardenEvent, GardenWeatherReading, GrowingPlace, PlantStory } from '../../types'
import { formatWeatherDate } from '../../utils/recordDate'
import { weatherBeforeObservation } from '../../utils/weatherEvidence'
import { dailyWeatherReading, groupWeatherReadings } from '../../utils/weatherReadings'
import WeatherEvidenceLinks from './WeatherEvidenceLinks'
import WeatherRangeSummary from './WeatherRangeSummary'

export default function ObservationWeatherContext({ event, events, readings, plants, places, onOpenReading, onOpenEvent, includeAnyObservation }: {
  event: GardenEvent
  events: GardenEvent[]
  readings: GardenWeatherReading[]
  plants: PlantStory[]
  places: GrowingPlace[]
  onOpenReading: (id: string) => void
  onOpenEvent: (id: string) => void
  includeAnyObservation?: boolean
}) {
  const context = weatherBeforeObservation(event, events, readings, plants, includeAnyObservation)
  if (!context) return null
  const { range, readings: recentWeather, watering } = context
  const placeNames = new Map(places.map(place => [place.id, place.name]))
  const sources = Array.from(groupWeatherReadings(recentWeather), ([key, group]) => {
    const { sourceName, growingPlaceId, historicalEstimate } = group[0]
    const place = growingPlaceId ? placeNames.get(growingPlaceId) ?? 'Former Growing Place' : undefined
    return { key, label: place ? `${sourceName} · ${place}` : sourceName, estimated: Boolean(historicalEstimate),
      days: group.map(dailyWeatherReading) }
  })

  return <details className="garden-weather-context">
    <summary>Weather and watering before this observation</summary>
    <p>{formatWeatherDate(range.from)} to {formatWeatherDate(range.to)} · Seven days before the observation</p>
    <WeatherRangeSummary sources={sources} range={range} onOpen={onOpenReading} />
    <WeatherEvidenceLinks readings={recentWeather} places={places} title="Saved weather readings" onOpen={onOpenReading}
      empty="No saved weather readings match these dates and places." />
    <strong>Watering logged</strong>
    {watering.length ? <ul>{watering.map(entry => <li key={entry.id}>
      <button type="button" className="text-button" onClick={() => onOpenEvent(entry.id)}>
        {formatWeatherDate(entry.date.slice(0, 10))} · {entry.title}
      </button>
    </li>)}</ul> : <p>No matching watering entries were logged.</p>}
  </details>
}
