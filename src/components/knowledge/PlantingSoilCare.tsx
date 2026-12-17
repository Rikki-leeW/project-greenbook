import { sowingRows } from '../../data/sowingWindows'
import { harvestEstimateEntries } from '../../data/harvestEstimates'
import { useState } from 'react'
import type { GardenData } from '../../types'
import { describePlantingPlace } from '../../utils/placePlanting'
import { canonicalCropKey, cropIdentityOptions } from '../../data/cropIdentity'
import PlantingCompanions, { type PlantingTrialDraft } from './PlantingCompanions'
import { soilCareSource } from './PlantingHistory'

const diseaseSource = 'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/yard-and-garden-problems/preventing-plant-diseases-in-the-garden'
const successionSource = 'https://extension.umn.edu/vegetable-growing-guides-farmers/crop-and-field-planning-tools-vegetable-farmers'

export default function PlantingSoilCare({ garden, initialPlaceId, onOpenGuide, onTrial }: {
  garden: GardenData
  onTrial: (draft: PlantingTrialDraft) => void
  initialPlaceId: string
  onOpenGuide: (placeId: string, topic?: string, next?: boolean) => void
}) {
  const [placeId, setPlaceId] = useState(initialPlaceId)
  const [crop, setCrop] = useState('')
  const identity = cropIdentityOptions(crop)
  const places = garden.growingPlaces
  const place = places.find(item => item.id === placeId)
  const spot = place ? describePlantingPlace(place, garden) : undefined
  const cropNames = [...new Set(['Snow peas', 'Tomato', 'Potato', 'Broccoli', 'Cauliflower', 'Cucumber', 'Pumpkin', 'Zucchini',
    ...sowingRows.map(([name]) => name), ...harvestEstimateEntries.map(([name]) => name),
    ...garden.plantStories.map(story => story.plantName)])].sort((a, b) => a.localeCompare(b))
  return <section className="field-guide" aria-label="Planting and Soil Care">
    <header className="field-heading"><div><h2>Planting &amp; Soil Care</h2><p>Choose a growing place to use its planting records, or browse the guidance below.</p></div></header>
    <div className="field-controls">
      <label>Find companion plants<input type="search" list="sprig-care-crops" value={crop}
        placeholder="Try snow peas or cucumber" onChange={event => setCrop(event.target.value)} /></label>
      <datalist id="sprig-care-crops">{cropNames.map(name => <option key={name} value={name} />)}</datalist>
      <label>Growing Place (optional)<select value={placeId} onChange={event => setPlaceId(event.target.value)}>
      <option value="">Choose a place</option>
      {places.map(place => <option key={place.id} value={place.id}>{place.name}</option>)}
    </select></label></div>
    {identity.length > 1 ? <div className="field-crop">
      <p>More than one crop uses that name. Which one are you growing?</p>
      <div className="field-actions">{identity.map(name => <button type="button" className="field-button" key={name}
        onClick={() => setCrop(name)}>{name[0].toUpperCase() + name.slice(1)}</button>)}</div>
    </div> : (crop.trim() || spot) ? <PlantingCompanions key={placeId + ':' + (canonicalCropKey(crop) ?? 'unknown-crop')} plant={crop.trim() || undefined} spot={spot} initialTopic="pair"
      onTrial={onTrial} onNext={() => onOpenGuide(placeId, undefined, Boolean(placeId))} /> :
      <p>Type a crop to see its companions, pests and soil advice here.</p>}
    <article className="field-crop">
      <h3>What can I plant next?</h3>
      <p>Succession planting helps you time the next sowing. Check when the current crop will finish and whether the next crop fits your season. Crop rotation uses the place’s history to help you choose a different plant family when disease is a concern.</p>
      <div className="field-actions"><button className="field-button" type="button" onClick={() => onOpenGuide(placeId, undefined, Boolean(placeId))}>{placeId ? 'Plan what goes here next' : 'Check when to sow'}</button></div>
      <p><a href={successionSource} target="_blank" rel="noreferrer">Succession planting guidance</a></p>
    </article>
    <article className="field-crop">
      <h3>How can I reduce pests and diseases?</h3>
      <p>Give plants room for airflow, water near the roots and clean tools after working with diseased plants. Identify the problem before choosing a barrier or treatment.</p>
      <p><a href={diseaseSource} target="_blank" rel="noreferrer">Garden disease prevention guidance</a></p>
    </article>
    <article className="field-crop">
      <h3>How do I look after my soil?</h3>
      <p>Use suitable mulch or a cover crop to protect bare soil between crops. Check drainage and compaction before replanting. If poor growth keeps recurring, a soil test can help guide what you add.</p>
      <p><a href={soilCareSource} target="_blank" rel="noreferrer">Soil care guidance</a></p>
    </article>
  </section>
}
