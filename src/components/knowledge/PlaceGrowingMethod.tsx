import type { PlaceGrowingMode } from '../../types'

export default function PlaceGrowingMethod({ value, onChange }: {
  value?: PlaceGrowingMode
  onChange: (value: PlaceGrowingMode | '') => void
}) {
  return <label>How do you grow in this spot? (optional)
    <select value={value ?? ''} onChange={event => onChange(event.target.value as PlaceGrowingMode | '')}>
      <option value="">Not specified</option>
      <option value="ground">In the ground or in a bed</option>
      <option value="containers">In pots or grow bags</option>
      <option value="both">Both</option>
    </select>
    <small>One place can hold many pots or bags. You don’t have to add each one.</small>
  </label>
}
