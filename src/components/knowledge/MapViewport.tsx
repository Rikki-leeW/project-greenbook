import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { fitCamera } from '../../data/gardenMap'
import './garden-map-workspace.css'
type Point = { x: number; y: number }
const initial = { x: 0, y: 0, scale: 1 }
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi))
function middle(points: Map<number, Point>) {
  const [a, b] = points.values()
  return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) } : { ...a, distance: 0 }
}

export default function MapViewport({ editing, children, tools, quickTools, fixedTools, selection, focus, naming, selectionBounds, contextual, primary }: {
  editing: boolean; children: ReactNode; tools?: ReactNode; quickTools?: ReactNode; fixedTools?: ReactNode; selection?: ReactNode; focus?: readonly Point[]; naming?: boolean; selectionBounds?: readonly Point[]; contextual?: ReactNode; primary?: ReactNode
}) {
  const frame = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const pointers = useRef(new Map<number, Point>())
  const fitted = useRef(false)
  const fittedBounds = useRef<readonly Point[] | undefined>(undefined)
  const [movingView, setMovingView] = useState(false)
  const [panel, setPanel] = useState<'tools' | 'selection'>()
  const [expanded, setExpanded] = useState(false)
  const [camera, setCamera] = useState(initial)

  function fit(points?: readonly Point[]) {
    const f = frame.current, c = canvas.current
    if (!f?.clientWidth || !f.clientHeight || !c?.offsetWidth || !c.offsetHeight) return
    fitted.current = true
    fittedBounds.current = points
    if (!points?.length) {
      setCamera(fitCamera(f.clientWidth, f.clientHeight, c.offsetWidth, c.offsetHeight))
      return
    }
    const xs = points.map(p => p.x / 100 * c.offsetWidth), ys = points.map(p => p.y / 100 * c.offsetHeight)
    const x = Math.min(...xs), y = Math.min(...ys), right = Math.max(...xs), bottom = Math.max(...ys)
    const w = Math.max(36, right - x), h = Math.max(36, bottom - y)
    const scale = Math.min(3, Math.max(.1, (f.clientWidth - 72) / w), Math.max(.1, (f.clientHeight - 72) / h))
    setCamera({ scale, x: f.clientWidth / 2 - (x + right) / 2 * scale, y: f.clientHeight / 2 - (y + bottom) / 2 * scale })
  }
  function close() {
    fitted.current = false
    setMovingView(false)
    setExpanded(false)
    setPanel(undefined)
    setCamera(initial)
    requestAnimationFrame(() => toggle.current?.focus())
  }
  useEffect(() => {
    const f = frame.current, c = canvas.current
    if (!f || !c) return
    const observer = new ResizeObserver(() => { if (fitted.current) fit(fittedBounds.current) })
    observer.observe(f); observer.observe(c)
    return () => observer.disconnect()
  }, [focus, expanded])
  useLayoutEffect(() => { if (expanded || focus || fitted.current) fit(focus) }, [focus, expanded])
  useEffect(() => {
    if (!expanded || !naming) return
    const task = requestAnimationFrame(() => setPanel('tools'))
    return () => cancelAnimationFrame(task)
  }, [expanded, naming])
  useEffect(() => {
    if (!expanded) return
    requestAnimationFrame(() => toggle.current?.focus({ preventScroll: true }))
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onEscape(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      close()
    }
    window.addEventListener('keydown', onEscape)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onEscape) }
  }, [expanded])
  useEffect(() => { pointers.current.clear() }, [editing, movingView, expanded])
  function navigate(dx: number, dy: number, factor = 1, pivot?: Point) {
    const f = frame.current, c = canvas.current
    if (!f || !c) return
    fitted.current = false
    const px = pivot?.x ?? f.clientWidth / 2, py = pivot?.y ?? f.clientHeight / 2
    setCamera(old => {
      const minScale = Math.min(1, f.clientWidth / c.offsetWidth, f.clientHeight / c.offsetHeight)
      const scale = clamp(old.scale * factor, minScale, 4)
      const ratio = scale / old.scale
      const bound = (wanted: number, extent: number, available: number) =>
        extent <= available ? (available - extent) / 2 : clamp(wanted, available - extent, 0)
      return { scale, x: bound(px + (old.x - px) * ratio + dx, c.offsetWidth * scale, f.clientWidth),
        y: bound(py + (old.y - py) * ratio + dy, c.offsetHeight * scale, f.clientHeight) }
    })
  }
  function start(e: PointerEvent<HTMLDivElement>) {
    if ((!movingView && editing) || e.button !== 0 || pointers.current.size >= 2 ||
      (!movingView && !expanded && camera.scale === 1 && e.pointerType !== 'mouse') ||
      (!movingView && (e.target as Element).closest('button,a,input,select,textarea'))) return
    if (movingView) { e.preventDefault(); e.stopPropagation() }
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(e.pointerId)) return
    if (movingView) e.stopPropagation()
    const before = middle(pointers.current)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const after = middle(pointers.current), rect = e.currentTarget.getBoundingClientRect()
    navigate(after.x - before.x, after.y - before.y, before.distance > 2 && after.distance > 2 ? after.distance / before.distance : 1, { x: before.x - rect.left, y: before.y - rect.top })
  }
  const end = (e: PointerEvent<HTMLDivElement>) => { pointers.current.delete(e.pointerId) }

  const shownPanel = panel === 'selection' && !selection ? undefined : panel
  const view = <section className={expanded ? 'gom-map-view gom-map-expanded' : 'gom-map-view'}
    role={expanded ? 'dialog' : undefined} aria-modal={expanded || undefined} aria-label="Garden map workspace">
    <div className="gom-map-controls" role="group" aria-label="Map view controls">
        <button type="button" className="field-button" ref={toggle} aria-expanded={expanded} aria-label={expanded ? 'Exit full screen' : undefined}
          onClick={() => { if (expanded) close(); else setExpanded(true) }}>{expanded ? 'Exit' : 'Open full-screen map'}</button>
        <button type="button" className="field-button" aria-label="Zoom out" onClick={() => navigate(0, 0, .8)}>−</button>
        <button type="button" className="field-button" aria-label="Zoom in" onClick={() => navigate(0, 0, 1.25)}>+</button>
        <button type="button" className="field-button" onClick={() => fit(focus)}>{expanded ? 'Fit' : focus ? 'Fit this area' : 'Fit all'}</button>
        {expanded && !editing && selectionBounds && <button type="button" className="field-button" onClick={() => fit(selectionBounds)}>Fit selection</button>}
        <button type="button" className="field-button" aria-pressed={movingView}
          onClick={() => setMovingView(!movingView)}>{movingView ? (expanded ? 'Done' : 'Done moving view') : 'Move view'}</button>
      </div>
    {primary}
    {!expanded && <div className="gom-map-toolbar">{tools}</div>}
    <div ref={frame} className="gom-map-frame" role="region" aria-label="Garden map canvas" tabIndex={0}
      style={{ touchAction: movingView || expanded || camera.scale !== 1 ? 'none' : undefined, cursor: movingView ? 'grab' : undefined }}
      onPointerDownCapture={movingView ? start : undefined} onPointerDown={movingView ? undefined : start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
      onKeyDown={e => {
        if (e.target !== e.currentTarget) return
        const steps: Record<string, Point> = { ArrowUp: { x: 0, y: 50 }, ArrowDown: { x: 0, y: -50 }, ArrowLeft: { x: 50, y: 0 }, ArrowRight: { x: -50, y: 0 } }
        const step = steps[e.key]
        if (step) { e.preventDefault(); navigate(step.x, step.y) }
      }}>
      <div ref={canvas} className="gom-map-transform" style={{ transform: 'translate(' + camera.x + 'px,' + camera.y + 'px) scale(' + camera.scale + ')' }}>{children}</div>
    </div>
    {expanded ? <>
      <div className="gom-map-dock">
        {(editing || quickTools) && <div className="gom-map-quick-tools">{quickTools}</div>}
        <div className="gom-map-dock-buttons">
          {fixedTools}
          {contextual}
          <button type="button" className="field-button" aria-expanded={shownPanel === 'tools'}
            onClick={() => setPanel(shownPanel === 'tools' ? undefined : 'tools')}>Map options</button>
          {selection && <button type="button" className="field-button" aria-expanded={shownPanel === 'selection'}
            onClick={() => setPanel(shownPanel === 'selection' ? undefined : 'selection')}>Item details</button>}
        </div>
      </div>
      {shownPanel && <div className="gom-map-tray" role="region" aria-label={shownPanel === 'tools' ? 'Map options' : 'Item details'}>
        <div className="gom-map-tray-header"><strong>{shownPanel === 'tools' ? 'Map options' : 'Item details'}</strong>
          <button type="button" className="field-button" onClick={() => setPanel(undefined)}>Back to map</button></div>
        <div className="gom-map-tray-body">{shownPanel === 'tools' ? tools : selection}</div>
      </div>}
    </> : <>
      {quickTools && <div className="gom-map-quick-tools">{quickTools}</div>}
      {fixedTools}
      {selection && <div className="gom-map-selection">{selection}</div>}
    </>}
  </section>
  return expanded ? createPortal(view, document.body) : view
}
