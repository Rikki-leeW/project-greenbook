import { useEffect, useRef, useState } from 'react'
import type { GardenData } from '../../types'
import type { AppPage } from '../../types/navigation'
import { CLIMATE_KEY, DEFAULT_TODAY_WIDGETS, TODAY_WIDGETS, TODAY_WIDGETS_KEY, dashboardMonth, getTodayWidget, moveTodayWidget, readDashboardClimate, readTodayWidgets,
  saveTodayWidgets, type TodayWidgetId } from '../../utils/todayWidgets'
import { peekSharedLocalForecast, subscribeSharedLocalForecast } from '../../utils/localWeatherForecast'
import { type WateringCheckDraft } from '../../utils/wateringChecks'
import '../../css/today-live-widgets.css'

const byId = new Map(TODAY_WIDGETS.map(item => [item.id, item]))
function Direction({ to }: { to: 'right' | 'up' | 'down' }) {
  const d = to === 'right' ? 'M2 7h9m-3-4 4 4-4 4' : to === 'up' ? 'M7 12V3M3 6l4-4 4 4' : 'M7 2v9m-4-3 4 4 4-4'
  return <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor"
    strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
}
function BotanicalIcon({ id }: { id: TodayWidgetId }) {
  return <svg className="today-widget-art" viewBox="0 0 84 84" aria-hidden="true" focusable="false">
    <circle cx="42" cy="42" r="36" fill="currentColor" opacity=".10" />
    <g stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" fill="none">
      {id === 'sowing' && <>
        <path d="M42 68V42C42 31 49 25 60 21M42 52c-4-10-10-14-19-16M42 42c-1-16 8-24 26-26-1 13-9 21-23 21M42 51C27 53 20 45 18 33c12-2 20 3 23 12M28 68c7-3 21-4 29 0" />
        <path d="m59 31 4-4M31 43l-4-4M54 58l6-3M26 58l-4-2" opacity=".6" />
      </>}
      {id === 'plans' && <>
        <rect x="21" y="23" width="42" height="42" rx="8" />
        <path d="M21 36h42M32 19v10m20-10v10M32 49l5 5 11-12M50 55h5" />
        <path d="M63 48c9-5 11-11 9-18-6 4-9 10-9 17M19 63c-8-1-12-6-13-13 8 1 13 5 14 12" opacity=".6" />
      </>}
      {id === 'harvest' && <>
        <path d="M17 46h50l-9 20H26ZM28 46l2-7c2-5 7-7 12-6 6-1 11 3 13 7l2 6M31 53l4 8m7-8v8m11-8-4 8M43 33c1-8 6-12 13-12-1 7-4 11-12 12M42 33c-1-5-4-7-9-9" />
        <path d="M22 32c-6 1-11-3-12-10 6 1 11 5 12 10M62 34c7 0 12-5 12-10-7-1-11 3-12 10" opacity=".58" />
      </>}
      {id === 'watering-check' && <>
        <path d="M42 16C37 28 27 36 27 46a15 15 0 0 0 30 0c0-10-10-18-15-30Zm-7 33 5 5 9-10M18 65c7-2 15-2 22 0m4 0c7-2 15-2 22 0" />
      </>}
      {id === 'weather' && <>
        <path d="M31 40a13 13 0 1 1 18-15m-24 0-5-5m16-3v-6m-17 24h-6m35-16 4-4" />
        <path d="M29 55h32a8 8 0 0 0 0-16 12 12 0 0 0-23-4 10 10 0 0 0-9 20ZM35 63l-2 5m13-5-2 5m13-5-2 5" />
      </>}
      {id === 'growing' && <>
        <path d="M27 49h30l-5 17H32ZM42 49V31m0 7c-9 1-15-4-15-12 8 0 14 3 15 12Zm0-4c0-10 5-16 15-17 0 8-5 14-15 17ZM22 48h40" />
        <path d="m63 34 4-3m-47 2-4-3M57 60l6-2" opacity=".6" />
      </>}
      {id === 'compost' && <>
        <path d="M24 34h36l-4 30H28Zm-3 0h42l-3-8H24Zm14-8v-6h14v6M42 60V48m0 9c-7 0-11-3-12-8 6-1 10 1 12 8Zm0-4c0-8 4-12 11-13 0 6-4 11-11 13Z" />
      </>}
      {id === 'investigations' && <>
        <circle cx="36" cy="35" r="14" /><path d="m46 45 17 17-4 4-17-17m-7-4c-7-6-4-13 4-17 3 8 0 13-4 17Zm5 11c-7 1-12 6-13 13" />
        <path d="m58 28 5-4m-8 12 7 1" opacity=".6" />
      </>}
      {id === 'next-sowing' && <>
        <path d="M16 60c9-7 18-7 26 0 9-7 17-7 26 0m-40-8 4-8m20 8 4-8M42 51V23m-4 4 4-4 4 4m-15 5c-9 1-13 7-11 13 8 0 13-5 11-13Zm29 0c-9 1-13 7-11 13 8 0 13-5 11-13Z" />
      </>}
      {id === 'trials' && <>
        <path d="M36 20h12m-9 1v17L26 58c-2 3 0 7 4 7h25c4 0 6-4 4-7L45 38V21M32 50h21M42 64V52c0-5 4-8 9-9M42 56c-4-4-9-4-12-3" />
        <path d="m63 44 5-4m-45 2-4-4m38-8 3-6M23 31l-4-5" opacity=".65" />
      </>}
    </g>
  </svg>
}

function CalendarMonth({ date }: { date: Date }) {
  const calendar = dashboardMonth(date)
  return <div className="today-widget-month">
    <time className="today-widget-date" dateTime={calendar.dateKey}>Today: {calendar.spoken}</time>
    <div className="today-widget-month-name" aria-hidden="true">{calendar.month}</div>
    <div className="today-widget-month-grid" aria-hidden="true">
      {calendar.weekdays.map((name, index) => <span className="today-widget-weekday" key={'weekday-' + index}>{name}</span>)}
      {calendar.cells.map((day, index) => <span key={index} className={day === calendar.today ? 'today-widget-current-day' : undefined}>{day}</span>)}
    </div>
  </div>
}

function useDashboardClock(showWeather: boolean) {
  const [clock, setClock] = useState(() => ({ date: new Date(), climate: readDashboardClimate() }))
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    function update() {
      const date = new Date()
      setClock({ date, climate: readDashboardClimate() })
      clearTimeout(timer)
      const nextDay = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime()
      const untilNextDay = Math.max(250, nextDay - date.getTime() + 100)
      timer = setTimeout(update, showWeather ? Math.min(30_000, untilNextDay) : untilNextDay)
    }
    function storage(event: StorageEvent) { if (event.key === CLIMATE_KEY || event.key === null) update() }
    update()
    window.addEventListener('focus', update)
    window.addEventListener('storage', storage)
    document.addEventListener('visibilitychange', update)
    const unsubscribe = showWeather ? subscribeSharedLocalForecast(update) : undefined
    return () => {
      unsubscribe?.()
      clearTimeout(timer)
      window.removeEventListener('focus', update)
      window.removeEventListener('storage', storage)
      document.removeEventListener('visibilitychange', update)
    }
  }, [showWeather])
  return clock
}

export default function TodayLiveWidgets({ garden, onNavigate, onPlanWateringCheck, onOpenPlan }: {
  garden: GardenData
  onNavigate: (page: AppPage) => void
  onPlanWateringCheck: (draft?: WateringCheckDraft) => void
  onOpenPlan: (id: string, date: string) => void
}) {
  const [selected, setSelected] = useState(readTodayWidgets)
  const [draft, setDraft] = useState(selected)
  const [announcement, setAnnouncement] = useState('')
  const [editNote, setEditNote] = useState('')
  const editButton = useRef<HTMLButtonElement>(null)
  const orderTitle = useRef<HTMLHeadingElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const showWeather = selected.includes('weather')
  const { date, climate } = useDashboardClock(showWeather)
  const forecast = showWeather ? peekSharedLocalForecast(garden.weatherLocation) : undefined
  useEffect(() => {
    function refresh(event: StorageEvent) {
      if (event.key === TODAY_WIDGETS_KEY || event.key === null) setSelected(readTodayWidgets())
    }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [])
  function showEditor() {
    setDraft(selected)
    setEditNote('')
    dialog.current?.showModal()
  }
  function toggle(id: TodayWidgetId, focusOrder = false) {
    const next = draft.includes(id) ? draft.filter(item => item !== id) : [...draft, id]
    setDraft(next)
    setEditNote(byId.get(id)!.title + (next.includes(id) ? ' added.' : ' removed.'))
    if (focusOrder) orderTitle.current?.focus()
  }
  function move(id: TodayWidgetId, offset: -1 | 1) {
    const next = moveTodayWidget(draft, id, offset)
    if (next === draft) return
    setDraft(next)
    setEditNote(byId.get(id)!.title + ' moved to position ' + (next.indexOf(id) + 1) + '.')
  }
  return <section className="today-live-widgets" aria-labelledby="today-widgets-heading">
    <div className="today-widgets-head">
      <h2 id="today-widgets-heading">Garden at a glance</h2>
      <button ref={editButton} type="button" className="today-widgets-edit" aria-haspopup="dialog" onClick={showEditor}>
        {selected.length ? 'Customise widgets' : 'Add widgets'}
      </button>
    </div>
    {selected.length ? <ul className="today-widget-grid">
      {selected.map(id => {
        const item = byId.get(id)!
        const view = getTodayWidget(id, garden, date, climate, forecast)
        return <li className={'today-widget today-widget-' + id} key={id} data-widget={id}>
          {id !== 'date-calendar' && <BotanicalIcon id={id} />}
          <h3>{item.title}</h3>
          {id === 'date-calendar' ? <CalendarMonth date={date} /> : <>
            <p className={'today-widget-reading' + (view.compact ? ' today-widget-reading-compact' : '')}><strong aria-hidden={view.value === '—' || undefined}>{view.value}</strong>{view.unit && <span>{view.unit}</span>}</p>
            <p className="today-widget-detail">{view.detail}</p>
          </>}
          {id === 'watering-check' && view.plan && <button type="button" className="today-widget-link today-widget-aux"
            onClick={() => onOpenPlan(view.plan!.id, view.plan!.date)}>Open due check<Direction to="right" /></button>}
          <button type="button" className="today-widget-link" onClick={() => {
            if (id === 'watering-check') { onPlanWateringCheck(); return }
            if (view.anchor) window.location.hash = view.anchor
            onNavigate(item.page)
          }}>{view.action ?? item.action}<Direction to="right" /></button>
        </li>
      })}
    </ul> : <p className="today-widgets-empty">Optional live snapshots of your weather, sowing plans, harvests and more.</p>}
    <p className="today-widget-status" role="status">{announcement}</p>

    <dialog ref={dialog} className="today-widgets-dialog" aria-labelledby="today-widgets-editor-title"
      onClose={() => editButton.current?.focus()}>
      <header>
        <h2 id="today-widgets-editor-title">Choose your live widgets</h2>
        <p>Pick what you want to see at your Garden Gate. These choices stay on this device and don’t change your garden records.</p>
      </header>
      <div className="today-widgets-editor-body">
        <h3>Available widgets</h3>
        <div className="today-widgets-choices">
          {TODAY_WIDGETS.map(item => <label className="today-widget-choice" key={item.id}>
            <input type="checkbox" checked={draft.includes(item.id)} onChange={() => toggle(item.id)} />
            <span><strong>{item.title}</strong><small>{item.description}</small></span>
          </label>)}
        </div>
        <div className="today-widget-order-head">
          <h3 ref={orderTitle} tabIndex={-1}>Widget order at your Garden Gate</h3>
          <button type="button" className="today-widgets-edit" onClick={() => {
            setDraft([...DEFAULT_TODAY_WIDGETS])
            setEditNote('The four default widgets are ready. Save to apply them.')
          }}>Reset defaults</button>
        </div>
        {draft.length === 0 && <p>No widgets selected.</p>}
        <ol className="today-widget-order">
          {draft.map((id, index) => <li key={id}>
            <span>{byId.get(id)!.title}</span>
            <div>
              <button type="button" aria-label={'Move ' + byId.get(id)!.title + ' up'} aria-disabled={index === 0} onClick={() => move(id, -1)}><Direction to="up" /></button>
              <button type="button" aria-label={'Move ' + byId.get(id)!.title + ' down'} aria-disabled={index === draft.length - 1} onClick={() => move(id, 1)}><Direction to="down" /></button>
              <button type="button" aria-label={'Remove ' + byId.get(id)!.title} onClick={() => toggle(id, true)}>Remove</button>
            </div>
          </li>)}
        </ol>
        <p className="today-widget-status" role="status">{editNote}</p>
      </div>
      <footer>
        <button type="button" className="today-widgets-edit" disabled={!draft.length} onClick={() => { setDraft([]); setEditNote('Everything removed from the draft. Save to update your Garden Gate.') }}>Clear all</button>
        <button type="button" className="today-widgets-edit" onClick={() => dialog.current?.close()}>Cancel</button>
        <button type="button" className="today-widgets-save" onClick={() => {
          setSelected(draft)
          const saved = saveTodayWidgets(draft)
          setAnnouncement(saved ? 'Widget choices saved on this device.' : 'Widgets changed for this visit. This device could not save them.')
          dialog.current?.close()
        }}>Save widgets</button>
      </footer>
    </dialog>
  </section>
}
