import type { HistoricalWeatherDay } from '../../types'
import { OPEN_METEO_HISTORICAL_SOURCE } from '../../utils/localWeatherForecast'

export default function HistoricalWeatherPreview({ day }: { day: HistoricalWeatherDay }) {
  const measures = [
    ['Low', day.minTemperatureC, '°C'],
    ['High', day.maxTemperatureC, '°C'],
    ['Rainfall', day.rainfallMm, 'mm'],
  ] as const
  return <div className="garden-weather-summary">
    <p><strong>Historical estimate</strong> · {day.locationLabel}</p>
    <dl className="garden-weather-metrics">{measures.filter(([, value]) => value !== undefined).map(([label, value, unit]) =>
      <div key={label}><dt>{label}</dt><dd>{value} {unit}</dd></div>,
    )}</dl>
    <small><a href={OPEN_METEO_HISTORICAL_SOURCE} target="_blank" rel="noreferrer">Open-Meteo historical weather</a></small>
  </div>
}
