import type { GrowingGroundMethod, GrowingGroundType } from '../types'

type Preset<T extends string> = { value: T; label: string }

export const groundTypePresets: Preset<GrowingGroundType>[] = [
  { value: 'chalky-soil', label: 'Chalky soil' },
  { value: 'imported-topsoil', label: 'Imported topsoil' },
  { value: 'loam', label: 'Loam' },
  { value: 'native-clay', label: 'Native clay' },
  { value: 'native-soil', label: 'Native soil' },
  { value: 'peat-soil', label: 'Peat soil' },
  { value: 'rocky-soil', label: 'Rocky soil' },
  { value: 'sandy-soil', label: 'Sandy soil' },
  { value: 'silty-soil', label: 'Silty soil' },
  { value: 'not-sure', label: 'Not sure' },
]

export const growingSystemPresets: Preset<GrowingGroundMethod>[] = [
  { value: 'aeroponic', label: 'Aeroponics' },
  { value: 'aquaponic', label: 'Aquaponics' },
  { value: 'container-pot', label: 'Container or pot' },
  { value: 'deep-water-culture', label: 'Deep water culture' },
  { value: 'ebb-and-flow', label: 'Ebb & flow' },
  { value: 'filled-raised-bed', label: 'Filled raised bed' },
  { value: 'grow-bag-system', label: 'Grow bag' },
  { value: 'hugelkultur', label: 'H\u00fcgelkultur' },
  { value: 'hydroponic', label: 'Hydroponics' },
  { value: 'kratky', label: 'Kratky' },
  { value: 'layered-bed', label: 'Layered bed' },
  { value: 'mushroom-kit', label: 'Mushroom kit' },
  { value: 'nft', label: 'Nutrient film technique (NFT)' },
  { value: 'no-dig', label: 'No-dig' },
  { value: 'wicking-bed', label: 'Wicking bed' },
]
