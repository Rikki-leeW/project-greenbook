export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function formatWeatherDate(value: string): string {
  if (!isCalendarDate(value)) return value
  const [year, month, day] = value.split('-')
  return `${day}/${month}/${year}`
}

export function formatWeatherLocalTime(value: string): string {
  const [date, time] = value.split('T')
  const match = time && /^(\d{2}):(\d{2})$/.exec(time)
  if (!match || !isCalendarDate(date)) return value
  const hour = Number(match[1])
  if (hour > 23 || Number(match[2]) > 59) return value
  return `${formatWeatherDate(date)} ${hour % 12 || 12}:${match[2]} ${hour < 12 ? 'am' : 'pm'}`
}
