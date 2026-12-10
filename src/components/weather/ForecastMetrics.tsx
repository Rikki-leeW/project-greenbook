import type { LocalWeatherForecast } from '../../utils/localWeatherForecast'

type DayForecast = LocalWeatherForecast['days'][number]

export default function ForecastMetrics({ day }: { day: DayForecast }) {
  const metrics = [
    ['Low', day.min, '°C'],
    ['High', day.max, '°C'],
    ['Rain chance', day.rainChance, '%'],
    ['Rainfall', day.rain, 'mm'],
  ] as const
  const available = metrics.filter(([, value]) => value !== undefined)
  return available.length ? <dl className="garden-weather-metrics">{available.map(([label, value, unit]) =>
    <div key={label}><dt>{label}</dt><dd>{value}{unit === '%' ? '%' : ` ${unit}`}</dd></div>,
  )}</dl> : <p>No forecast measurements.</p>
}
