import type { GardenWeatherReading, WeatherMeasurements, WeatherMetric } from '../types'
import ExcelJS, { type Workbook } from 'exceljs'
import { isCalendarDate } from './recordDate'
import { validateWeatherMeasurements, weatherSeriesKey } from './weatherReadings'

type ImportSource = NonNullable<GardenWeatherReading['stationImport']>
export type HolmanUnits = ImportSource['units']

const SHEETS: ReadonlyArray<{ name: string; fields: readonly WeatherMetric[] }> = [
  { name: 'Indoor Temperature', fields: ['indoorTemperatureAvg', 'indoorTemperatureMax', 'indoorTemperatureMin'] },
  { name: 'Indoor Humidity', fields: ['indoorHumidityAvg', 'indoorHumidityMax', 'indoorHumidityMin'] },
  { name: 'Outdoor Temperature', fields: ['avgTemperatureC', 'maxTemperatureC', 'minTemperatureC'] },
  { name: 'Outdoor Humidity', fields: ['outdoorHumidityAvg', 'outdoorHumidityMax', 'outdoorHumidityMin'] },
  { name: 'Barometric Pressure', fields: ['pressureAvg', 'pressureMax', 'pressureMin'] },
  { name: 'Wind Speed', fields: ['windSpeedAvg', 'windSpeedMax', 'windSpeedMin'] },
  { name: 'Wind Gust', fields: ['windGustAvg', 'windGustMax', 'windGustMin'] },
  { name: 'Rainfall', fields: ['rainfallMm'] },
]

export interface HolmanWeatherExport {
  fileName: string
  days: Array<{ date: string; raw: WeatherMeasurements }>
  sheets: string[]
  ignoredSheets: string[]
  measurementCount: number
}

function dailyDate(value: unknown): string | undefined {
  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime()) || value.getUTCHours() || value.getUTCMinutes() ||
      value.getUTCSeconds() || value.getUTCMilliseconds()) return
    return value.toISOString().slice(0, 10)
  }
  if (typeof value !== 'number' && typeof value !== 'string') return
  const text = String(value).trim()
  const date = /^\d{8}$/.test(text) ? `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6)}` : text
  return isCalendarDate(date) ? date : undefined
}

function parseStationNumber(value: unknown): number | undefined {
  if (value == null) return
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const content = value.trim()
    if (/^(?:-|--|n\/?a)?$/i.test(content)) return
    if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(content) && Number.isFinite(Number(content))) return Number(content)
  }
  throw new Error('Expected a number or blank.')
}

export function readHolmanWorkbook(workbook: Workbook, fileName: string): HolmanWeatherExport {
  const byDate = new Map<string, WeatherMeasurements>()
  const sheets: string[] = []
  const ignoredSheets: string[] = []
  let measurementCount = 0
  const sheetKey = (name: string) => name.trim().toLowerCase()
  for (const sheet of workbook.worksheets) {
    const schema = SHEETS.find(item => sheetKey(item.name) === sheetKey(sheet.name))
    if (!schema) { ignoredSheets.push(sheet.name); continue }
    if (sheets.includes(schema.name)) throw new Error(`The workbook contains more than one ${schema.name} sheet.`)
    if (sheet.rowCount > 2000 || sheet.columnCount > 80) throw new Error(`${sheet.name} is larger than a daily export we can review in one import.`)
    const columns = new Map<string, number>()
    sheet.getRow(1).eachCell((cell, index) => {
      const heading = sheetKey(cell.text)
      if (columns.has(heading)) throw new Error(`${sheet.name} has duplicate column headings.`)
      columns.set(heading, index)
    })
    const dateColumn = columns.get('datetime')
    const stats = schema.fields.length === 1 ? ['Total'] : ['Avg', 'Max', 'Min']
    const fieldColumns = stats.map(stat => columns.get(sheetKey(`${schema.name} ${stat}`)))
    if (!dateColumn || fieldColumns.some(index => index === undefined)) {
      throw new Error(`${sheet.name} is missing its DateTime or measurement columns.`)
    }
    sheets.push(schema.name)
    const sheetDates = new Set<string>()
    sheet.eachRow((row, index) => {
      if (index === 1) return
      const date = dailyDate(row.getCell(dateColumn).value)
      if (!date) throw new Error(`${sheet.name}, row ${index}: expected a daily date such as 20261101. Hourly and monthly summaries need a separate import profile.`)
      if (sheetDates.has(date)) throw new Error(`${sheet.name} contains more than one row for ${date}. Use the daily-summary export.`)
      sheetDates.add(date)
      const raw = byDate.get(date) ?? {}
      schema.fields.forEach((field, fieldIndex) => {
        let value: number | undefined
        try {
          value = parseStationNumber(row.getCell(fieldColumns[fieldIndex]!).value)
        } catch {
          throw new Error(`${sheet.name}, row ${index}, ${stats[fieldIndex]}: expected a number or blank.`)
        }
        if (value !== undefined) { raw[field] = value; measurementCount += 1 }
      })
      byDate.set(date, raw)
    })
  }
  if (!measurementCount) throw new Error('No daily Holman measurements were found in this workbook.')
  const days = [...byDate.entries()].filter(([, raw]) => Object.keys(raw).length > 0)
    .map(([date, raw]) => ({ date, raw })).sort((a, b) => a.date.localeCompare(b.date))
  return { fileName, days, sheets, ignoredSheets, measurementCount }
}

export async function prepareHolmanWeatherFile(file: File): Promise<HolmanWeatherExport> {
  if (!/\.xlsx$/i.test(file.name)) throw new Error('Choose the Holman .xlsx workbook.')
  if (file.size > 5 * 1024 * 1024) throw new Error('Choose a daily export smaller than 5 MB.')
  const workbook = new ExcelJS.Workbook()
  try {
    await workbook.xlsx.load(await file.arrayBuffer())
  } catch {
    throw new Error('This file could not be opened as an Excel workbook.')
  }
  return readHolmanWorkbook(workbook, file.name)
}

const WIND_FACTORS: Record<HolmanUnits['wind'], number> = { 'km/h': 1, 'm/s': 3.6, mph: 1.609344, kn: 1.852 }

function normaliseStationMeasurements(raw: WeatherMeasurements, units: HolmanUnits): WeatherMeasurements {
  const result: WeatherMeasurements = {}
  for (const [key, value] of Object.entries(raw) as Array<[WeatherMetric, number]>) {
    let converted = value
    if ((key.endsWith('TemperatureC') || key.startsWith('indoorTemperature')) && units.temperature === 'F') {
      converted = (value - 32) * 5 / 9
    } else if (key.startsWith('wind')) {
      converted = value * WIND_FACTORS[units.wind]
    } else if (key.startsWith('pressure') && units.pressure === 'inHg') {
      converted = value * 33.8638866667
    } else if (key === 'rainfallMm' && units.rainfall === 'in') {
      converted = value * 25.4
    }
    result[key] = Number(converted.toFixed(6))
  }
  validateWeatherMeasurements(result)
  return result
}

export function planHolmanWeatherImport(
  prepared: HolmanWeatherExport, readings: readonly GardenWeatherReading[],
  context: { sourceName: string; growingPlaceId?: string }, units: HolmanUnits,
) {
  const sourceName = context.sourceName.trim()
  if (!sourceName) throw new Error('Name the weather station for this import.')
  const series = weatherSeriesKey({ ...context, sourceName })
  const existing = new Map<string, GardenWeatherReading>()
  for (const reading of readings) {
    if (reading.stationImport && weatherSeriesKey(reading.originalContext) === series) existing.set(reading.originalContext.date, reading)
    if (weatherSeriesKey(reading) === series) existing.set(reading.date, reading)
  }
  return prepared.days.map(({ date, raw }) => {
    let original: WeatherMeasurements
    try { original = normaliseStationMeasurements(raw, units) }
    catch (cause) { throw new Error(`${date}: ${cause instanceof Error ? cause.message : 'Check the units.'}`, { cause }) }
    const reading = existing.get(date)
    const same = reading && Object.keys(reading.original).length === Object.keys(original).length &&
      Object.entries(original).every(([metric, value]) => reading.original[metric as WeatherMetric] === value)
    const status = same ? 'duplicate' as const : reading ? 'conflict' as const : 'new' as const
    return {
      status, date, original, readingId: reading?.id,
      context: { ...context, sourceName, date },
      stationImport: { format: 'holman' as const, fileName: prepared.fileName, raw, units },
    }
  })
}

export function addHolmanWeatherReadings(
  existing: GardenWeatherReading[], plan: ReturnType<typeof planHolmanWeatherImport>,
): GardenWeatherReading[] {
  const now = new Date().toISOString()
  return [...existing, ...plan.filter(day => day.status === 'new').map(day => ({
    ...day.context, id: crypto.randomUUID(), original: day.original, originalContext: day.context,
    stationImport: day.stationImport, corrections: [], createdAt: now, updatedAt: now,
  }))]
}
