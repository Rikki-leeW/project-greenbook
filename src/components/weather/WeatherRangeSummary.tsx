import { useState } from 'react'
import type { ReactNode } from 'react'
import type { DailyWeather } from '../../utils/weatherReadings'
import { summariseDailyWeather } from '../../utils/weatherReadings'
import { shiftWeatherDate } from '../../utils/localWeatherForecast'
import { formatWeatherDate } from '../../utils/recordDate'
import WeatherSummaryMetrics from './WeatherSummaryMetrics'
import type { WeatherRange } from './WeatherDateShortcuts'

export interface WeatherSummarySource {
  key: string
  label: string
  estimated?: boolean
  preview?: boolean
  days: readonly (DailyWeather & { id?: string })[]
  actions?: ReactNode
}

const chartDays = 14
const number = new Intl.NumberFormat('en-AU', { maximumFractionDigits: 2 })

export default function WeatherRangeSummary({ sources, range, heatLimit, onOpen }: {
  sources: WeatherSummarySource[]
  range: WeatherRange
  heatLimit?: number
  onOpen?: (id: string) => void
}) {
  const { from, to } = range
  const [pageEnd, setPageEnd] = useState(to)
  const [previewDay, setPreviewDay] = useState<{ key: string; date: string }>()
  if (!sources.length) return null

  const plotTo = pageEnd < from || pageEnd > to ? to : pageEnd
  const first = shiftWeatherDate(plotTo, 1 - chartDays)
  const plotFrom = first < from ? from : first
  const length = summariseDailyWeather([], plotFrom, plotTo).rangeDays
  const dates = Array.from({ length }, (_, offset) => shiftWeatherDate(plotFrom, offset))
  const maxRain = sources.reduce((max, source) => source.days.reduce((highest, day) =>
    day.date >= from && day.date <= to ? Math.max(highest, day.rainfallMm ?? 0) : highest, max), 0)

  return <div className="garden-weather-comparison">
    <div className="garden-weather-chart-header">
      <strong>Daily rainfall · {formatWeatherDate(plotFrom)} to {formatWeatherDate(plotTo)}</strong>
      <div className="garden-weather-actions">
        {plotFrom > from && <button type="button" className="text-button" onClick={() => {
          setPageEnd(shiftWeatherDate(plotFrom, -1)); setPreviewDay(undefined)
        }}>Earlier days</button>}
        {plotTo < to && <button type="button" className="text-button" onClick={() => {
          const next = shiftWeatherDate(plotTo, chartDays)
          setPageEnd(next > to ? to : next); setPreviewDay(undefined)
        }}>Later days</button>}
      </div>
      <p>Bars show rain · ○ 0 mm · – No rain data{maxRain > 0 && ` · Shared scale 0–${number.format(maxRain)} mm`}</p>
    </div>
    <div className="garden-weather-sources">
      {sources.map(source => {
        const summary = summariseDailyWeather(source.days, from, to, heatLimit)
        const byDate = new Map(source.days.map(day => [day.date, day]))
        const selected = previewDay?.key === source.key ? byDate.get(previewDay.date) : undefined
        return <article className="garden-weather-source" key={source.key}>
          <h3>{source.label}</h3>
          <WeatherSummaryMetrics summary={summary} estimated={source.estimated} heatLimit={heatLimit} />
          <div>
            <div className="garden-weather-plot garden-weather-range-plot">
              {dates.map(date => {
                const reading = byDate.get(date)
                const amount = reading?.rainfallMm
                const description = `${formatWeatherDate(date)} · ${amount === undefined ? 'No rain data' : `${number.format(amount)} mm`}`
                const mark = amount === undefined ? 'missing' : amount === 0 ? 'dry' : 'rain'
                const marker = <span className={`garden-weather-range-mark garden-weather-range-mark--${mark}`} aria-hidden="true"
                  style={amount && maxRain ? { height: `${amount / maxRain * 100}%` } : undefined} />
                const id = reading?.id
                const activate = id && onOpen ? () => onOpen(id) : source.preview && reading
                  ? () => setPreviewDay({ key: source.key, date }) : undefined
                return activate ? <button className="garden-weather-plot-day" type="button" key={date}
                  aria-label={`${id ? 'Open weather reading' : 'View weather estimate'} · ${description}`} title={description}
                  onClick={activate}>{marker}</button>
                  : <div className="garden-weather-plot-day" role="img" key={date} aria-label={description} title={description}>{marker}</div>
              })}
            </div>
            <div className="garden-weather-axis" aria-hidden="true"><span>{formatWeatherDate(plotFrom)}</span>
              {plotTo !== plotFrom && <span>{formatWeatherDate(plotTo)}</span>}</div>
            {selected && <p role="status">{formatWeatherDate(selected.date)}
              {selected.rainfallMm === undefined ? ' · No rain estimate' : ` · Rain ${number.format(selected.rainfallMm)} mm`}
              {selected.minTemperatureC !== undefined && ` · Low ${number.format(selected.minTemperatureC)} °C`}
              {selected.maxTemperatureC !== undefined && ` · High ${number.format(selected.maxTemperatureC)} °C`}</p>}
          </div>
          {source.actions}
        </article>
      })}
    </div>
    <p>A day without rainfall data breaks a dry spell. Each source has its own summary.</p>
  </div>
}
