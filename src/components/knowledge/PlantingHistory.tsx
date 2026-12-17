import { cropCare, growingFamily, type PlantingPlace } from '../../utils/placePlanting'

export const soilCareSource = 'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/living-soil-healthy-garden'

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

