import type { HistoricalWeatherDay } from '../../types'
import { OPEN_METEO_HISTORICAL_SOURCE } from '../../utils/localWeatherForecast'

export default function HistoricalWeatherPreview({ day }: { day: HistoricalWeatherDay }) {
  const measures = [
    day.minTemperatureC === undefined ? undefined : `Low ${day.minTemperatureC} °C`,
    day.maxTemperatureC === undefined ? undefined : `High ${day.maxTemperatureC} °C`,
    day.rainfallMm === undefined ? undefined : `Rain ${day.rainfallMm} mm`,
  ].filter(Boolean)
  return <p><strong>Historical estimate · {day.locationLabel}</strong> · {measures.join(' · ')} ·{' '}
    <a href={OPEN_METEO_HISTORICAL_SOURCE} target="_blank" rel="noreferrer">Open-Meteo</a></p>
}
