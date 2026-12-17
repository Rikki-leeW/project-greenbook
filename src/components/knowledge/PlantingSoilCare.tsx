import { useState } from 'react'
import type { GrowingPlace } from '../../types'
import { cropCare, growingFamily, growingSources, type PlantingPlace } from '../../utils/placePlanting'

export const soilCareSource = 'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/living-soil-healthy-garden'
const diseaseSource = 'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/yard-and-garden-problems/preventing-plant-diseases-in-the-garden'
const successionSource = 'https://extension.umn.edu/vegetable-growing-guides-farmers/crop-and-field-planning-tools-vegetable-farmers'

export function PlantingHistory({ spot, crop }: { spot: PlantingPlace; crop?: string }) {
  const previous = [...spot.previous].sort((a, b) =>
    (b.completedAt || b.plantedDate).localeCompare(a.completedAt || a.plantedDate))
  const family = crop && growingFamily(crop)
  const related = family && [...previous, ...spot.occupied].find(story => growingFamily(story.plantName) === family)
  const care = crop && cropCare(crop)
  return <div>
    <p><strong>Growing now:</strong> {[...new Set(spot.occupied.map(story => story.plantName))].join(', ') || 'No current crops recorded'}</p>
    <p><strong>Previously recorded:</strong> {[...new Set(previous.map(story => story.plantName))].slice(0, 3).join(', ') || 'No earlier crops recorded'}</p>
    {related && <p>This place has a record of {related.displayName || related.plantName} in the {family} family. For the next planting, compare a different crop family, especially if disease affected this patch.</p>}
    {care && care.soil && <p>{care.soil} <a href={care.source} target="_blank" rel="noreferrer">Crop care guide</a></p>}
    <p>Before planting, check for space, drainage and soil cover. Keep bare soil covered between crops where practical.</p>
  </div>
}

export default function PlantingSoilCare({ places, initialPlaceId, onOpenGuide }: {
  places: GrowingPlace[]
  initialPlaceId: string
  onOpenGuide: (placeId: string, topic?: string, next?: boolean) => void
}) {
  const [placeId, setPlaceId] = useState(initialPlaceId)
  return <section className="field-guide" aria-label="Planting and Soil Care">
    <header className="field-heading"><div><h2>Planting &amp; Soil Care</h2><p>Choose a growing place to use its planting records, or browse the guidance below.</p></div></header>
    <div className="field-controls"><label>Growing Place<select value={placeId} onChange={event => setPlaceId(event.target.value)}>
      <option value="">Choose a place</option>
      {places.map(place => <option key={place.id} value={place.id}>{place.name}</option>)}
    </select></label></div>
    <article className="field-crop">
      <h3>What grows well together?</h3>
      <p>Check light, watering needs and how much room each plant takes when fully grown. Flowers can provide food and habitat for beneficial insects.</p>
      <div className="field-actions"><button className="field-button" type="button" onClick={() => onOpenGuide(placeId, 'pair')}>{placeId ? 'See companions for this place' : 'Choose a plant in When to Sow'}</button></div>
      <p><a href={growingSources.companion} target="_blank" rel="noreferrer">Companion planting guidance</a></p>
    </article>
    <article className="field-crop">
      <h3>What can I plant next?</h3>
      <p>Succession planting helps you time the next sowing. Check when the current crop will finish and whether the next crop fits your season. Crop rotation uses the place’s history to help you choose a different plant family when disease is a concern.</p>
      <div className="field-actions"><button className="field-button" type="button" onClick={() => onOpenGuide(placeId, undefined, Boolean(placeId))}>{placeId ? 'Plan what goes here next' : 'Check when to sow'}</button></div>
      <p><a href={successionSource} target="_blank" rel="noreferrer">Succession planting guidance</a></p>
    </article>
    <article className="field-crop">
      <h3>How can I reduce pests and diseases?</h3>
      <p>Give plants room for airflow, water near the roots and clean tools after working with diseased plants. Identify the problem before choosing a barrier or treatment.</p>
      <div className="field-actions"><button className="field-button" type="button" onClick={() => onOpenGuide(placeId, 'pests')}>Explore plant-specific checks</button></div>
      <p><a href={diseaseSource} target="_blank" rel="noreferrer">Garden disease prevention guidance</a></p>
    </article>
    <article className="field-crop">
      <h3>How do I look after my soil?</h3>
      <p>Use suitable mulch or a cover crop to protect bare soil between crops. Check drainage and compaction before replanting. If poor growth keeps recurring, a soil test can help guide what you add.</p>
      <p><a href={soilCareSource} target="_blank" rel="noreferrer">Soil care guidance</a></p>
    </article>
  </section>
}
