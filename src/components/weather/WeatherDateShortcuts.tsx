import { shiftWeatherDate } from '../../utils/localWeatherForecast'
import { isCalendarDate } from '../../utils/recordDate'
import { localWeatherDate } from '../../utils/weatherReadings'

export interface WeatherRange {
  from: string
  to: string
}

export interface WeatherDateShortcut extends WeatherRange {
  label: string
}

export default function WeatherDateShortcuts({ range, since, onChoose }: {
  range: WeatherRange
  since?: WeatherDateShortcut
  onChoose: (range: WeatherRange) => void
}) {
  const yesterday = shiftWeatherDate(localWeatherDate(), -1)
  const shortcuts = [7, 30].map(days => ({
    label: `Last ${days} days`, from: shiftWeatherDate(yesterday, 1 - days), to: yesterday,
  }))
  if (since && isCalendarDate(since.from) && isCalendarDate(since.to) && since.from <= since.to) shortcuts.push(since)

  return <div className="garden-weather-actions garden-weather-shortcuts" role="group" aria-label="Quick weather dates">
    {shortcuts.map(({ label, from, to }) => <button type="button" key={label} className="secondary-button"
      aria-pressed={range.from === from && range.to === to} onClick={() => onChoose({ from, to })}>{label}</button>)}
  </div>
}
