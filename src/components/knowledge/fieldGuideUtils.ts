import { plantKey } from '../../utils/placePlanting'

const art: Record<string, number> = { tomato: 0, cauliflower: 1, carrot: 2, potato: 3, lettuce: 4, peas: 5, pumpkin: 6, strawberry: 7, rosemary: 8, calendula: 9, pear: 10 }

export function plantIllustrationTile(name: string) {
  return art[plantKey(name)] ?? 11
}

export function localDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function shiftDay(day: string, offset: number) {
  const date = new Date(day + 'T12:00:00')
  date.setDate(date.getDate() + offset)
  return localDay(date)
}
