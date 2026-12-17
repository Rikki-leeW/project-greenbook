import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { fitCamera } from '../../data/gardenMap'
import './garden-map-workspace.css'
type Point = { x: number; y: number }
const initial = { x: 0, y: 0, scale: 1 }
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi))
function middle(points: Map<number, Point>) {
  const [a, b] = points.values()
  return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) } : { ...a, distance: 0 }
}

export default function MapViewport({ editing, children, tools, selection, focus }: {
  editing: boolean; children: ReactNode; tools?: ReactNode; selection?: ReactNode; focus?: readonly Point[]
}) {
  const frame = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const pointers = useRef(new Map<number, Point>())
  const fitted = useRef(false)
  const [expanded, setExpanded] = useState(false)
  const [camera, setCamera] = useState(initial)

  function fit(points?: readonly Point[]) {
    const f = frame.current, c = canvas.current
    if (!f?.clientWidth || !f.clientHeight || !c?.offsetWidth || !c.offsetHeight) return
    fitted.current = true
    if (!points?.length) {
      setCamera(fitCamera(f.clientWidth, f.clientHeight, c.offsetWidth, c.offsetHeight))
      return
    }
    const xs = points.map(p => p.x / 100 * c.offsetWidth), ys = points.map(p => p.y / 100 * c.offsetHeight)
    const x = Math.min(...xs), y = Math.min(...ys)
    const w = Math.max(24, Math.max(...xs) - x), h = Math.max(24, Math.max(...ys) - y)
    const scale = Math.min(4, Math.max(.1, (f.clientWidth - 40) / w), Math.max(.1, (f.clientHeight - 40) / h))
    setCamera({ scale, x: f.clientWidth / 2 - (x + w / 2) * scale, y: f.clientHeight / 2 - (y + h / 2) * scale })
  }
  function close() {
    fitted.current = false
    setExpanded(false)
    setCamera(initial)
    toggle.current?.focus()
  }
  useEffect(() => {
    const f = frame.current, c = canvas.current
    if (!f || !c) return
    const observer = new ResizeObserver(() => { if (fitted.current) fit(focus) })
    observer.observe(f); observer.observe(c)
    return () => observer.disconnect()
  }, [focus])
  useEffect(() => { if (focus || fitted.current) fit(focus) }, [focus])
  useEffect(() => {
    if (!expanded) return
    fit(focus)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onEscape(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      close()
    }
    window.addEventListener('keydown', onEscape)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onEscape) }
  }, [expanded, focus])
  useEffect(() => { if (editing) pointers.current.clear() }, [editing])
  function navigate(dx: number, dy: number, factor = 1, pivot?: Point) {
    const f = frame.current, c = canvas.current
    if (!f || !c) return
    fitted.current = false
    const px = pivot?.x ?? f.clientWidth / 2, py = pivot?.y ?? f.clientHeight / 2
    setCamera(old => {
      const scale = clamp(old.scale * factor, Math.min(.25, old.scale), 4)
      const ratio = scale / old.scale
      const mx = Math.min(24, f.clientWidth / 2, c.offsetWidth * scale / 2)
      const my = Math.min(24, f.clientHeight / 2, c.offsetHeight * scale / 2)
      return { scale, x: clamp(px + (old.x - px) * ratio + dx, mx - c.offsetWidth * scale, f.clientWidth - mx),
        y: clamp(py + (old.y - py) * ratio + dy, my - c.offsetHeight * scale, f.clientHeight - my) }
    })
  }
  function start(e: PointerEvent<HTMLDivElement>) {
    if (editing || e.button !== 0 || pointers.current.size >= 2 ||
      (!expanded && camera.scale === 1 && e.pointerType !== 'mouse') ||
      (e.target as Element).closest('button,a,input,select,textarea')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (editing || !pointers.current.has(e.pointerId)) return
    const before = middle(pointers.current)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const after = middle(pointers.current), rect = e.currentTarget.getBoundingClientRect()
    navigate(after.x - before.x, after.y - before.y, before.distance > 2 && after.distance > 2 ? after.distance / before.distance : 1, { x: before.x - rect.left, y: before.y - rect.top })
  }
  const end = (e: PointerEvent<HTMLDivElement>) => { pointers.current.delete(e.pointerId) }

  return <section className={expanded ? 'gom-map-view gom-map-expanded' : 'gom-map-view'} aria-label="Garden map workspace">
    <div className="gom-map-toolbar">
      <div className="gom-map-controls" role="group" aria-label="Map view controls">
        <button type="button" className="field-button" ref={toggle} aria-expanded={expanded}
          onClick={() => { if (expanded) close(); else setExpanded(true) }}>{expanded ? 'Exit full screen' : 'Open full-screen map'}</button>
        <button type="button" className="field-button" aria-label="Zoom out" onClick={() => navigate(0, 0, .8)}>−</button>
        <button type="button" className="field-button" aria-label="Zoom in" onClick={() => navigate(0, 0, 1.25)}>+</button>
        <button type="button" className="field-button" onClick={() => fit(focus)}>{focus ? 'Fit this area' : 'Fit all'}</button>
        {editing && <button type="button" className="field-button" onClick={() => navigate(0, 60)}>Pan up</button>}
        {editing && <button type="button" className="field-button" onClick={() => navigate(-60, 0)}>Pan right</button>}
        {editing && <button type="button" className="field-button" onClick={() => navigate(0, -60)}>Pan down</button>}
        {editing && <button type="button" className="field-button" onClick={() => navigate(60, 0)}>Pan left</button>}
      </div>
      {tools}
    </div>
    <div ref={frame} className="gom-map-frame" role="region" aria-label="Garden map canvas" tabIndex={0}
      style={{ touchAction: editing || expanded || camera.scale !== 1 ? 'none' : undefined }}
      onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
      onKeyDown={e => {
        if (e.target !== e.currentTarget) return
        const steps: Record<string, Point> = { ArrowUp: { x: 0, y: 50 }, ArrowDown: { x: 0, y: -50 }, ArrowLeft: { x: 50, y: 0 }, ArrowRight: { x: -50, y: 0 } }
        const step = steps[e.key]
        if (step) { e.preventDefault(); navigate(step.x, step.y) }
      }}>
      <div ref={canvas} className="gom-map-transform" style={{ transform: 'translate(' + camera.x + 'px,' + camera.y + 'px) scale(' + camera.scale + ')' }}>{children}</div>
    </div>
    {selection && <div className="gom-map-selection">{selection}</div>}
  </section>
}
