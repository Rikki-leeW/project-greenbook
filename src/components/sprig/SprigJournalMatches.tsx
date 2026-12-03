import { useEffect, useRef, useState } from 'react'
import type { GardenData, GardenEvent } from '../../types'
import { formatWeatherDate, isCalendarDate } from '../../utils/recordDate'
import { sprigJournalText } from '../../utils/sprigJournalMatches'
import { findRelatedSprigEntries, sprigModelAvailability } from '../../utils/sprigModel'
import ObservationWeatherContext from '../weather/ObservationWeatherContext'

export default function SprigJournalMatches({ question, exact, candidates, garden, onOpenEvent, onOpenReading }: {
  question: string
  exact: GardenEvent[]
  candidates: GardenEvent[]
  garden: GardenData
  onOpenEvent: (id: string) => void
  onOpenReading: (id: string) => void
}) {
  const [aiMatches, setAiMatches] = useState<GardenEvent[]>()
  const [progress, setProgress] = useState('')
  const [status, setStatus] = useState('')
  const [available, setAvailable] = useState<boolean>()
  const active = useRef<AbortController | null>(null)

  useEffect(() => {
    let mounted = true
    void sprigModelAvailability().then(result => { if (mounted) setAvailable(result !== 'unavailable') })
    return () => { mounted = false; active.current?.abort() }
  }, [])

  async function lookForSimilar() {
    if (active.current || !candidates.length) return
    const controller = new AbortController()
    active.current = controller
    setProgress('Checking on-device AI…')
    setStatus('')
    const labels = new Map(garden.plantStories.map(plant => [plant.id, plant.displayName]))
    try {
      const indexes = await findRelatedSprigEntries(question, candidates.map(event =>
        [event.date.slice(0, 10), ...(event.plantStoryIds ?? []).map(id => labels.get(id)), sprigJournalText(event).slice(0, 260)]
          .filter(Boolean).join(' · ').slice(0, 350)), controller.signal, message => {
        if (!controller.signal.aborted) setProgress(message)
      })
      if (!controller.signal.aborted) {
        setAiMatches(indexes.map(index => candidates[index]))
        if (!indexes.length) setStatus('AI did not find a clear match in the available Journal excerpts.')
      }
    } catch {
      if (!controller.signal.aborted) setStatus('Sprig couldn’t check these excerpts with AI. The saved matches are still here.')
    } finally {
      if (active.current === controller) {
        active.current = null
        setProgress('')
      }
    }
  }

  const directIds = new Set(exact.map(event => event.id))
  const matches = [...exact.map(event => ({ event, ai: false })),
    ...(aiMatches ?? []).filter(event => !directIds.has(event.id)).map(event => ({ event, ai: true }))]
  const reads = garden.weatherReadings ?? []

  return <section className="ask-sprig-journal" aria-label="Related Journal entries">
    <h3>Related Journal entries</h3>
    {!matches.length && <p>There are no clear matches in the Journal yet.</p>}
    {matches.length > 0 && <div className="sprig-smart-insight-list">{matches.map(({ event, ai }) => {
      const date = event.date.slice(0, 10)
      const plants = garden.plantStories.filter(plant => event.plantStoryIds?.includes(plant.id))
      return <article className="sprig-smart-insight" key={event.id}>
        <p className="sprig-smart-eyebrow">{formatWeatherDate(date)}{ai && ' · Similar wording found with AI'}</p>
        <h4><button type="button" className="text-button" onClick={() => onOpenEvent(event.id)}>{event.title}</button></h4>
        {plants.length > 0 && <p>{plants.map(plant => {
          const start = (plant.sownDate ?? plant.plantedDate).slice(0, 10)
          const age = isCalendarDate(start) ? (Date.parse(date) - Date.parse(start)) / 86_400_000 : -1
          return age >= 0 ? `${plant.displayName} (${age} ${age === 1 ? 'day' : 'days'} old)` : plant.displayName
        }).join(' · ')}</p>}
        {(event.notes || event.treatmentReason) && <p>{(event.notes || event.treatmentReason)?.slice(0, 300)}</p>}
        <ObservationWeatherContext event={event} events={garden.events} readings={reads} plants={garden.plantStories}
          places={garden.growingPlaces} onOpenReading={onOpenReading} onOpenEvent={onOpenEvent} includeAnyObservation />
      </article>
    })}</div>}
    {candidates.length > 0 && available && <div className="ask-sprig-journal-action">
      <button type="button" className="secondary-button" disabled={Boolean(progress)} onClick={() => void lookForSimilar()}>
        Look for similar wording with AI
      </button>
      <p>Sprig checks up to {candidates.length} Journal {candidates.length === 1 ? 'excerpt' : 'excerpts'} on this device.</p>
    </div>}
    {progress && <div className="ask-sprig-progress"><p role="status">{progress}</p>
      <button type="button" className="text-button" onClick={() => {
        active.current?.abort(); active.current = null; setProgress('')
      }}>Stop</button></div>}
    {status && <p role="status">{status}</p>}
  </section>
}
