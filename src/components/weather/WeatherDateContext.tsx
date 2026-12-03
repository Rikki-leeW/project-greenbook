import type { ReactNode } from 'react'
import type { GardenWeatherReading, GrowingPlace, HistoricalWeatherDay } from '../../types'
import type useLocalForecast from '../../hooks/useLocalForecast'
import { LOCAL_FORECAST_DAYS, OPEN_METEO_SOURCE } from '../../utils/localWeatherForecast'
import type { LocalWeatherForecast } from '../../utils/localWeatherForecast'
import { formatWeatherDate, isCalendarDate } from '../../utils/recordDate'
import { localWeatherDate } from '../../utils/weatherReadings'
import WeatherEvidenceLinks from './WeatherEvidenceLinks'
import HistoricalWeatherPreview from './HistoricalWeatherPreview'

type DayForecast = LocalWeatherForecast['days'][number]

function forecastDaySummary(day: DayForecast): string {
  const temperature = day.min !== undefined && day.max !== undefined ? `${day.min}–${day.max} °C`
    : day.max !== undefined ? `High ${day.max} °C` : day.min !== undefined ? `Low ${day.min} °C` : undefined
  return [temperature, day.rainChance === undefined ? undefined : `${day.rainChance}% chance of precipitation`,
    day.rain === undefined ? undefined : `${day.rain} mm forecast`].filter(Boolean).join(' · ') || 'No forecast measurements'
}

interface Props {
  date: string
  readings: readonly GardenWeatherReading[]
  places: readonly GrowingPlace[]
  outlook?: ReturnType<typeof useLocalForecast>
  historical?: HistoricalWeatherDay
  onOpenReading?: (id: string) => void
  onOpenWeather?: () => void
  children?: ReactNode
}

export default function WeatherDateContext({ date, readings, places, outlook, historical, onOpenReading, onOpenWeather, children }: Props) {
  if (!isCalendarDate(date)) return null
  const today = localWeatherDate()
  const upcoming = date >= today && Date.parse(date) - Date.parse(today) < LOCAL_FORECAST_DAYS * 86_400_000
  const day = upcoming && outlook?.forecast?.days.find(item => item.date === date)
  return <section className="garden-weather-context" aria-label={`Weather for ${formatWeatherDate(date)}`}>
    <h3>Weather for <time dateTime={date}>{formatWeatherDate(date)}</time></h3>
    {readings.length > 0
      ? <WeatherEvidenceLinks readings={readings} places={places} title="Saved readings" onOpen={onOpenReading} inline />
      : <p>No saved readings for this date.</p>}
    {historical?.date === date && <HistoricalWeatherPreview day={historical} />}
    {day && <p><strong>Forecast{outlook?.label ? ` · ${outlook.label}` : ''}</strong> · {forecastDaySummary(day)}
      {' · '}<a href={OPEN_METEO_SOURCE} target="_blank" rel="noreferrer">Open-Meteo</a></p>}
    {upcoming && !day && outlook?.available && <>
      {!outlook.label && (onOpenWeather
        ? <button type="button" className="text-button" onClick={onOpenWeather}>Set forecast location in Garden Weather</button>
        : <p>Set a forecast location in Garden Weather.</p>)}
      {outlook.loading && <p role="status">Loading local forecast…</p>}
      {outlook.label && !outlook.loading && !outlook.forecast && <div className="garden-weather-actions">
        {outlook.failed && <p role="status">Local forecast unavailable.</p>}
        <button type="button" className="text-button" onClick={outlook.request}>{outlook.failed ? 'Retry forecast' : 'Load local forecast'}</button>
      </div>}
      {outlook.forecast && <p>No forecast available for this date.</p>}
    </>}
    {children}
  </section>
}
