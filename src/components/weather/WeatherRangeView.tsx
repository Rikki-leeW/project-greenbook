import { useState } from 'react'
import type { FormEvent } from 'react'
import type { GardenWeatherLocation, GardenWeatherReading, GrowingPlace, HistoricalWeatherDay } from '../../types'
import useHistoricalWeather from '../../hooks/useHistoricalWeather'
import { HISTORICAL_WEATHER_MAX_DAYS, OPEN_METEO_HISTORICAL_SOURCE, shiftWeatherDate } from '../../utils/localWeatherForecast'
import { formatWeatherDate, isCalendarDate } from '../../utils/recordDate'
import { dailyWeatherReading, groupWeatherReadings, localWeatherDate } from '../../utils/weatherReadings'
import HistoricalWeatherAction from './HistoricalWeatherAction'
import WeatherEvidenceLinks from './WeatherEvidenceLinks'
import WeatherDateShortcuts from './WeatherDateShortcuts'
import type { WeatherDateShortcut, WeatherRange } from './WeatherDateShortcuts'
import WeatherRangeSummary from './WeatherRangeSummary'
import type { WeatherSummarySource } from './WeatherRangeSummary'

interface Props {
  label: string
  start: string
  end: string
  since?: WeatherDateShortcut
  readings: GardenWeatherReading[]
  places: GrowingPlace[]
  location?: GardenWeatherLocation
  onOpen?: (id: string) => void
  onSaveHistory?: (days: HistoricalWeatherDay[]) => number
  onSetLocation?: () => void
  onIncludeInReport?: (range: { from: string; to: string }) => void
}

export default function WeatherRangeView({
  label, start, end, since, readings, places, location, onOpen, onSaveHistory, onSetLocation, onIncludeInReport,
}: Props) {
  const [enabled, setEnabled] = useState(false)
  const [range, setRange] = useState({ from: start, to: end })
  const [formRevision, setFormRevision] = useState(0)
  const [saved, setSaved] = useState('')
  const yesterday = shiftWeatherDate(localWeatherDate(), -1)
  const archive = useHistoricalWeather(enabled ? location : undefined, range.from, range.to < yesterday ? range.to : yesterday)
  const valid = isCalendarDate(range.from) && isCalendarDate(range.to) && range.from <= range.to
  const matching = enabled && valid ? readings.filter(reading => reading.date >= range.from && reading.date <= range.to) : []
  const archiveEnd = range.to < yesterday ? range.to : yesterday
  const archiveDays = valid ? (Date.parse(archiveEnd) - Date.parse(range.from)) / 86_400_000 + 1 : 0
  const estimates = archive.days ?? []
  const sources: WeatherSummarySource[] = Array.from(groupWeatherReadings(matching), ([key, group]) => {
    const place = places.find(item => item.id === group[0].growingPlaceId)
    return {
      key, label: place ? `${group[0].sourceName} · ${place.name}` : group[0].sourceName,
      days: group.map(dailyWeatherReading), estimated: Boolean(group[0].historicalEstimate),
    }
  })
  const savedDates = new Set(matching.filter(reading => reading.historicalEstimate?.locationKey === estimates[0]?.locationKey
    && reading.historicalEstimate).map(reading => reading.date))
  const stored = estimates.length > 0 && estimates.every(day => savedDates.has(day.date))

  function saveEstimates() {
    if (!onSaveHistory) return
    try {
      const count = onSaveHistory(estimates)
      setSaved(count ? `Saved ${count} historical ${count === 1 ? 'estimate' : 'estimates'} to Garden Weather.`
        : 'These estimates are already saved.')
    } catch { setSaved('These estimates could not be saved.') }
  }

  if (estimates.length > 0 && !stored) sources.push({
    key: 'historical-preview', label: `Open-Meteo historical preview · ${estimates[0].locationLabel}`,
    days: estimates, estimated: true, preview: true,
    actions: <div className="garden-weather-actions">
      <a href={OPEN_METEO_HISTORICAL_SOURCE} target="_blank" rel="noreferrer">Open-Meteo</a>
      {onSaveHistory && <button type="button" className="secondary-button" onClick={saveEstimates}>
        Save these estimates to Garden Weather
      </button>}
    </div>,
  })

  function choose(next: WeatherRange) {
    setRange(next)
    setSaved('')
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    choose({ from: String(form.get('from')), to: String(form.get('to')) })
  }

  return <section className="garden-weather-context" aria-label={label}>
    <label className="garden-weather-option"><input type="checkbox" checked={enabled}
      onChange={event => setEnabled(event.target.checked)} /> {label}</label>
    {enabled && <>
      <WeatherDateShortcuts range={range} since={since} onChoose={next => {
        choose(next)
        setFormRevision(revision => revision + 1)
      }} />
      <form key={formRevision} onSubmit={apply} className="garden-weather-grid">
        <label>Weather from<input type="date" name="from" defaultValue={range.from} required /></label>
        <label>Weather to<input type="date" name="to" defaultValue={range.to} required /></label>
        <div className="garden-weather-actions"><button type="submit" className="secondary-button">Apply weather dates</button></div>
      </form>
      {!valid && <p role="alert">Choose a start and end date in order.</p>}
      {valid && <p><strong>{formatWeatherDate(range.from)} to {formatWeatherDate(range.to)}</strong></p>}
      {valid && archive.available && archiveDays > HISTORICAL_WEATHER_MAX_DAYS &&
        <p>Choose up to {HISTORICAL_WEATHER_MAX_DAYS} days for an Open-Meteo lookup.</p>}
      <HistoricalWeatherAction archive={archive} onSetLocation={onSetLocation} />
      {valid && <WeatherRangeSummary key={`${range.from}:${range.to}`} range={range} sources={sources} onOpen={onOpen} />}
      {valid && <WeatherEvidenceLinks readings={matching} places={places} title="Saved weather readings"
        empty="No saved readings match this date range." onOpen={onOpen} />}
      {onIncludeInReport && matching.length > 0 && <button type="button" className="text-button"
        onClick={() => onIncludeInReport(range)}>Include this range in the comparison report</button>}
      {stored && !saved && <p>These Open-Meteo estimates are already saved.</p>}
      {saved && <p role="status">{saved}</p>}
    </>}
  </section>
}
