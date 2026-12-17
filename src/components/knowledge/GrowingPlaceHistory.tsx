import { useState } from 'react'
import type { PlaceHistoryEntry, PlaceHistoryTarget } from '../../utils/growingPlaceHistory'
import { formatWeatherDate } from '../../utils/recordDate'

export default function GrowingPlaceHistory({ entries, onOpen }: {
  entries: PlaceHistoryEntry[]
  onOpen: (target: PlaceHistoryTarget) => void
}) {
  const [showMore, setShowMore] = useState(false)
  const dated = entries.filter(entry => entry.date)
  const undated = entries.filter(entry => !entry.date)
  const row = (entry: PlaceHistoryEntry) => {
    const target = entry.target
    return <li key={entry.id}>
      {entry.date ? <time dateTime={entry.date}>{entry.approximateDate ? 'Approx. ' : ''}{formatWeatherDate(entry.date)}</time> : 'Date not recorded'}
      {' · '}{entry.kind}{' · '}
      {target ? <button type="button" className="text-button" onClick={() => onOpen(target)}>{entry.title}</button> : <strong>{entry.title}</strong>}
      {entry.detail && <small>{' · '}{entry.detail}</small>}
    </li>
  }

  return <section id="growing-place-history" className="field-guide" aria-labelledby="growing-place-history-title">
    <div className="field-heading"><div><p className="section-label">What happened here</p><h3 id="growing-place-history-title">Place history</h3></div></div>
    <p>Records linked to this place. Changing the shape or position of a map marker doesn’t add a history entry.</p>
    {!entries.length && <p>Nothing is linked to this place yet. Record a change or link a Garden Note, harvest or Journal entry.</p>}
    {!!dated.length && <ul>{(showMore ? dated : dated.slice(0, 8)).map(row)}</ul>}
    {!!undated.length && <>
      <h4>No recorded date</h4>
      <ul>{(showMore ? undated : undated.slice(0, 4)).map(row)}</ul>
    </>}
    {(dated.length > 8 || undated.length > 4) && <button type="button" className="secondary-button" aria-expanded={showMore}
      onClick={() => setShowMore(!showMore)}>{showMore ? 'Show recent place history' : 'Show all place history'}</button>}
  </section>
}
