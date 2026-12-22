import { useRef, useState, type PointerEvent } from 'react'
import { defaultTodayShortcuts, dismissTodayPinSuggestion, readTodayPinSuggestion, readTodayShortcuts, saveTodayShortcuts, todayShortcutGroups, todayShortcutItems, todayShortcutLabel } from '../navigation/todayShortcuts'
import type { SprigNavigationItem } from '../navigation/appNavigation'

export default function TodayShortcuts({ onShortcut }: { onShortcut: (item: SprigNavigationItem) => void }) {
  const [saved, setSaved] = useState(readTodayShortcuts)
  const [suggestion, setSuggestion] = useState(() => readTodayPinSuggestion(saved))
  const [draft, setDraft] = useState(saved)
  const [query, setQuery] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const [editorMessage, setEditorMessage] = useState('')
  const [draggedId, setDraggedId] = useState<string>()
  const [dropId, setDropId] = useState<string>()
  const drag = useRef<{ id: string; pointer: number; x: number; y: number; started?: boolean; target?: string } | undefined>(undefined)
  const orderList = useRef<HTMLOListElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const editButton = useRef<HTMLButtonElement>(null)
  const orderTitle = useRef<HTMLHeadingElement>(null)
  const featureSearch = useRef<HTMLInputElement>(null)
  const savedItems = saved.flatMap(id => todayShortcutItems.get(id) ?? [])
  const draftItems = draft.flatMap(id => todayShortcutItems.get(id) ?? [])
  const needle = query.trim().toLocaleLowerCase()
  const activeGroups = todayShortcutGroups.map(group => ({
    ...group, items: group.items.filter(item => [item.label, todayShortcutLabel(item), item.note, group.title]
      .some(part => part?.toLocaleLowerCase().includes(needle))),
  })).filter(group => group.items.length > 0)

  function openEditor() {
    setDraft(saved)
    setQuery('')
    setEditorMessage('')
    dialog.current?.showModal()
  }
  function commitShortcuts(ids: string[]) {
    setSaved(ids)
    const persisted = saveTodayShortcuts(ids)
    setAnnouncement(persisted ? 'Shortcuts saved on this device.' : 'Shortcuts changed for this visit. This device could not save them.')
  }
  function save() {
    commitShortcuts(draft)
    dialog.current?.close()
  }
  function closeSuggestion(pin: boolean) {
    if (!suggestion) return
    dismissTodayPinSuggestion(suggestion.id)
    setSuggestion(undefined)
    if (pin) commitShortcuts([...saved, suggestion.id])
    else setAnnouncement('Suggestion dismissed.')
  }
  function toggle(item: SprigNavigationItem) {
    const isAdded = draft.includes(item.id)
    setDraft(current => isAdded ? current.filter(id => id !== item.id) : [...current, item.id])
    setEditorMessage(item.label + (isAdded ? ' removed from the Garden Gate.' : ' added to the end of the Garden Gate.'))
  }
  function moveTo(item: SprigNavigationItem, index: number) {
    const position = draftItems.findIndex(candidate => candidate.id === item.id)
    const neighbour = draftItems[index]
    if (!neighbour || position === index) return
    const next = [...draft]
    const from = next.indexOf(item.id)
    const to = next.indexOf(neighbour.id)
    next.splice(from, 1)
    next.splice(to, 0, item.id)
    setDraft(next)
    setEditorMessage(todayShortcutLabel(item) + ' moved to position ' + (index + 1) + '.')
  }
  function cancelDrag() {
    drag.current = undefined
    setDraggedId(undefined)
    setDropId(undefined)
  }
  function beginDrag(event: PointerEvent<HTMLSpanElement>, id: string) {
    if (!event.isPrimary || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id, pointer: event.pointerId, x: event.clientX, y: event.clientY }
  }
  function updateDrag(event: PointerEvent<HTMLSpanElement>) {
    const active = drag.current
    if (!active || active.pointer !== event.pointerId || (!active.started && Math.hypot(event.clientX - active.x, event.clientY - active.y) < 6)) return
    active.started = true
    setDraggedId(active.id)
    const rows = [...(orderList.current?.querySelectorAll<HTMLElement>('[data-shortcut-id]') ?? [])]
    const body = orderList.current?.closest('.today-shortcuts-editor-body')
    const frame = body?.getBoundingClientRect()
    if (!frame || event.clientY < frame.top || event.clientY > frame.bottom) {
      active.target = undefined
      setDropId(undefined)
      return
    }
    const next = rows.find(row => {
      const bounds = row.getBoundingClientRect()
      return event.clientY >= bounds.top && event.clientY <= bounds.bottom
    })
    active.target = next?.dataset.shortcutId
    setDropId(active.target)
  }
  function finishDrag(event: PointerEvent<HTMLSpanElement>, item: SprigNavigationItem) {
    if (drag.current?.pointer !== event.pointerId) return
    const target = drag.current.target
    if (target) moveTo(item, draftItems.findIndex(candidate => candidate.id === target))
    cancelDrag()
  }

  return <><section className="quick-actions" aria-labelledby="quick-garden-actions-heading">
    <div className="today-shortcuts-heading">
      <h2 className="quick-actions-heading" id="quick-garden-actions-heading">My garden shortcuts</h2>
      <button ref={editButton} type="button" className="today-widgets-edit" aria-haspopup="dialog" onClick={openEditor}>Customise shortcuts</button>
    </div>
    {savedItems.map(item => <button key={item.id} type="button" className="quick-action"
      onClick={() => onShortcut(item)} aria-describedby={item.id === 'quick-observation' ? 'quick-observation-help' : undefined}>
      <span aria-hidden="true">{item.icon}</span>{todayShortcutLabel(item)}
    </button>)}
    {!savedItems.length && <p className="today-shortcuts-empty">No shortcuts pinned. Personalise this space or open any feature from the Satchel.</p>}
    {saved.includes('quick-observation') && <p className="quick-observation-help" id="quick-observation-help">Not sure when it happened or which plant it belongs to? Save it anyway. You can add the details later.</p>}
    <p className="today-shortcuts-status" role="status">{announcement}</p>
    <dialog ref={dialog} className="today-shortcuts-dialog" aria-labelledby="today-shortcuts-title" onClose={() => { cancelDrag(); editButton.current?.focus() }}>
      <header>
        <h2 id="today-shortcuts-title">Customise shortcuts</h2>
        <p>Keep your favourite features at the Garden Gate. You can still find everything in the Satchel. These choices stay on this device.</p>
      </header>
      <div className="today-shortcuts-editor-body">
        <div className="today-shortcuts-order-heading">
          <h3 ref={orderTitle} tabIndex={-1}>At my Garden Gate</h3>
          <button type="button" className="today-shortcuts-edit" onClick={() => featureSearch.current?.focus()}>Add a shortcut</button>
        </div>
        {!draftItems.length && <p>No shortcuts selected. Choose some below, or restore the defaults.</p>}
        <p className="today-shortcut-drag-help">Drag the grip to move a shortcut, or use its up and down buttons.</p>
        <ol className="today-shortcut-order" ref={orderList}>
          {draftItems.map((item, index) => <li key={item.id} data-shortcut-id={item.id} data-dragged={item.id === draggedId || undefined} data-drop={item.id === dropId && item.id !== draggedId || undefined}>
            <span className="today-shortcut-grip" aria-hidden="true" title="Drag to reorder"
              onPointerDown={event => beginDrag(event, item.id)} onPointerMove={updateDrag}
              onPointerUp={event => finishDrag(event, item)} onPointerCancel={cancelDrag}
              onLostPointerCapture={cancelDrag}>⠿</span>
            <span className="today-shortcut-name"><span aria-hidden="true">{item.icon} </span>{todayShortcutLabel(item)}</span>
            <div className="today-shortcut-controls">
              <button type="button" aria-label={'Move ' + todayShortcutLabel(item) + ' up'} aria-disabled={index === 0} onClick={() => moveTo(item, index - 1)}>↑</button>
              <button type="button" aria-label={'Move ' + todayShortcutLabel(item) + ' down'} aria-disabled={index === draftItems.length - 1} onClick={() => moveTo(item, index + 1)}>↓</button>
              <button type="button" aria-label={'Remove ' + todayShortcutLabel(item)} onClick={() => { toggle(item); orderTitle.current?.focus() }}>Remove</button>
            </div>
          </li>)}
        </ol>
        <h3>Choose features</h3>
        <label className="today-shortcut-search">Find a feature
          <input ref={featureSearch} type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Try compost, map or sow" />
        </label>
        {!activeGroups.length && <p>No features match that search.</p>}
        {activeGroups.map(group => <fieldset key={group.id}><legend>{group.title}</legend>
          {group.items.map(item => <label className="today-shortcut-choice" key={item.id}>
            <input type="checkbox" checked={draft.includes(item.id)} onChange={() => toggle(item)} />
            <span><span aria-hidden="true">{item.icon} </span>{item.label}</span>
          </label>)}
        </fieldset>)}
      </div>
      <footer>
        <button type="button" className="today-shortcuts-edit" onClick={() => { setDraft([...defaultTodayShortcuts]); orderTitle.current?.focus(); setEditorMessage('Defaults restored in the editor. Save to apply them.') }}>Reset defaults</button>
        <button type="button" className="secondary-button" onClick={() => dialog.current?.close()}>Cancel</button>
        <button type="button" className="journal-add-button" onClick={save}>Save shortcuts</button>
      </footer>
      <div className="today-shortcuts-status" role="status">{editorMessage}</div>
    </dialog>
  </section>
    {suggestion && !saved.includes(suggestion.id) && <aside className="today-pin-suggestion" aria-label="A shortcut suggestion from Sprig">
      <p><strong>Pin {suggestion.label}?</strong> You’ve opened it from the Satchel on several days. Sprig can keep it handy here.</p>
      <div>
        <button type="button" className="secondary-button" onClick={() => closeSuggestion(true)}>Pin {suggestion.label}</button>
        <button type="button" className="today-shortcuts-edit" onClick={() => closeSuggestion(false)}>Dismiss suggestion</button>
      </div>
    </aside>}
  </>
}
