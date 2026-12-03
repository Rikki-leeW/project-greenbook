import type { GardenData, GardenEvent, GardenWeatherReading, PlantStory } from '../types'
import { shiftWeatherDate } from './localWeatherForecast'
import { isCalendarDate } from './recordDate'
import { effectiveWeatherMeasurements, localWeatherDate, weatherReadingDetail, weatherReadingLabel } from './weatherReadings'

function day(value?: string) {
  const date = value?.slice(0, 10)
  return date && isCalendarDate(date) ? date : undefined
}

export function weatherOnDay(readings: readonly GardenWeatherReading[], value?: string, placeIds?: readonly string[]) {
  const date = day(value)
  return readings.filter(reading => reading.date === date &&
    (!placeIds || !reading.growingPlaceId || placeIds.includes(reading.growingPlaceId)))
}

export function indexWeatherByDate(readings: readonly GardenWeatherReading[]) {
  const index = new Map<string, GardenWeatherReading[]>()
  for (const reading of readings) {
    const dayReadings = index.get(reading.date) ?? []
    dayReadings.push(reading)
    index.set(reading.date, dayReadings)
  }
  return index
}

function growingPlacesOnDay(plant: PlantStory, date: string) {
  return (plant.growingHistory ?? []).flatMap(entry => {
    const entered = day(entry.startedDate)
    const left = day(entry.endedDate)
    return entry.growingPlaceId && entered && entered <= date && (!left || date <= left)
      ? [entry.growingPlaceId] : []
  })
}

const weatherObservation = /\b(?:wilt\w*|flood\w*|water[ -]?log\w*|drown\w*|heat[ -]+(?:stress\w*|damage\w*|scorch\w*)|heat[ -]?wave\w*|sun[ -]?scald\w*)\b/i

export function weatherBeforeObservation(event: GardenEvent, events: readonly GardenEvent[],
  readings: readonly GardenWeatherReading[], plants: readonly PlantStory[], includeAnyObservation = false) {
  const date = day(event.date)
  if (!date) return undefined
  const activityTypes = event.activityTypes ?? []
  if (!includeAnyObservation && event.type !== 'weather' && !activityTypes.includes('weather') &&
    !weatherObservation.test([event.title, event.notes, event.treatmentReason].join(' '))) return undefined

  const from = shiftWeatherDate(date, -7)
  const to = shiftWeatherDate(date, -1)
  const linkedPlants = plants.filter(plant => event.plantStoryIds?.includes(plant.id))
  const linkedPlantIds = new Set(event.plantStoryIds ?? [])
  const wholeGarden = event.growingPlaceScope === 'entire-garden'
  const placesOnDay = (readingDate: string) => [
    ...(event.growingPlaceIds ?? []), ...linkedPlants.flatMap(plant => growingPlacesOnDay(plant, readingDate)),
  ]

  const recentWeather = readings.filter(reading => reading.date >= from && reading.date <= to &&
    (wholeGarden || !reading.growingPlaceId || placesOnDay(reading.date).includes(reading.growingPlaceId)))
  const watering = events.filter(entry => {
    const wateringDate = day(entry.date)
    if (!wateringDate || wateringDate < from || wateringDate > to ||
      (entry.type !== 'watered' && !entry.activityTypes?.includes('watered'))) return false
    if (wholeGarden || entry.growingPlaceScope === 'entire-garden') return true
    const wateredPlants = entry.plantStoryIds ?? []
    if (linkedPlantIds.size && wateredPlants.length) return wateredPlants.some(id => linkedPlantIds.has(id))
    const placeIds = placesOnDay(wateringDate)
    return (entry.growingPlaceIds ?? []).some(id => placeIds.includes(id)) || plants.some(plant =>
      wateredPlants.includes(plant.id) && growingPlacesOnDay(plant, wateringDate).some(id => placeIds.includes(id)))
  }).sort((a, b) => b.date.localeCompare(a.date))

  return { range: { from, to }, readings: recentWeather, watering }
}

export function weatherForJournalEntry(readings: readonly GardenWeatherReading[],
  event: Pick<GardenEvent, 'date' | 'growingPlaceIds' | 'plantStoryIds' | 'plantGrowingTransitions'>, plants: readonly PlantStory[]) {
  const date = day(event.date)
  if (!date) return []
  const placeIds = [
    ...(event.growingPlaceIds ?? []),
    ...(event.plantGrowingTransitions ?? []).flatMap(move =>
      [move.fromGrowingPlaceId, move.toGrowingPlaceId].filter((id): id is string => Boolean(id))),
    ...plants.filter(plant => event.plantStoryIds?.includes(plant.id)).flatMap(plant => growingPlacesOnDay(plant, date)),
  ]
  return weatherOnDay(readings, date, placeIds)
}

export function weatherForPlant(garden: GardenData, plant: PlantStory) {
  const start = day(plant.sownDate) ?? day(plant.plantedDate)
  const split = garden.plantStoryLineageEvents?.find(event => event.sourcePlantStoryId === plant.id)
  const end = day(split?.date) ?? day(plant.completedAt) ?? localWeatherDate()
  if (!start) return []
  return (garden.weatherReadings ?? []).filter(reading => {
    if (reading.date < start || reading.date > end) return false
    if (!reading.growingPlaceId) return true
    return growingPlacesOnDay(plant, reading.date).includes(reading.growingPlaceId)
  })
}

export function weatherEvidenceSummary(reading: GardenWeatherReading) {
  const values = effectiveWeatherMeasurements(reading)
  const headlines = [
    values.rainfallMm !== undefined ? `Rain ${values.rainfallMm} mm` : undefined,
    values.minTemperatureC !== undefined ? `Low ${values.minTemperatureC} °C` : undefined,
    values.maxTemperatureC !== undefined ? `High ${values.maxTemperatureC} °C` : undefined,
    values.outdoorHumidityAvg !== undefined ? `Humidity ${values.outdoorHumidityAvg}%` : undefined,
  ].filter(Boolean)
  return headlines.length ? headlines.join(' · ') : weatherReadingDetail(reading)
}

export function weatherRelationshipOptions(garden: GardenData) {
  const places = new Map(garden.growingPlaces.map(place => [place.id, place.name]))
  return (garden.weatherReadings ?? []).map(reading => {
    const label = weatherReadingLabel(reading, reading.growingPlaceId
      ? places.get(reading.growingPlaceId) ?? 'Former Growing Place' : 'No specific Growing Place')
    const detail = weatherReadingDetail(reading)
    return {
      targetType: 'weather-reading' as const, targetId: reading.id, label, detail, date: reading.date,
      group: 'Garden Weather', searchText: [label, detail].filter(Boolean).join(' ').toLowerCase(),
    }
  })
}
