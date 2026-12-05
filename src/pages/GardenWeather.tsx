import { useState } from 'react'
import type { FormEvent } from 'react'
import FunctionPageTemplate from '../components/templates/FunctionPageTemplate'
import StationWorkbookImport from '../components/weather/StationWorkbookImport'
import WeatherStationPanel from '../components/weather/WeatherStationPanel'
import LocalWeatherPanel from '../components/weather/LocalWeatherPanel'
import WeatherRangeView from '../components/weather/WeatherRangeView'
import WeatherDateShortcuts from '../components/weather/WeatherDateShortcuts'
import WeatherRangeSummary from '../components/weather/WeatherRangeSummary'
import SprigPhotoPicker from '../components/photos/SprigPhotoPicker'
import SprigPhotoGallery from '../components/photos/SprigPhotoGallery'
import type { GardenData, GardenWeatherLocation, GardenWeatherReading, SprigPhotoMetadata, WeatherMeasurements, WeatherMetric } from '../types'
import type { AppPage } from '../types/navigation'
import {
  WEATHER_MANUAL_METRICS, WEATHER_METRICS, WEATHER_SOURCE_GUIDANCE, addHistoricalWeather, correctWeatherReading,
  dailyWeatherReading, effectiveWeatherMeasurements, groupWeatherReadings,
  localWeatherDate, saveWeatherReading, weatherReadingLabel, weatherSeriesKey,
} from '../utils/weatherReadings'
import { downloadWeatherCsv, downloadWeatherXlsx } from '../utils/weatherExport'
import { printDocument } from '../utils/exportUtils'
import { formatWeatherDate } from '../utils/recordDate'
import { OPEN_METEO_HISTORICAL_SOURCE, shiftWeatherDate, supportsLocalForecast } from '../utils/localWeatherForecast'
import '../css/pages/garden-weather.css'

interface Props {
  gardenData: GardenData
  selectedId: string | null
  journeyBackLabel?: string | null
  onBack?: () => void
  onNavigate: (page: AppPage) => void
  onSelect: (id: string | null) => void
  onSave: (readings: GardenWeatherReading[]) => void
  onSaveBomLink: (url: string | undefined) => void
  onSaveWeatherLocation: (location: GardenWeatherLocation | undefined) => void
  automaticWeatherError?: boolean
  onOpenInvestigation: (id: string) => void
}

interface ReadingDraft {
  date: string
  sourceName: string
  growingPlaceId: string
  notes: string
  measurements: Partial<Record<WeatherMetric, string>>
  photoUrls: string[]
  photoMetadata: Array<SprigPhotoMetadata | undefined>
}

const numberFormat = new Intl.NumberFormat('en-AU', { maximumFractionDigits: 2 })
const timestampFormat = new Intl.DateTimeFormat('en-AU', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
})

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Sprig could not save the weather record.'
}

function showValue(value?: number, unit?: string): string {
  return value === undefined ? 'Not recorded' : `${numberFormat.format(value)}${unit ? ` ${unit}` : ''}`
}

export default function GardenWeather({
  gardenData, selectedId, journeyBackLabel, onBack, onNavigate, onSelect, onSave, onSaveBomLink, onSaveWeatherLocation, automaticWeatherError, onOpenInvestigation,
}: Props) {
  const readings = gardenData.weatherReadings ?? []
  const selected = readings.find(reading => reading.id === selectedId)
  const places = new Map(gardenData.growingPlaces.map(place => [place.id, place.name]))
  const placeName = (id?: string) => id ? places.get(id) ?? 'Former Growing Place' : 'General garden weather'
  const [editor, setEditor] = useState<ReadingDraft | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [rangeRevision, setRangeRevision] = useState(0)
  const [seriesFilter, setSeriesFilter] = useState('')
  const [heatInput, setHeatInput] = useState('')
  const [visibleCount, setVisibleCount] = useState(40)
  const [metric, setMetric] = useState<WeatherMetric>('rainfallMm')
  const [correctionMode, setCorrectionMode] = useState<'value' | 'missing' | 'original'>('value')
  const [correctionValue, setCorrectionValue] = useState('')
  const [correctionReason, setCorrectionReason] = useState('')

  const series = groupWeatherReadings(readings)
  const seriesLabel = (reading: GardenWeatherReading) => reading.growingPlaceId
    ? `${reading.sourceName} · ${placeName(reading.growingPlaceId)}` : reading.sourceName
  const badRange = Boolean(from && to && from > to)
  const matchingReadings = badRange ? [] : readings.filter(reading =>
    (!seriesFilter || seriesFilter === weatherSeriesKey(reading)) &&
    (!from || reading.date >= from) && (!to || reading.date <= to))
    .sort((a, b) => b.date.localeCompare(a.date) || a.sourceName.localeCompare(b.sourceName))
  const summaryRange = { from: from || matchingReadings.at(-1)?.date || '', to: to || matchingReadings[0]?.date || '' }
  const heatLimit = heatInput.trim() && Number.isFinite(Number(heatInput)) ? Number(heatInput) : undefined
  const existingSources = [...new Set(readings.map(reading => reading.sourceName))].sort()
  const linkedInvestigations = selected ? (gardenData.gardenInvestigations ?? []).filter(investigation =>
    investigation.evidence.some(item => item.source.targetType === 'weather-reading' && item.source.targetId === selected.id)) : []
  const originalContext = selected?.originalContext
  const contextChanged = originalContext && (originalContext.date !== selected?.date ||
    originalContext.sourceName !== selected?.sourceName || originalContext.growingPlaceId !== selected?.growingPlaceId)
  const readingMetrics = selected?.stationImport ? WEATHER_METRICS.filter(field =>
    selected.original[field.id] !== undefined || selected.corrections.some(entry => entry.metric === field.id)) : WEATHER_MANUAL_METRICS

  function openEditor(reading?: GardenWeatherReading) {
    setError('')
    setNotice('')
    setEditor({
      date: reading?.date ?? localWeatherDate(), sourceName: reading?.sourceName ?? '',
      growingPlaceId: reading?.growingPlaceId ?? '', notes: reading?.notes ?? '', measurements: {},
      photoUrls: reading?.photoUrls ?? [], photoMetadata: reading?.photoMetadata ?? [],
    })
  }

  function submitReading(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor) return
    setError('')
    try {
      const original: WeatherMeasurements = {}
      for (const field of WEATHER_MANUAL_METRICS) {
        const value = editor.measurements[field.id]
        if (value?.trim()) original[field.id] = Number(value)
      }
      const next = saveWeatherReading(readings, {
        date: String(new FormData(event.currentTarget).get('weather-date') ?? ''),
        sourceName: editor.sourceName, growingPlaceId: editor.growingPlaceId || undefined,
        notes: editor.notes, original, photoUrls: editor.photoUrls, photoMetadata: editor.photoMetadata,
      }, selected)
      onSave(next)
      setEditor(null)
      if (!selected) onSelect(next.at(-1)?.id ?? null)
      else setNotice('Reading details updated.')
    } catch (cause) {
      setError(errorText(cause))
    }
  }

  function submitCorrection(event: FormEvent) {
    event.preventDefault()
    if (!selected) return
    setError('')
    try {
      const value = correctionMode === 'original' ? selected.original[metric] ?? null
        : correctionMode === 'missing' ? null : correctionValue.trim() ? Number(correctionValue) : NaN
      onSave(correctWeatherReading(readings, selected.id, { metric, value, reason: correctionReason }))
      setCorrectionValue('')
      setCorrectionReason('')
      setNotice('Correction saved. The original is still in the record.')
    } catch (cause) {
      setError(errorText(cause))
    }
  }

  function removeReading(reading: GardenWeatherReading) {
    if (!window.confirm('Delete this weather record and its corrections? Linked investigations will be kept.')) return
    onSave(readings.filter(item => item.id !== reading.id))
    onSelect(null)
  }

  async function exportExcel(records: GardenWeatherReading[]) {
    setExporting(true)
    setExportError('')
    try { await downloadWeatherXlsx(records, placeName) }
    catch { setExportError('The Excel export could not be created. Try again or use CSV.') }
    finally { setExporting(false) }
  }

  return <FunctionPageTemplate activePage="weather" pageId="garden-weather-top" onNavigate={onNavigate}
    className="garden-category-page garden-weather-page" eyebrow="Garden Weather"
    title={selected ? weatherReadingLabel(selected) : 'Weather and growing conditions'}
    intro={selected ? placeName(selected.growingPlaceId) : 'Keep a dated record of what you measured or noticed in your garden.'}
    journeyBackLabel={journeyBackLabel} onJourneyBack={onBack} homeLabel={selected ? 'All weather records' : undefined}
    onHome={selected ? () => onSelect(null) : undefined}
    headerActions={!selected && !editor && !importOpen && <>
      <button type="button" className="journal-add-button" onClick={() => openEditor()}>Add a weather reading</button>
      <button type="button" className="secondary-button" onClick={() => { setImportOpen(true); setNotice('') }}>Import station workbook</button>
    </>}>
    <section className="garden-weather-print">
      <h2>Garden Weather</h2>
      <p>{selected ? formatWeatherDate(selected.date) : `${from ? formatWeatherDate(from) : 'First saved day'} to ${to ? formatWeatherDate(to) : 'Latest saved day'}`}</p>
      {!selected && <p>{matchingReadings.length} daily readings</p>}
      <table>
        <thead><tr><th>Date</th><th>Source and site</th><th>Rain (mm)</th><th>Low (°C)</th><th>High (°C)</th><th>Humidity (%)</th><th>Notes</th></tr></thead>
        <tbody>{(selected ? [selected] : matchingReadings).map(reading => {
          const measures = effectiveWeatherMeasurements(reading)
          return <tr key={reading.id}><td>{formatWeatherDate(reading.date)}</td><td>{seriesLabel(reading)}</td>
            <td>{measures.rainfallMm ?? '—'}</td><td>{measures.minTemperatureC ?? '—'}</td>
            <td>{measures.maxTemperatureC ?? '—'}</td><td>{measures.outdoorHumidityAvg ?? '—'}</td>
            <td>{reading.notes}{reading.corrections.length > 0 && <> · Adjusted readings</>}</td></tr>
        })}</tbody>
      </table>
    </section>
    {notice && <p role="status">{notice}</p>}
    {exportError && <p role="alert">{exportError}</p>}
    {editor && <section className="garden-weather-paper">
      <h2>{selected ? 'Edit reading details' : 'Add a daily reading'}</h2>
      <form className="garden-weather-fields" onSubmit={submitReading}>
        <label>Date<input type="date" name="weather-date" required defaultValue={editor.date} /></label>
        <label>Source name<input required value={editor.sourceName} list="weather-source-names" placeholder="Home rain gauge, station or garden notes"
          onChange={event => setEditor({ ...editor, sourceName: event.target.value })} /></label>
        <datalist id="weather-source-names">{existingSources.map(source => <option key={source} value={source} />)}</datalist>
        <p>{WEATHER_SOURCE_GUIDANCE}</p>
        {(places.size > 0 || editor.growingPlaceId) && <details key={selected?.id ?? 'new'} open={Boolean(selected?.growingPlaceId) || undefined}>
          <summary>Assign to a Growing Place (optional)</summary>
          <label>Growing Place<select value={editor.growingPlaceId} onChange={event => setEditor({ ...editor, growingPlaceId: event.target.value })}>
            <option value="">General garden weather</option>
            {editor.growingPlaceId && !places.has(editor.growingPlaceId) &&
              <option value={editor.growingPlaceId}>Former Growing Place</option>}
            {Array.from(places, ([id, name]) => <option value={id} key={id}>{name}</option>)}
          </select></label>
        </details>}
        {!selected ? <>
          <div className="garden-weather-grid">{WEATHER_MANUAL_METRICS.map(field => <label key={field.id}>
            {field.label} ({field.unit})<input type="number" step="any" min={field.min} max={'max' in field ? field.max : undefined}
              value={editor.measurements[field.id] ?? ''} onChange={event => setEditor({
                ...editor, measurements: { ...editor.measurements, [field.id]: event.target.value },
              })} />
          </label>)}</div>
          <p>Use the daily rainfall total. Enter 0 for a measured dry day and leave unmeasured values blank.</p>
        </> : <p>Use a measurement correction to change a value and keep the original.</p>}
        <label>Conditions or notes (optional)<textarea rows={3} value={editor.notes} placeholder="Shade, reflected heat, soil moisture or anything you noticed"
          onChange={event => setEditor({ ...editor, notes: event.target.value })} /></label>
        <SprigPhotoPicker title="Weather photographs" photoUrls={editor.photoUrls} photoMetadata={editor.photoMetadata}
          showPhotoContext photoDateLabel="When was this photograph taken?"
          onChange={photoUrls => setEditor(current => current ? { ...current, photoUrls } : current)}
          onPhotoMetadataChange={photoMetadata => setEditor(current => current ? { ...current, photoMetadata } : current)} />
        {error && <p role="alert">{error}</p>}
        <div className="garden-weather-actions"><button type="submit" className="journal-add-button">Save reading</button>
          <button type="button" className="secondary-button" onClick={() => { setEditor(null); setError('') }}>Cancel</button></div>
      </form>
    </section>}
    {!selected && importOpen && <StationWorkbookImport readings={readings} places={gardenData.growingPlaces}
      onCancel={() => setImportOpen(false)} onSave={next => {
        onSave(next)
        setNotice(`Imported ${next.length - readings.length} daily station records.`)
        setImportOpen(false)
      }} />}
    {!selected && !editor && !importOpen && <>
      <LocalWeatherPanel bomUrl={gardenData.bomWeatherUrl} location={gardenData.weatherLocation}
        onSaveBomLink={onSaveBomLink} onSaveLocation={onSaveWeatherLocation} automaticWeatherError={automaticWeatherError} />
      {!from && !to && !seriesFilter && <WeatherStationPanel readings={readings} placeName={placeName} onOpen={onSelect} />}
      {supportsLocalForecast() && <WeatherRangeView label="Look up and save historical estimates"
        start={shiftWeatherDate(localWeatherDate(), -7)} end={shiftWeatherDate(localWeatherDate(), -1)}
        readings={readings} places={gardenData.growingPlaces} location={gardenData.weatherLocation} onOpen={onSelect}
        onSaveHistory={days => {
          const next = addHistoricalWeather(readings, days)
          if (next.length > readings.length) onSave(next)
          return next.length - readings.length
        }} />}
      <section className="garden-weather-paper">
        <h2>Weather history</h2>
        <p>Exports include the saved readings in this range, including any historical estimates you choose to save.</p>
        <WeatherDateShortcuts range={{ from, to }} onChoose={range => {
          setFrom(range.from)
          setTo(range.to)
          setVisibleCount(40)
          setRangeRevision(revision => revision + 1)
        }} />
        <form key={rangeRevision} onSubmit={event => {
          event.preventDefault()
          const form = new FormData(event.currentTarget)
          setFrom(String(form.get('from') ?? ''))
          setTo(String(form.get('to') ?? ''))
          setVisibleCount(40)
        }}>
        <div className="garden-weather-grid">
          <label>From date<input type="date" name="from" defaultValue={from} /></label>
          <label>To date<input type="date" name="to" defaultValue={to} /></label>
          <label>Reading source<select value={seriesFilter} onChange={event => { setSeriesFilter(event.target.value); setVisibleCount(40) }}>
            <option value="">All saved sources</option>
            {Array.from(series, ([key, group]) => <option key={key} value={key}>{seriesLabel(group[0])}</option>)}
          </select></label>
          <label>Heat threshold (°C, optional)<input type="number" step="any" value={heatInput} onChange={event => setHeatInput(event.target.value)} /></label>
        </div>
        <div className="garden-weather-actions">
          <button type="submit" className="secondary-button">Apply date range</button>
          <button type="button" className="text-button" onClick={() => {
            setFrom(''); setTo(''); setSeriesFilter(''); setHeatInput(''); setVisibleCount(40)
            setRangeRevision(rangeRevision + 1)
          }}>Clear filters</button>
          <button type="button" className="secondary-button" disabled={!matchingReadings.length}
            onClick={() => downloadWeatherCsv(matchingReadings, placeName)}>Download CSV</button>
          <button type="button" className="secondary-button" disabled={!matchingReadings.length || exporting}
            onClick={() => void exportExcel(matchingReadings)}>{exporting ? 'Preparing Excel…' : 'Download Excel'}</button>
          <button type="button" className="secondary-button" disabled={!matchingReadings.length} onClick={printDocument}>Print or save as PDF</button>
        </div>
        </form>
        {badRange && <p role="alert">Choose an end date on or after the start date.</p>}
        {matchingReadings.length > 0 && <WeatherRangeSummary key={`${summaryRange.from}:${summaryRange.to}`}
          range={summaryRange} heatLimit={heatLimit} onOpen={onSelect}
          sources={Array.from(groupWeatherReadings(matchingReadings), ([key, group]) => ({
            key, label: seriesLabel(group[0]), days: group.map(dailyWeatherReading), estimated: Boolean(group[0].historicalEstimate),
          }))} />}
      </section>
      {(from || to || seriesFilter) && <WeatherStationPanel readings={matchingReadings} placeName={placeName} onOpen={onSelect} />}
      <section className="garden-weather-paper">
        <h2>Daily readings</h2>
        {!matchingReadings.length && <p>{readings.length ? 'No readings match these filters.' : 'Add a reading or a dated note about growing conditions to get started.'}</p>}
        {matchingReadings.slice(0, visibleCount).map(reading => <article className="garden-weather-row" key={reading.id}>
          <h3>{formatWeatherDate(reading.date)}</h3><p>{seriesLabel(reading)}</p>
          <button type="button" className="open-detail-control"
            aria-label={`Open reading: ${weatherReadingLabel(reading, placeName(reading.growingPlaceId))}`}
            onClick={() => onSelect(reading.id)}>Open</button>
        </article>)}
        {matchingReadings.length > visibleCount && <button type="button" className="secondary-button"
          onClick={() => setVisibleCount(visibleCount + 40)}>Show more readings</button>}
      </section>
    </>}
    {selected && !editor && <>
      <section className="garden-weather-paper">
        <h2>Daily measurements</h2>
        <dl className="garden-weather-metrics">{readingMetrics.map(field => {
          const corrected = selected.corrections.some(entry => entry.metric === field.id)
          return <div key={field.id}><dt>{field.label}</dt>
            <dd>{showValue(effectiveWeatherMeasurements(selected)[field.id], field.unit)}</dd>
            {corrected && <dd>Original: {showValue(selected.original[field.id], field.unit)}</dd>}
          </div>
        })}</dl>
        {selected.notes && <p className="garden-weather-notes">{selected.notes}</p>}
        {selected.historicalEstimate && <p>Historical estimate for {selected.historicalEstimate.locationLabel} ·{' '}
          <a href={OPEN_METEO_HISTORICAL_SOURCE} target="_blank" rel="noreferrer">Open-Meteo Historical Weather API</a></p>}
        {selected.stationImport && <details><summary>Original workbook values</summary>
          <p>{selected.stationImport.fileName} · {formatWeatherDate(selected.originalContext.date)}. Values below use the units you confirmed on import.</p>
          <dl className="garden-weather-metrics">{WEATHER_METRICS.filter(field => selected.stationImport?.raw[field.id] !== undefined)
            .map(field => {
              const imported = selected.stationImport!
              const unit = field.id.startsWith('wind') ? imported.units.wind : field.id.startsWith('pressure') ? imported.units.pressure
                : field.id === 'rainfallMm' ? imported.units.rainfall : field.id.toLowerCase().includes('temperature')
                  ? `°${imported.units.temperature}` : field.unit
              return <div key={field.id}><dt>{field.label}</dt><dd>{showValue(imported.raw[field.id], unit)}</dd></div>
            })}</dl>
        </details>}
        {contextChanged && <p>Originally recorded as {originalContext.sourceName} · {formatWeatherDate(originalContext.date)}
          {' · '}{placeName(originalContext.growingPlaceId)}</p>}
        <div className="garden-weather-actions">
          <button type="button" className="secondary-button" onClick={() => openEditor(selected)}>Edit reading details</button>
          <button type="button" className="secondary-button" onClick={() => downloadWeatherCsv([selected], placeName)}>Download CSV</button>
          <button type="button" className="secondary-button" disabled={exporting}
            onClick={() => void exportExcel([selected])}>{exporting ? 'Preparing Excel…' : 'Download Excel'}</button>
          <button type="button" className="secondary-button" onClick={printDocument}>Print or save as PDF</button>
          <button type="button" className="text-button" onClick={() => removeReading(selected)}>Delete reading</button>
        </div>
      </section>
      <section className="garden-weather-paper">
        <h2>Weather photographs</h2>
        {!!selected.photoUrls?.length && <SprigPhotoGallery photoUrls={selected.photoUrls} title="Weather photographs"
          photoAltPrefix="Weather photograph" showDurationUnitPicker={false}
          photoContexts={selected.photoUrls.map((_, index) => {
            const photo = selected.photoMetadata?.[index]
            if (!photo) return
            return { heading: photo.title,
              detail: [photo.photoDate && formatWeatherDate(photo.photoDate), photo.notes].filter(Boolean).join(' · ') }
          })} />}
        <button type="button" className="text-button" onClick={() => openEditor(selected)}>
          {selected.photoUrls?.length ? 'Edit weather photographs' : 'Add weather photographs'}
        </button>
      </section>
      <section className="garden-weather-paper">
        <h2>Corrections</h2>
        <p>Correct a single measurement, mark it unavailable or restore the original value. The history keeps the reason and time.</p>
        {!!selected.corrections.length && <ol>{selected.corrections.map(entry => {
          const field = WEATHER_METRICS.find(item => item.id === entry.metric)
          return <li key={entry.id}><strong>{field?.label}: {showValue(entry.value ?? undefined, field?.unit)}</strong>
            {' · '}{timestampFormat.format(new Date(entry.recordedAt))}<p>{entry.reason}</p></li>
        })}</ol>}
        <details><summary>Add a measurement correction</summary>
          <form className="garden-weather-fields" onSubmit={submitCorrection}>
            <label>Measurement<select value={metric} onChange={event => setMetric(event.target.value as WeatherMetric)}>
              {(selected.stationImport ? WEATHER_METRICS : WEATHER_MANUAL_METRICS)
                .map(field => <option key={field.id} value={field.id}>{field.label} ({field.unit})</option>)}
            </select></label>
            <label>Correction type<select value={correctionMode}
              onChange={event => setCorrectionMode(event.target.value as typeof correctionMode)}>
              <option value="value">Enter corrected value</option><option value="missing">Mark as unavailable</option>
              <option value="original">Restore original value</option>
            </select></label>
            {correctionMode === 'value' && <label>Corrected value<input required type="number" step="any" value={correctionValue}
              onChange={event => setCorrectionValue(event.target.value)} /></label>}
            <label>Reason<input required value={correctionReason} onChange={event => setCorrectionReason(event.target.value)} /></label>
            {error && <p role="alert">{error}</p>}
            <div><button type="submit" className="journal-add-button">Save correction</button></div>
          </form>
        </details>
      </section>
      <section className="garden-weather-paper">
        <h2>Investigations</h2>
        <p>To use this reading as evidence, open an Investigation and choose it under “Link a garden record”.</p>
        {linkedInvestigations.length > 0 && <ul>{linkedInvestigations.map(item => <li key={item.id}>
          <button type="button" className="text-button" onClick={() => onOpenInvestigation(item.id)}>{item.title}</button>
        </li>)}</ul>}
      </section>
    </>}
  </FunctionPageTemplate>
}
