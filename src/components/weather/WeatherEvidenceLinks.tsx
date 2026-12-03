import { useState } from 'react'
import type { GardenWeatherReading, GrowingPlace } from '../../types'
import { weatherReadingLabel } from '../../utils/weatherReadings'
import { weatherEvidenceSummary } from '../../utils/weatherEvidence'

interface Props {
  readings: readonly GardenWeatherReading[]
  places: readonly GrowingPlace[]
  title?: string
  onOpen?: (id: string) => void
  inline?: boolean
  empty?: string
}

export default function WeatherEvidenceLinks({ readings, places, title = 'Garden weather', onOpen, inline, empty }: Props) {
  const [more, setMore] = useState(0)
  const limit = (inline ? 3 : 7) + more
  if (!readings.length) return empty ? <div className="garden-weather-evidence"><strong>{title}</strong><p>{empty}</p></div> : null
  const ordered = [...readings].sort((a, b) => b.date.localeCompare(a.date) || a.sourceName.localeCompare(b.sourceName))
  const placeNames = new Map(places.map(place => [place.id, place.name]))

  const list = <>
    <ul>{ordered.slice(0, limit).map(reading => {
      const label = weatherReadingLabel(reading, reading.growingPlaceId
        ? placeNames.get(reading.growingPlaceId) ?? 'Former Growing Place' : undefined)
      return <li key={reading.id}>
        {onOpen ? <button type="button" className="text-button" onClick={() => onOpen(reading.id)}>{label}</button>
          : <strong>{label}</strong>}
        <p>{weatherEvidenceSummary(reading)}</p>
      </li>
    })}</ul>
    {ordered.length > limit && <button type="button" className="secondary-button" onClick={() => setMore(more + 14)}>
      Show more weather records
    </button>}
  </>
  if (inline) return <div className="garden-weather-evidence garden-weather-evidence--inline"><strong>{title}</strong>{list}</div>
  return <details className="garden-weather-evidence"><summary>{title} ({readings.length})</summary>{list}</details>
}
