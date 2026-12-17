import { useRef, type CSSProperties } from 'react'
import type { LayoutBoundary as Boundary } from '../../types'

type Point = { x: number; y: number }
const clamp = (n: number) => Math.max(3, Math.min(97, n))

export default function LayoutBoundary({ value, onChange, spread = false, colour }: { value: Boundary; onChange?: (value: Boundary) => void; spread?: boolean; colour?: string }) {
  const holder = useRef<HTMLDivElement>(null)
  const pointer = useRef<number>(null)
  const points = value.shape === 'custom' ? value.points : []
  const editing = !!onChange && value.shape === 'custom'
  function replace(index: number, point: Point) {
    onChange?.({ shape: 'custom', points: points.map((item, i) => i === index ? point : item) })
  }
  function locate(clientX: number, clientY: number) {
    const bounds = holder.current!.getBoundingClientRect()
    return { x: clamp((clientX - bounds.left) / bounds.width * 100), y: clamp((clientY - bounds.top) / bounds.height * 100) }
  }
  const coordinates = points.map(({ x, y }) => `${x},${y}`).join(' ')
  return <div ref={holder} className="field-boundary" data-spread={spread} data-active={editing}
    style={colour ? { '--boundary-ink':colour, '--boundary-fill':colour+'30' } as CSSProperties : undefined} onClick={event => {
    if (editing && event.target === event.currentTarget && points.length < 60) {
      onChange({ shape: 'custom', points: [...points, locate(event.clientX, event.clientY)] })
    }
  }}>
    <svg viewBox="0 0 100 100" preserveAspectRatio={value.shape === 'square' || value.shape === 'circle' ? 'xMidYMid meet' : 'none'} aria-hidden="true">
      {value.shape === 'rectangle' && <rect x="3" y="3" width="94" height="94" rx="3" />}
      {value.shape === 'square' && <rect x="4" y="4" width="92" height="92" />}
      {value.shape === 'circle' && <circle cx="50" cy="50" r="46" />}
      {value.shape === 'triangle' && <polygon points="50,5 95,94 5,94" />}
      {value.shape === 'custom' && (points.length >= 3 ? <polygon points={coordinates} /> : <polyline points={coordinates} />)}
    </svg>
    {editing && points.map((point, index) => <button type="button" key={index} className="field-boundary-point"
      aria-label={`Boundary point ${index + 1}`} style={{ left: `${point.x}%`, top: `${point.y}%` }}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return
        pointer.current = event.pointerId
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={event => {
        if (pointer.current === event.pointerId) replace(index, locate(event.clientX, event.clientY))
      }}
      onLostPointerCapture={() => { pointer.current = null }}
      onKeyDown={event => {
        const directions: Record<string, Point> = { ArrowLeft: { x: -2, y: 0 }, ArrowRight: { x: 2, y: 0 }, ArrowUp: { x: 0, y: -2 }, ArrowDown: { x: 0, y: 2 } }
        const direction = directions[event.key]
        if (direction) {
          event.preventDefault()
          replace(index, { x: clamp(point.x + direction.x), y: clamp(point.y + direction.y) })
        }
        if (event.key === 'Delete' || event.key === 'Backspace') {
          event.preventDefault()
          onChange({ shape: 'custom', points: points.filter((_, i) => i !== index) })
        }
      }}>{index + 1}</button>)}
  </div>
}
