import { useEffect, useState } from 'react'
import type { GardenWeatherLocation } from '../../types'
import { findWeatherLocations, loadSharedLocalForecast, OPEN_METEO_SOURCE, supportsLocalForecast } from '../../utils/localWeatherForecast'
import type { LocalWeatherForecast } from '../../utils/localWeatherForecast'
import { BOM_LOCATION_FINDER, BOM_QUEENSLAND_OBSERVATIONS, parseBomWeatherUrl } from '../../utils/bomWeatherLink'
import { formatWeatherDate, formatWeatherLocalTime } from '../../utils/recordDate'

interface Props {
  bomUrl?: string
  location?: GardenWeatherLocation
  automaticWeatherError?: boolean
  onSaveBomLink: (url?: string) => void
  onSaveLocation: (location?: GardenWeatherLocation) => void
}

function value(number: number | undefined, unit: string) {
  return number === undefined ? '—' : `${number} ${unit}`
}

export default function LocalWeatherPanel({ bomUrl, location, automaticWeatherError, onSaveBomLink, onSaveLocation }: Props) {
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<GardenWeatherLocation[]>([])
  const [forecast, setForecast] = useState<LocalWeatherForecast | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [bomDraft, setBomDraft] = useState(bomUrl ?? '')
  const [bomStatus, setBomStatus] = useState('')
  const forecastAvailable = supportsLocalForecast()
  let officialLink: string | undefined
  try { officialLink = parseBomWeatherUrl(bomUrl ?? '') } catch { /* Use the homepage for an invalid saved link. */ }

  useEffect(() => {
    if (!forecastAvailable || !location?.autoLoad) return
    let active = true
    void loadSharedLocalForecast(location).then(next => {
      if (active) setForecast(next)
    }, () => {
      if (active) setNotice('Forecast unavailable. Try again or check the Bureau’s official forecast.')
    })
    return () => { active = false }
  }, [location, forecastAvailable])

  function chooseLocation(next: GardenWeatherLocation) {
    onSaveLocation({ ...next, autoLoad: location?.autoLoad })
    setForecast(null)
    setMatches([])
    setNotice(location?.autoLoad ? '' : 'Forecast location saved.')
  }

  async function search() {
    setBusy(true)
    setNotice('')
    setMatches([])
    try {
      const next = await findWeatherLocations(query)
      setMatches(next)
      if (!next.length) setNotice('No Australian matches. Try another suburb or postcode.')
    } catch {
      setNotice('Location lookup is unavailable. You can still open the Bureau’s official page below.')
    } finally { setBusy(false) }
  }

  async function getForecast() {
    if (!location) return
    setBusy(true)
    setNotice('')
    setForecast(null)
    try { setForecast(await loadSharedLocalForecast(location)) }
    catch { setNotice('Forecast unavailable. Try again or check the Bureau’s official forecast.') }
    finally { setBusy(false) }
  }

  function useDeviceLocation() {
    if (!navigator.geolocation) {
      setNotice('Device location is unavailable. Search for your suburb or postcode instead.')
      return
    }
    setBusy(true)
    setNotice('Waiting for device location…')
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      chooseLocation({
        label: 'Approximate device location',
        latitude: Number(coords.latitude.toFixed(2)),
        longitude: Number(coords.longitude.toFixed(2)),
      })
      setBusy(false)
    }, () => {
      setNotice('Could not get device location. Search for your suburb or postcode instead.')
      setBusy(false)
    }, { enableHighAccuracy: false, timeout: 8000, maximumAge: 300_000 })
  }

  return <section className="garden-weather-paper">
    <h2>Local forecast</h2>
    {forecastAvailable && <>
      {!location && <p>Choose an Open-Meteo location to get local weather. Your saved BOM link is separate.</p>}
      <p>GOM remembers your chosen location. Suburb search sends your search term to Open-Meteo. Forecasts use approximate coordinates.</p>
      <form className="garden-weather-fields" onSubmit={event => { event.preventDefault(); void search() }}>
        <label>Australian suburb or postcode<input disabled={busy} value={query} maxLength={80}
          onChange={event => setQuery(event.target.value)} /></label>
        <div className="garden-weather-actions">
          <button type="submit" className="secondary-button" disabled={busy || query.trim().length < 2}>Find location</button>
          <button type="button" className="secondary-button" disabled={busy} onClick={useDeviceLocation}>Use device location</button>
        </div>
      </form>
      {matches.length > 0 && <ul>{matches.map(item =>
        <li key={`${item.label}:${item.latitude}:${item.longitude}`}><button type="button" className="text-button"
          disabled={busy} onClick={() => chooseLocation(item)}>{item.label}</button></li>)}</ul>}
      {location && <div className="garden-weather-actions"><strong>{location.label}</strong>
        <button type="button" className="secondary-button" disabled={busy} onClick={getForecast}>{busy ? 'Loading…' : 'Get forecast'}</button>
        <button type="button" className="text-button" disabled={busy} onClick={() => { onSaveLocation(); setForecast(null); setNotice('Location cleared.') }}>Clear location</button>
      </div>}
      {location && <label className="garden-weather-option">
        <input type="checkbox" checked={location.autoLoad ?? false} disabled={busy} onChange={event => {
          setNotice('')
          onSaveLocation({ ...location, autoLoad: event.target.checked })
        }} />
        Automatically show forecasts and save recent completed days as Open-Meteo estimates
      </label>}
      {automaticWeatherError && <p role="status">Automatic weather could not be updated. GOM will retry while it is open.</p>}
      {notice && <p role="status">{notice}</p>}
      {forecast && <>
        <h3>Current modelled conditions</h3>
        <p><time dateTime={forecast.current.time}>{formatWeatherLocalTime(forecast.current.time)}</time> · Local time</p>
        <dl className="garden-weather-metrics">
          <div><dt>Temperature</dt><dd>{value(forecast.current.temperature, '°C')}</dd></div>
          <div><dt>Humidity</dt><dd>{value(forecast.current.humidity, '%')}</dd></div>
          <div><dt>Wind</dt><dd>{value(forecast.current.wind, 'km/h')}</dd></div>
          <div><dt>Pressure</dt><dd>{value(forecast.current.pressure, 'hPa')}</dd></div>
        </dl>
        {forecast.hours.length > 0 && <details><summary>Hourly forecast</summary>
          <ul>{forecast.hours.map(hour => <li key={hour.time}><time dateTime={hour.time}>{formatWeatherLocalTime(hour.time)}</time> · {value(hour.temperature, '°C')}
            {' · '}{value(hour.rainChance, '%')} chance of precipitation</li>)}</ul>
        </details>}
        <h3>Five-day forecast</h3>
        <ul>{forecast.days.map(day => <li key={day.date}><strong><time dateTime={day.date}>{formatWeatherDate(day.date)}</time></strong> · {value(day.min, '°C')} to {value(day.max, '°C')}
          {' · '}Precipitation {value(day.rain, 'mm')} · {value(day.rainChance, '%')} chance</li>)}</ul>
        <p>Forecast by <a href={OPEN_METEO_SOURCE} target="_blank" rel="noreferrer">Open-Meteo</a>. Forecasts are separate from saved station readings.</p>
      </>}
    </>}
    <h3>Official Bureau forecast and observations</h3>
    <div className="garden-weather-actions">
      <a className="text-button" href={officialLink ?? BOM_LOCATION_FINDER} target="_blank" rel="noreferrer">
        {officialLink ? 'Open saved BOM location' : 'Open the BOM homepage'}</a>
      <a className="text-button" href={BOM_QUEENSLAND_OBSERVATIONS} target="_blank" rel="noreferrer">Queensland observations</a>
    </div>
    <details><summary>Choose your BOM location link</summary>
      <form className="garden-weather-fields" onSubmit={event => {
        event.preventDefault()
        try {
          const url = parseBomWeatherUrl(bomDraft)
          onSaveBomLink(url)
          setBomStatus(url ? 'Location link saved.' : 'Location link cleared.')
        } catch { setBomStatus('Enter a full https://www.bom.gov.au link.') }
      }}>
        <label>BOM location URL<input type="text" inputMode="url" value={bomDraft} placeholder="https://www.bom.gov.au/…"
          onChange={event => setBomDraft(event.target.value)} /></label>
        <div><button type="submit" className="secondary-button">Save location link</button></div>
        {bomStatus && <p role="status">{bomStatus}</p>}
      </form>
    </details>
  </section>
}
