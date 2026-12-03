import { useRef, useState } from 'react'
import type { GardenWeatherLocation, HistoricalWeatherDay } from '../types'
import {
  forecastLocationKey, isHistoricalWeatherRange, isWeatherLocation, loadHistoricalWeather, shiftWeatherDate, supportsLocalForecast,
} from '../utils/localWeatherForecast'
import { localWeatherDate } from '../utils/weatherReadings'

export default function useHistoricalWeather(location: GardenWeatherLocation | undefined, start: string, end = start) {
  const [result, setResult] = useState<{ key: string; status: 'loading' | 'ready' | 'error'; days?: HistoricalWeatherDay[] }>()
  const sequence = useRef(0)
  const latest = shiftWeatherDate(localWeatherDate(), -1)
  const available = supportsLocalForecast()
  const hasLocation = isWeatherLocation(location)
  const validRange = isHistoricalWeatherRange(start, end, latest)
  const key = hasLocation ? JSON.stringify([forecastLocationKey(location), location.label, start, end]) : ''
  const active = result?.key === key ? result : undefined

  async function load() {
    if (!available || !hasLocation || !validRange) return
    const request = ++sequence.current
    setResult({ key, status: 'loading' })
    try {
      const days = await loadHistoricalWeather(location, start, end, latest)
      if (request === sequence.current) setResult({ key, status: 'ready', days })
    } catch {
      if (request === sequence.current) setResult({ key, status: 'error' })
    }
  }

  return { available, hasLocation, validRange, status: active?.status, days: active?.days, load }
}
