import ExcelJS from 'exceljs'
import type { GardenWeatherReading } from '../types'
import { downloadBlob, downloadTextFile } from './exportUtils'
import { effectiveWeatherMeasurements, WEATHER_METRICS } from './weatherReadings'
import { OPEN_METEO_HISTORICAL_SOURCE } from './localWeatherForecast'

function csvField(value: number | string | undefined): string {
  if (value === undefined) return ''
  if (typeof value === 'number') return String(value)
  const text = /^[\s]*[=+@-]|^[\t\r\n]/.test(value) ? `'${value}` : value
  return `"${text.replaceAll('"', '""')}"`
}

const columns = ['Date', 'Source', 'Growing Place', ...WEATHER_METRICS.map(field => `${field.label} (${field.unit})`),
  'Notes', 'Photo count', 'Workbook', 'Original source', 'Original date', 'Corrections', 'Source type', 'Source reference']

function weatherRows(readings: GardenWeatherReading[], placeName: (id?: string) => string) {
  return readings.map(reading => {
    const measures = effectiveWeatherMeasurements(reading)
    return [reading.date, reading.sourceName, placeName(reading.growingPlaceId),
      ...WEATHER_METRICS.map(field => measures[field.id]), reading.notes, reading.photoUrls?.length ?? 0,
      reading.stationImport?.fileName, reading.originalContext.sourceName, reading.originalContext.date,
      reading.corrections.map(item => {
        const field = WEATHER_METRICS.find(metric => metric.id === item.metric)
        return `${item.recordedAt} ${field?.label ?? item.metric}: ${item.value ?? 'unavailable'} (${item.reason})`
      }).join(' | '), reading.historicalEstimate ? 'Historical estimate' : reading.stationImport ? 'Station workbook' : 'Manual entry',
      reading.historicalEstimate ? OPEN_METEO_HISTORICAL_SOURCE : undefined]
  })
}

export function buildWeatherCsv(readings: GardenWeatherReading[], placeName: (id?: string) => string): string {
  return [columns, ...weatherRows(readings, placeName)].map(row => row.map(csvField).join(',')).join('\r\n')
}

export function appendWeatherWorksheet(workbook: ExcelJS.Workbook, readings: GardenWeatherReading[], placeName: (id?: string) => string) {
  const sheet = workbook.addWorksheet('Weather readings', { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] })
  sheet.columns = columns.map(header => ({ header, width: Math.max(14, Math.min(32, header.length + 4)) }))
  sheet.getRow(1).font = { bold: true }
  sheet.getRow(1).alignment = { vertical: 'middle', wrapText: true }
  sheet.getRow(1).height = 36
  sheet.getColumn(1).numFmt = 'dd/mm/yyyy'
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } }
  for (const [date, ...row] of weatherRows(readings, placeName)) {
    sheet.addRow([new Date(`${date}T00:00:00Z`), ...row])
  }
}

export async function buildWeatherXlsx(readings: GardenWeatherReading[], placeName: (id?: string) => string) {
  const workbook = new ExcelJS.Workbook()
  appendWeatherWorksheet(workbook, readings, placeName)
  return workbook.xlsx.writeBuffer()
}

function exportName(readings: GardenWeatherReading[], extension: string) {
  const first = readings[0].date
  const last = readings.at(-1)?.date
  return `garden-weather-${first}${first === last ? '' : `-to-${last}`}.${extension}`
}

export function downloadWeatherCsv(readings: GardenWeatherReading[], placeName: (id?: string) => string) {
  const ordered = [...readings].sort((a, b) => a.date.localeCompare(b.date))
  if (!ordered.length) return
  downloadTextFile(exportName(ordered, 'csv'),
    '\uFEFF' + buildWeatherCsv(ordered, placeName), 'text/csv;charset=utf-8')
}

export async function downloadWeatherXlsx(readings: GardenWeatherReading[], placeName: (id?: string) => string) {
  const ordered = [...readings].sort((a, b) => a.date.localeCompare(b.date))
  if (!ordered.length) return
  const content = await buildWeatherXlsx(ordered, placeName)
  downloadBlob(exportName(ordered, 'xlsx'), new Blob([content], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }))
}
