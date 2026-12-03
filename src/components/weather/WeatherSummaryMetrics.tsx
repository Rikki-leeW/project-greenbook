import type { summariseDailyWeather } from '../../utils/weatherReadings'

interface Props {
  summary: ReturnType<typeof summariseDailyWeather>
  estimated?: boolean
  heatLimit?: number
}

const number = new Intl.NumberFormat('en-AU', { maximumFractionDigits: 2 })

export default function WeatherSummaryMetrics({ summary, estimated = false, heatLimit }: Props) {
  const unavailable = estimated ? 'No estimate' : 'Not recorded'
  const value = (amount: number | undefined, unit: string) =>
    amount === undefined ? unavailable : `${number.format(amount)} ${unit}`
  return <dl className="garden-weather-metrics">
    <div><dt>{estimated ? 'Rainfall on estimated days' : 'Rainfall on recorded days'}</dt>
      <dd>{value(summary.rainDays ? summary.rainfall : undefined, 'mm')}</dd></div>
    <div><dt>{estimated ? 'Days with rainfall estimates' : 'Days with rainfall readings'}</dt>
      <dd>{summary.rainDays} of {summary.rangeDays}</dd></div>
    <div><dt>{estimated ? 'Longest estimated dry spell' : 'Longest measured dry spell'}</dt>
      <dd>{summary.rainDays ? `${summary.longestDryRun} ${summary.longestDryRun === 1 ? 'day' : 'days'}` : unavailable}</dd></div>
    <div><dt>{estimated ? 'Lowest estimated minimum' : 'Lowest recorded minimum'}</dt><dd>{value(summary.min, '°C')}</dd></div>
    <div><dt>{estimated ? 'Highest estimated maximum' : 'Highest recorded maximum'}</dt><dd>{value(summary.max, '°C')}</dd></div>
    {heatLimit !== undefined && <div><dt>Maximum at or above {value(heatLimit, '°C')}</dt>
      <dd>{summary.maxDays ? `${summary.heatDays} of ${summary.maxDays} ${estimated ? 'estimated' : 'measured'} days` : unavailable}</dd></div>}
  </dl>
}
