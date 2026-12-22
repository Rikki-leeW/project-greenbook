import { useEffect, useRef, useState } from 'react'
import type { GardenData } from '../../types'
import type { AppPage } from '../../types/navigation'
import { CLIMATE_KEY, DEFAULT_TODAY_WIDGETS, TODAY_WIDGETS, TODAY_WIDGETS_KEY, getTodayWidget, moveTodayWidget, readDashboardClimate, readTodayWidgets,
  saveTodayWidgets, type TodayWidgetId } from '../../utils/todayWidgets'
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
      {id === 'trials' && <>
        <path d="M36 20h12m-9 1v17L26 58c-2 3 0 7 4 7h25c4 0 6-4 4-7L45 38V21M32 50h21M42 64V52c0-5 4-8 9-9M42 56c-4-4-9-4-12-3" />
        <path d="m63 44 5-4m-45 2-4-4m38-8 3-6M23 31l-4-5" opacity=".65" />
      </>}
    </g>
  </svg>
}

function useDashboardClock() {
  const [clock, setClock] = useState(() => ({ date: new Date(), climate: readDashboardClimate() }))
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    function update() {
      const date = new Date()
      setClock({ date, climate: readDashboardClimate() })
      clearTimeout(timer)
      const nextDay = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime()
      timer = setTimeout(update, Math.max(250, nextDay - date.getTime() + 100))
    }
    function storage(event: StorageEvent) { if (event.key === CLIMATE_KEY || event.key === null) update() }
    update()
    window.addEventListener('focus', update)
    window.addEventListener('storage', storage)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', update)
      window.removeEventListener('storage', storage)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  return clock
}

export default function TodayLiveWidgets({ garden, onNavigate }: { garden: GardenData; onNavigate: (page: AppPage) => void }) {
  const [selected, setSelected] = useState(readTodayWidgets)
  const [draft, setDraft] = useState(selected)
  const [announcement, setAnnouncement] = useState('')
  const [editNote, setEditNote] = useState('')
  const editButton = useRef<HTMLButtonElement>(null)
  const orderTitle = useRef<HTMLHeadingElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const { date, climate } = useDashboardClock()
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
        const view = getTodayWidget(id, garden, date, climate)
        return <li className={'today-widget today-widget-' + id} key={id} data-widget={id}>
          <BotanicalIcon id={id} />
          <h3>{item.title}</h3>
          <p className="today-widget-reading"><strong aria-hidden={view.value === '—' || undefined}>{view.value}</strong> <span>{view.unit}</span></p>
          <p className="today-widget-detail">{view.detail}</p>
          <button type="button" className="today-widget-link" onClick={() => {
            if (view.anchor) window.location.hash = view.anchor
            onNavigate(item.page)
          }}>{view.action ?? item.action}<Direction to="right" /></button>
        </li>
      })}
    </ul> : <p className="today-widgets-empty">Optional live snapshots of what to sow, what’s coming up, your harvests and trials.</p>}
    <p className="today-widget-status" role="status">{announcement}</p>

    <dialog ref={dialog} className="today-widgets-dialog" aria-labelledby="today-widgets-editor-title"
      onClose={() => editButton.current?.focus()}>
      <header>
        <h2 id="today-widgets-editor-title">Choose your live widgets</h2>
        <p>Pick what you want to see on your Dashboard. These choices stay on this device and don’t change your garden records.</p>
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
          <h3 ref={orderTitle} tabIndex={-1}>Widget order on your Dashboard</h3>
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
        <button type="button" className="today-widgets-edit" disabled={!draft.length} onClick={() => { setDraft([]); setEditNote('Everything removed from the draft. Save to update your Dashboard.') }}>Clear all</button>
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
