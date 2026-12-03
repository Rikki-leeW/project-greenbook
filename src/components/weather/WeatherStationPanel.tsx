import { useState } from 'react'
import type { GardenWeatherReading } from '../../types'
import { effectiveWeatherMeasurements, weatherSeriesKey } from '../../utils/weatherReadings'
import { formatWeatherDate } from '../../utils/recordDate'

interface Props {
  readings: GardenWeatherReading[]
  placeName: (id?: string) => string
  onOpen: (id: string) => void
}

const unitFormat = new Intl.NumberFormat('en-AU', { maximumFractionDigits: 2 })
const dayFormat = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const MS_PER_DAY = 86_400_000

function shortDate(date: string) {
  return dayFormat.format(new Date(`${date}T00:00:00Z`))
}

function display(value: number | undefined, unit: string) {
  return value === undefined ? '—' : `${unitFormat.format(value)} ${unit}`
}

type ReportDay = { reading: GardenWeatherReading; values: ReturnType<typeof effectiveWeatherMeasurements> }

function wettestThreeDays(days: ReportDay[]) {
  let peak: { total: number; first: string; last: string; readings: GardenWeatherReading[] } | undefined
  for (let index = 2; index < days.length; index += 1) {
    const window = days.slice(index - 2, index + 1)
    const rain = window.map(day => day.values.rainfallMm)
    if (rain.some(value => value === undefined) ||
      Date.parse(window[2].reading.date) - Date.parse(window[0].reading.date) !== MS_PER_DAY * 2) continue
    const total = rain.reduce<number>((sum, value) => sum + (value ?? 0), 0)
    if (total > (peak?.total ?? 0)) {
      peak = { total, first: window[0].reading.date, last: window[2].reading.date, readings: window.map(day => day.reading) }
    }
  }
  return peak
}

function RecentWeatherCharts({ days }: { days: ReportDay[] }) {
  const last = Date.parse(days.at(-1)!.reading.date)
  const start = Math.max(Date.parse(days[0].reading.date), last - 30 * MS_PER_DAY)
  const lookup = new Map(days.map(day => [day.reading.date, day.values]))
  const chartDays = Array.from({ length: (last - start) / MS_PER_DAY + 1 }, (_, index) => {
    const date = new Date(start + index * MS_PER_DAY).toISOString().slice(0, 10)
    return { date, values: lookup.get(date) }
  })
  const temperature = chartDays.flatMap(day => [day.values?.minTemperatureC, day.values?.maxTemperatureC])
    .filter((value): value is number => value !== undefined)
  const temperatureMin = Math.min(...temperature)
  const temperatureMax = Math.max(...temperature)
  const range = Math.max(temperatureMax - temperatureMin, 1)
  const hasRain = chartDays.some(day => day.values?.rainfallMm !== undefined)
  if (!hasRain && !temperature.length) return null

  return <div className="garden-weather-charts">
    {temperature.length > 0 && <figure>
      <figcaption>Daily outdoor temperature ranges (°C)</figcaption>
      <div className="garden-weather-plot" aria-hidden="true">{chartDays.map(day => {
        const min = day.values?.minTemperatureC
        const max = day.values?.maxTemperatureC
        return <div key={day.date} className="garden-weather-plot-day"
          title={`${shortDate(day.date)}: ${display(min, '°C')} to ${display(max, '°C')}`}>
          {min !== undefined && max !== undefined && <span className="garden-weather-temp-bar" style={{
            bottom: `${(min - temperatureMin) / range * 100}%`, height: `${(max - min) / range * 100}%`,
          }} />}
        </div>
      })}</div>
      <div className="garden-weather-axis"><span>{shortDate(chartDays[0].date)}</span><span>{shortDate(chartDays.at(-1)!.date)}</span></div>
    </figure>}
    <details><summary>Read daily chart values</summary>
      <ul>{chartDays.map(day => <li key={day.date}>{shortDate(day.date)} · Rain {display(day.values?.rainfallMm, 'mm')}
        {' · '}Low {display(day.values?.minTemperatureC, '°C')} · High {display(day.values?.maxTemperatureC, '°C')}</li>)}</ul>
    </details>
  </div>
}

export default function WeatherStationPanel({ readings, placeName, onOpen }: Props) {
  const [chosen, setChosen] = useState('')
  const [chosenDay, setChosenDay] = useState('')
  const stationGroups = new Map<string, GardenWeatherReading[]>()
  for (const reading of [...readings].sort((a, b) => b.date.localeCompare(a.date))) {
    const key = weatherSeriesKey(reading)
    const group = stationGroups.get(key) ?? []
    group.push(reading)
    stationGroups.set(key, group)
  }
  const group = stationGroups.get(chosen) ?? Array.from(stationGroups.values()).find(items => !items[0].historicalEstimate)
    ?? stationGroups.values().next().value
  if (!group?.length) return null
  const [latest] = group
  const selected = group.find(reading => reading.id === chosenDay) ?? latest
  const days = [...group].reverse().map(reading => ({ reading, values: effectiveWeatherMeasurements(reading) }))
  const values = effectiveWeatherMeasurements(selected)
  const periodWettest = wettestThreeDays(days)
  const afterRain = periodWettest
    ? days.find(day => Date.parse(day.reading.date) - Date.parse(periodWettest.last) === MS_PER_DAY) : undefined
  const lowestHumidity = days.reduce<ReportDay | undefined>((current, day) => {
    const humidity = day.values.outdoorHumidityMin
    return humidity !== undefined && humidity < (current?.values.outdoorHumidityMin ?? Infinity) ? day : current
  }, undefined)
  const label = (reading: GardenWeatherReading) => reading.growingPlaceId
    ? `${reading.sourceName} · ${placeName(reading.growingPlaceId)}` : reading.sourceName
  const cards = [
    { name: 'Average outdoor temperature', value: display(values.avgTemperatureC, '°C'),
      detail: `Low ${display(values.minTemperatureC, '°C')} · High ${display(values.maxTemperatureC, '°C')}` },
    { name: 'Daily rainfall total', value: display(values.rainfallMm, 'mm') },
    { name: 'Average outdoor humidity', value: display(values.outdoorHumidityAvg, '%'),
      detail: `Low ${display(values.outdoorHumidityMin, '%')} · High ${display(values.outdoorHumidityMax, '%')}` },
    { name: 'Average pressure', value: display(values.pressureAvg, 'hPa') },
    { name: 'Average wind speed', value: display(values.windSpeedAvg, 'km/h'), detail: `Peak gust ${display(values.windGustMax, 'km/h')}` },
    { name: 'Average indoor temperature', value: display(values.indoorTemperatureAvg, '°C'),
      detail: `Average humidity ${display(values.indoorHumidityAvg, '%')}` },
  ]
  return <section className="garden-weather-paper">
    <h2>{latest.historicalEstimate ? 'Saved historical estimates' : 'Station display'}</h2>
    <div className="garden-weather-grid">
      {stationGroups.size > 1 && <label>Source
        <select value={weatherSeriesKey(latest)} onChange={event => { setChosen(event.target.value); setChosenDay('') }}>
          {Array.from(stationGroups, ([key, items]) => <option key={key} value={key}>{label(items[0])}</option>)}
        </select></label>}
      {group.length > 1 && <label>Show a saved day
        <select value={selected.id === latest.id ? '' : selected.id} onChange={event => setChosenDay(event.target.value)}>
          <option value="">Latest saved day ({formatWeatherDate(latest.date)})</option>
          {group.slice(1).map(reading => <option key={reading.id} value={reading.id}>{formatWeatherDate(reading.date)}</option>)}
        </select></label>}
    </div>
    <h3>Daily readings for <time dateTime={selected.date}>{formatWeatherDate(selected.date)}</time></h3>
    <p>{label(selected)} · Figures cover this day</p>
    <dl className="garden-weather-metrics garden-weather-station">{cards.map(card =>
      <div key={card.name}><dt>{card.name}</dt><dd>{card.value}</dd>{card.detail && <dd>{card.detail}</dd>}</div>)}</dl>
    <button type="button" className="text-button" onClick={() => onOpen(selected.id)}>Open daily record</button>
    <RecentWeatherCharts days={days} />
    {(periodWettest || lowestHumidity) && <section className="garden-weather-row">
      <h3>What Sprig noticed in this period</h3>
      <p>{formatWeatherDate(days[0].reading.date)} to {formatWeatherDate(latest.date)}</p>
      {periodWettest && <p><strong>{display(periodWettest.total, 'mm')} in three days</strong> · {shortDate(periodWettest.first)} to {shortDate(periodWettest.last)}.
        {afterRain?.values.maxTemperatureC !== undefined && <> The next day peaked at {display(afterRain.values.maxTemperatureC, '°C')}.</>}</p>}
      {periodWettest && <div className="garden-weather-actions">{periodWettest.readings.map(reading =>
        <button type="button" className="text-button" key={reading.id} onClick={() => onOpen(reading.id)}>{shortDate(reading.date)}</button>)}</div>}
      {lowestHumidity && <p>Lowest recorded outdoor humidity was {display(lowestHumidity.values.outdoorHumidityMin, '%')} on{' '}
        <button type="button" className="text-button" onClick={() => onOpen(lowestHumidity.reading.id)}>{shortDate(lowestHumidity.reading.date)}</button>.</p>}
      <p>Open a reading to check its source before using it as evidence in an investigation.</p>
    </section>}
  </section>
}
