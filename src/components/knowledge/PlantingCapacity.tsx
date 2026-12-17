import { useState } from 'react'
import type { GrowingPlace } from '../../types'
import {
  capacityFromMeasurements, isContainerSurface, isSingleGrowingContainer, spacingForCrop,
  type CapacityCrop, type CapacityEstimate, type CropSpacing, type PlantingMeasurements,
} from '../../utils/plantingCapacity'

function CapacityResult({ result }: { result: CapacityEstimate }) {
  if (result.count === undefined) return <p><strong>How many fit:</strong> {result.explanation}</p>
  const count = result.count.toLocaleString('en-AU')
  const unit = result.count === 1 ? 'plant' : 'plants'
  return <>
    <p><strong>How many fit:</strong> {result.count === 0 ? 'No full spacing position fits these measurements.'
      : 'About ' + count + ' ' + unit + (result.model === 'one-row' ? ' in one row.' : result.model === 'bed-grid' ? ' in an empty patch.' : ' by surface spacing.')}</p>
    {(result.model === 'box' || result.model === 'round-pot') && <p>Spacing only. Check the variety’s soil depth and volume needs before planting.</p>}
    <details>
      <summary>How this was estimated</summary>
      <p>{result.basis} {result.note}</p>
    </details>
  </>
}

function SinglePotEstimate({ spacing }: { spacing: CropSpacing }) {
  const [shape, setShape] = useState<'round' | 'box'>('round')
  const [dimensions, setDimensions] = useState<PlantingMeasurements>({})
  const change = (field: keyof PlantingMeasurements, value: number) => {
    setDimensions(previous => ({ ...previous, [field]: Number.isFinite(value) && value > 0 ? value : undefined }))
  }
  const measured = shape === 'round' ? { diameter: dimensions.diameter, depth: dimensions.depth }
    : { length: dimensions.length, width: dimensions.width, depth: dimensions.depth }
  const hasMeasurements = Object.values(measured).every(value => value !== undefined)
  return <details>
    <summary>Estimate for one pot or grow bag</summary>
    <p>Measure one individual pot or bag, not the area it sits on. These measurements aren’t saved.</p>
    <div className="field-controls">
      <label>Container shape <select value={shape} onChange={event => setShape(event.target.value === 'box' ? 'box' : 'round')}>
        <option value="round">Round</option><option value="box">Rectangular</option>
      </select></label>
      {shape === 'round' ? <label>Inside diameter (cm)<input type="number" min=".1" step="any"
        value={dimensions.diameter ?? ''} onChange={event => change('diameter', event.target.valueAsNumber)} /></label> : <>
        <label>Inside length (cm)<input type="number" min=".1" step="any"
          value={dimensions.length ?? ''} onChange={event => change('length', event.target.valueAsNumber)} /></label>
        <label>Inside width (cm)<input type="number" min=".1" step="any"
          value={dimensions.width ?? ''} onChange={event => change('width', event.target.valueAsNumber)} /></label>
      </>}
      <label>Usable soil depth (cm)<input type="number" min=".1" step="any"
        value={dimensions.depth ?? ''} onChange={event => change('depth', event.target.valueAsNumber)} /></label>
    </div>
    {hasMeasurements && <div role="status"><CapacityResult result={capacityFromMeasurements(spacing, measured, 'container')} /></div>}
  </details>
}

export default function PlantingCapacity({ entry, place, usingAreaContainers = false, freeBed, recordedOccupied, areaM2, freeLengthCm, freeWidthCm }: {
  entry: CapacityCrop
  place?: GrowingPlace
  freeBed?: 'all' | 'half' | 'patch' | 'none'
  recordedOccupied?: boolean
  areaM2?: number | ''
  freeLengthCm?: number
  freeWidthCm?: number
  usingAreaContainers?: boolean
}) {
  const spacing = spacingForCrop(entry)
  if (!spacing) return <p><strong>Spacing:</strong> No verified spacing in Sprig’s guide for this crop. Check the variety’s seed packet or plant label.</p>
  const individual = place && isSingleGrowingContainer(place)
  const groupContainers = !individual && (usingAreaContainers || Boolean(place && isContainerSurface(place)))
  const distance = spacing.minCm === spacing.maxCm ? spacing.maxCm : spacing.minCm + '–' + spacing.maxCm
  return <div>
    <p><strong>Spacing:</strong> {distance} cm between plants. Use the seed packet’s instructions if your variety differs.</p>
    {groupContainers ? <>
      <p><strong>How many fit:</strong> The area’s measurements don’t tell us how many fit in its individual containers.</p>
      <SinglePotEstimate key={entry.name + ':' + (place?.id ?? '')} spacing={spacing} />
    </> : place ? individual
      ? <CapacityResult result={capacityFromMeasurements(spacing, place.mapDimensionsCm, 'container')} />
      : freeBed === 'none'
        ? <p><strong>How many fit:</strong> No free planting space right now.</p>
        : freeLengthCm && freeWidthCm
          ? <CapacityResult result={capacityFromMeasurements(spacing, { length: freeLengthCm, width: freeWidthCm }, 'bed')} />
          : freeBed === 'half' || freeBed === 'patch' || (recordedOccupied && freeBed !== 'all') || Boolean(areaM2 ?? place.plantingConditions?.plantableAreaM2)
            ? <p><strong>How many fit:</strong> {areaM2 ? 'Bed area: about ' + areaM2.toLocaleString('en-AU') + ' m². ' : ''}
              Measure the usable length and width of one free patch for a count. Area alone doesn’t say how wide the space is or whether gaps join up.</p>
            : <CapacityResult result={capacityFromMeasurements(spacing, place.mapDimensionsCm, 'bed')} />
      : <p><strong>How many fit:</strong> Choose a place with actual measurements for a rough estimate.</p>}
  </div>
}
