import type { GardenData } from '../types'

export interface GardenSyncReceipt {
  at: string
  revision: string
  plantStories: number
  journalEntries: number
  gardenNotes: number
  harvests: number
  photoAttachments: number
  mapFeatures?: number
  mappedPlaces?: number
}

function attachmentCount(value: unknown): number {
  if (Array.isArray(value)) return value.reduce((sum: number, item) => sum + attachmentCount(item), 0)
  if (!value || typeof value !== 'object') return 0
  return Object.entries(value).reduce((sum, [key, field]) => {
    if (key === 'photoMetadata' || key === 'galleryPhotos') return sum
    if (key === 'photoUrls' && Array.isArray(field)) return sum + field.filter(url => typeof url === 'string' && url.trim()).length
    return sum + attachmentCount(field)
  }, 0)
}

export function makeGardenSyncReceipt(garden: GardenData, revision: string, at: string): GardenSyncReceipt {
  return {
    at, revision, plantStories: garden.plantStories.length, journalEntries: garden.events.length,
    gardenNotes: garden.gardenNotes?.length ?? 0, harvests: garden.harvests.length,
    mapFeatures: (garden.gardenMapFeatures?.length ?? 0) + (garden.growingPlaces ?? []).reduce((count, place) => count + (place.layoutMapFeatures?.length ?? 0), 0),
    mappedPlaces: (garden.growingPlaces ?? []).filter(place => place.mapPosition || place.mapFootprint || place.layoutBoundary || place.layoutMarkers?.length || place.layoutStrokes?.length).length,
    photoAttachments: attachmentCount(garden) + (garden.galleryPhotos?.filter(photo => photo.photoUrl?.trim()).length ?? 0),
  }
}
