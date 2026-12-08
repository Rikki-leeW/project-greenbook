import { useState } from 'react'
import type { GardenPlan } from '../types'
import { formatGardenTimingDate } from '../utils/gardenTimingUtils'

interface HarvestCalendarReminderProps {
  cropName?: string
  plantId?: string
  earliestDate?: string
  latestDate?: string
  onAddPlan: (plan: GardenPlan) => void
}

export default function HarvestCalendarReminder({ cropName, plantId, earliestDate, latestDate, onAddPlan }: HarvestCalendarReminderProps) {
  const [chosenDate, setChosenDate] = useState('')
  const [savedIds, setSavedIds] = useState<string[]>([])
  const dates = [...new Set([earliestDate, latestDate].filter((date): date is string => Boolean(date)))].sort()
  if (!dates.length) return null

  const date = dates.includes(chosenDate) ? chosenDate : dates[0]
  const name = cropName?.trim()
  const title = name ? `Check for harvest – ${name}` : 'Check for harvest'
  const id = `harvest-check:${plantId ?? name?.toLowerCase().replace(/\s+/g, ' ') ?? ''}:${date}`
  const saved = savedIds.includes(id)

  function addReminder() {
    onAddPlan({
      id,
      title,
      kind: 'garden-task',
      date,
      plantStoryIds: plantId ? [plantId] : undefined,
      notes: dates.length === 2
        ? `Estimated harvest window: ${formatGardenTimingDate(dates[0])} to ${formatGardenTimingDate(dates[1])}.`
        : 'Check whether the crop is ready around this estimated date.',
      status: 'planned',
      createdAt: new Date().toISOString(),
    })
    setSavedIds(previous => [...previous, id])
  }

  return (
    <details className="harvest-calendar-reminder">
      <summary>Add to GOM Calendar</summary>
      {dates.length > 1 && (
        <label>
          Reminder date
          <select value={date} onChange={event => setChosenDate(event.target.value)}>
            {dates.map(value => <option key={value} value={value}>{formatGardenTimingDate(value)}</option>)}
          </select>
        </label>
      )}
      <button type="button" className="secondary-button" disabled={saved} onClick={addReminder}>
        Add harvest reminder
      </button>
      {saved && <p role="status" className="form-whisper">Added to GOM Calendar for {formatGardenTimingDate(date)}.</p>}
    </details>
  )
}
