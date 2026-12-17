import type { GardenData, GardenPlan } from '../../types'
import type { CalendarItem } from '../../utils/calendarUtils'
import { shiftDay } from './fieldGuideUtils'

interface Props {
  day: string
  garden: GardenData
  items: CalendarItem[]
  onSelectDay: (day: string) => void
  onOpenPlan: (plan: GardenPlan) => void
  onOpenEvent: (id: string) => void
  onOpenHarvest: (id: string) => void
  onOpenPlant: (id: string) => void
  onOpenPurchase: (id: string) => void
}
const displayDate = (day: string) => new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(day + 'T12:00:00'))

export default function GardenWeek({ day, garden, items, onSelectDay, onOpenPlan, onOpenEvent, onOpenHarvest, onOpenPlant, onOpenPurchase }: Props) {
  const weekday = new Date(day + 'T12:00:00').getDay()
  const start = shiftDay(day, -((weekday + 6) % 7))
  const end = shiftDay(start, 6)
  const inWeek = (date: string) => date >= start && date <= end
  const plans = (garden.plans ?? []).filter(plan => inWeek(plan.date)).sort((a, b) => a.date.localeCompare(b.date))
  const recorded = items.filter(item => item.timeType === 'recorded' && inWeek(item.startDate) && item.sourceType !== 'plan')
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
  function openRecord(item: CalendarItem) {
    if (item.sourceType === 'journal') onOpenEvent(item.sourceId)
    else if (item.sourceType === 'harvest') onOpenHarvest(item.sourceId)
    else if (item.sourceType === 'purchase') onOpenPurchase(item.sourceId)
    else if (item.plantStoryIds?.[0]) onOpenPlant(item.plantStoryIds[0])
    else onSelectDay(item.startDate)
  }
  return <section className="field-guide field-week" aria-label="Weekly spread">
    <div className="field-heading"><div><p className="section-label">Weekly spread</p><h3>{displayDate(start)} – {displayDate(end)}</h3></div></div>
    <div className="field-actions">
      <button className="field-button" type="button" onClick={() => onSelectDay(shiftDay(day, -7))}>Previous week</button>
      <button className="field-button" type="button" onClick={() => onSelectDay(shiftDay(day, 7))}>Next week</button>
    </div>
    <div className="field-week-pages">
      <div><h4>Plan to</h4>{plans.length ? <ul>{plans.map(plan => <li key={plan.id}><button className="field-button" type="button" onClick={() => onOpenPlan(plan)}>{plan.title}</button><small>{displayDate(plan.date)} · {plan.status === 'recorded' ? 'Recorded' : plan.status === 'not-done' ? 'Skipped' : 'Planned'}</small></li>)}</ul> : <p>No plans this week.</p>}</div>
      <div><h4>Did do</h4>{recorded.length ? <ul>{recorded.map(item => <li key={item.id}><button className="field-button" type="button" onClick={() => openRecord(item)}>{item.title}</button><small>{displayDate(item.startDate)}{item.sourceLabel && ` · ${item.sourceLabel}`}</small></li>)}</ul> : <p>No activities recorded this week.</p>}</div>
    </div>
  </section>
}
