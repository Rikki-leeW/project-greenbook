import { useMemo, useState } from 'react'
import type { GardenWeatherReading, GrowingPlace } from '../../types'
import { addHolmanWeatherReadings, planHolmanWeatherImport, prepareHolmanWeatherFile } from '../../utils/holmanWeatherImport'
import type { HolmanUnits, HolmanWeatherExport } from '../../utils/holmanWeatherImport'
import { formatWeatherDate } from '../../utils/recordDate'

interface Props {
  readings: GardenWeatherReading[]
  places: GrowingPlace[]
  onSave: (readings: GardenWeatherReading[]) => void
  onCancel: () => void
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : 'Sprig could not read this weather workbook.'
}

export default function StationWorkbookImport({ readings, places, onSave, onCancel }: Props) {
  const [file, setFile] = useState<File | null>(null)
  const [prepared, setPrepared] = useState<HolmanWeatherExport | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sourceName, setSourceName] = useState('My Holman station')
  const [place, setPlace] = useState('')
  const [temperature, setTemperature] = useState<HolmanUnits['temperature']>('C')
  const [rainfall, setRainfall] = useState<HolmanUnits['rainfall']>('mm')
  const [pressure, setPressure] = useState<HolmanUnits['pressure']>('hPa')
  const [wind, setWind] = useState<HolmanUnits['wind'] | ''>('')
  const [confirmedUnits, setConfirmedUnits] = useState(false)
  const preview = useMemo(() => {
    if (!prepared || !wind || !sourceName.trim()) return null
    try {
      return { plan: planHolmanWeatherImport(prepared, readings, { sourceName, growingPlaceId: place || undefined }, {
        temperature, rainfall, pressure, wind,
      }) }
    } catch (cause) {
      return { error: message(cause) }
    }
  }, [prepared, wind, sourceName, readings, place, temperature, rainfall, pressure])
  const plan = preview?.plan
  const newCount = plan?.filter(day => day.status === 'new').length ?? 0
  const duplicateCount = plan?.filter(day => day.status === 'duplicate').length ?? 0
  const conflicts = plan?.filter(day => day.status === 'conflict') ?? []

  async function openFile() {
    if (!file) return
    setBusy(true)
    setError('')
    setPrepared(null)
    try {
      setPrepared(await prepareHolmanWeatherFile(file))
    } catch (cause) {
      setError(message(cause))
    } finally {
      setBusy(false)
    }
  }

  return <section className="garden-weather-paper">
    <h2>Import Holman station history</h2>
    <p>Choose an Excel export with one row per date. Preview the workbook and check the units before saving.</p>
    <div className="garden-weather-fields">
      <label>Holman workbook<input type="file" accept=".xlsx" disabled={busy} onChange={event => {
        setFile(event.target.files?.[0] ?? null)
        setPrepared(null)
        setConfirmedUnits(false)
        setError('')
      }} /></label>
      <div className="garden-weather-actions"><button type="button" className="secondary-button" disabled={!file || busy}
        onClick={openFile}>{busy ? 'Reading workbook…' : 'Preview workbook'}</button>
        <button type="button" className="text-button" onClick={onCancel}>Close import</button></div>
    </div>
    {error && <p role="alert">{error}</p>}
    {prepared && <>
      <h3>Workbook preview</h3>
      <p>{prepared.fileName}</p>
      <p>{prepared.days.length} dated readings · {prepared.measurementCount} measurements · {prepared.sheets.length} recognised sheets</p>
      <p>{formatWeatherDate(prepared.days[0].date)} to {formatWeatherDate(prepared.days[prepared.days.length - 1].date)}</p>
      {prepared.ignoredSheets.length > 0 && <p>Other sheets left out: {prepared.ignoredSheets.join(', ')}.</p>}
      <form className="garden-weather-fields" onSubmit={event => {
        event.preventDefault()
        if (plan && newCount && confirmedUnits) onSave(addHolmanWeatherReadings(readings, plan))
      }}>
        <label>Station name<input required value={sourceName} onChange={event => setSourceName(event.target.value)} /></label>
        {places.length > 0 && <details><summary>Assign to a Growing Place (optional)</summary>
          <label>Growing Place<select value={place} onChange={event => setPlace(event.target.value)}>
            <option value="">General garden weather</option>
            {places.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
        </details>}
        <h3>Units used by the station</h3>
        <p>The workbook headings don’t include units. Check the Holman app or console settings.</p>
        <div className="garden-weather-grid">
          <label>Temperature unit<select value={temperature} onChange={event => {
            setTemperature(event.target.value as HolmanUnits['temperature']); setConfirmedUnits(false)
          }}><option value="C">°C</option><option value="F">°F</option></select></label>
          <label>Rainfall unit<select value={rainfall} onChange={event => {
            setRainfall(event.target.value as HolmanUnits['rainfall']); setConfirmedUnits(false)
          }}><option value="mm">mm</option><option value="in">inches</option></select></label>
          <label>Pressure unit<select value={pressure} onChange={event => {
            setPressure(event.target.value as HolmanUnits['pressure']); setConfirmedUnits(false)
          }}><option value="hPa">hPa</option><option value="inHg">inHg</option></select></label>
          <label>Wind and gust unit<select required value={wind} onChange={event => {
            setWind(event.target.value as HolmanUnits['wind'] | ''); setConfirmedUnits(false)
          }}><option value="">Choose wind units</option><option value="km/h">km/h</option>
            <option value="m/s">m/s</option><option value="mph">mph</option><option value="kn">knots</option></select></label>
        </div>
        <label className="garden-weather-check"><input type="checkbox" checked={confirmedUnits}
          onChange={event => setConfirmedUnits(event.target.checked)} /> I’ve checked the station’s units</label>
        {preview?.error && <p role="alert">{preview.error}</p>}
        {plan && <>
          <p role="status">{newCount} new · {duplicateCount} already saved · {conflicts.length} conflicts</p>
          {conflicts.length > 0 && <details><summary>Review dates with different saved readings</summary>
            <ul>{conflicts.map(day => <li key={day.date}>{formatWeatherDate(day.date)}</li>)}</ul>
            <p>Those dates will be left as they are. Use a correction if a saved value needs changing.</p>
          </details>}
          <details><summary>See the first daily values</summary><ul>
            {plan.slice(0, 5).map(day => <li key={day.date}>{formatWeatherDate(day.date)} · Rain: {day.original.rainfallMm ?? '—'} mm
              {' · '}Maximum: {day.original.maxTemperatureC ?? '—'} °C</li>)}
          </ul></details>
        </>}
        <div><button type="submit" className="journal-add-button" disabled={!newCount || !confirmedUnits}>
          {newCount ? `Import ${newCount} new ${newCount === 1 ? 'day' : 'days'}` : 'Import new days'}
        </button></div>
      </form>
    </>}
  </section>
}
