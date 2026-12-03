import type useHistoricalWeather from '../../hooks/useHistoricalWeather'

interface Props {
  archive: ReturnType<typeof useHistoricalWeather>
  label?: string
  onSetLocation?: () => void
  buttonClassName?: string
  emptyMessage?: string
}

export default function HistoricalWeatherAction({
  archive, label = 'Look up historical weather', onSetLocation, buttonClassName = 'text-button',
  emptyMessage = 'No historical estimates are available for these dates yet.',
}: Props) {
  if (!archive.available || !archive.validRange) return null
  if (!archive.hasLocation) return onSetLocation
    ? <button type="button" className={buttonClassName} onClick={onSetLocation}>Set a location in Garden Weather</button>
    : <p>Set a location in Garden Weather to look up older weather.</p>
  if (archive.status === 'loading') return <p role="status">Loading historical weather…</p>
  if (archive.status === 'ready' && archive.days?.length) return null
  const empty = archive.status === 'ready'
  return <div className="garden-weather-actions">
    {archive.status === 'error' && <p role="status">Historical weather is unavailable for these dates.</p>}
    {empty && <p role="status">{emptyMessage}</p>}
    <button type="button" className={buttonClassName} onClick={() => void archive.load()}>
      {archive.status === 'error' ? 'Retry historical weather' : label}
    </button>
  </div>
}
