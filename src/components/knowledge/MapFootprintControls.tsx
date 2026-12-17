import type { MapFootprint } from '../../types'
import { defaultFootprint } from '../../data/mapFootprint'

export default function MapFootprintControls({ value, onChange, onDraw, drawing, expanded, presetLabel }: {
  value?: MapFootprint
  onChange: (value?: MapFootprint) => void
  onDraw: () => void
  drawing: boolean
  expanded?: boolean
  presetLabel?: string
}) {
  return <details className="field-map-options" open={expanded}>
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
    <button type="button" className="field-button" aria-pressed={drawing} onClick={onDraw}>{drawing ? 'Cancel outline' : presetLabel ?? 'Set outline on map'}</button>
  </details>
}
