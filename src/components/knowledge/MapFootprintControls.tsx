import type { MapFootprint } from '../../types'

export const defaultFootprint: MapFootprint = { shape: 'rectangle', width: 28, height: 22 }

export function footprintStyle(footprint: MapFootprint) {
  return { width: `${footprint.width}%`, height: `${footprint.height}%` }
}

type Point = { x: number; y: number }

export function areaFromCorners(first: Point, second: Point, shape: MapFootprint['shape']) {
  return {
    position: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
    footprint: {
      shape,
      width: Math.min(90, Math.max(10, Math.abs(first.x - second.x))),
      height: Math.min(90, Math.max(10, Math.abs(first.y - second.y))),
    },
  }
}

export default function MapFootprintControls({ value, onChange, onDraw, drawing }: {
  value?: MapFootprint
  onChange: (value?: MapFootprint) => void
  onDraw: () => void
  drawing: boolean
}) {
  return <details className="field-map-options">
    <summary>Area shape and size</summary>
    <div className="field-controls">
      <label>Shape<select value={value?.shape ?? ''} onChange={event => {
        const shape = event.target.value
        onChange(shape === 'rectangle' || shape === 'round' ? { ...(value ?? defaultFootprint), shape, outline: shape === 'rectangle' ? value?.outline : undefined } : undefined)
      }}>
        <option value="">Marker only</option><option value="rectangle">Rectangle</option><option value="round">Round</option>
      </select></label>
      {value && <>
        <label>Width<input type="range" min="1" max="100" value={value.width} onChange={event => onChange({ ...value, width: Number(event.target.value) })} /></label>
        <label>Height<input type="range" min="1" max="100" value={value.height} onChange={event => onChange({ ...value, height: Number(event.target.value) })} /></label>
      </>}
    </div>
    <button type="button" className="field-button" aria-pressed={drawing} onClick={onDraw}>{drawing ? 'Cancel outline' : 'Set outline on map'}</button>
  </details>
}
