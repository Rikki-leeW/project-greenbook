import { useEffect, useState } from 'react'
import type { GardenWeatherLocation } from '../types'
import {
  forecastLocationKey, isWeatherLocation, loadSharedLocalForecast, supportsLocalForecast,
} from '../utils/localWeatherForecast'
import type { LocalWeatherForecast } from '../utils/localWeatherForecast'

export default function useLocalForecast(location?: GardenWeatherLocation) {
  const [requested, setRequested] = useState({ key: '', attempt: 0 })
  const [result, setResult] = useState<{ key: string; attempt: number; forecast?: LocalWeatherForecast }>()
  const available = supportsLocalForecast()
  const key = isWeatherLocation(location) ? forecastLocationKey(location) : ''
  const attempt = requested.key === key ? requested.attempt : 0
  const shouldLoad = available && Boolean(key && (location?.autoLoad || attempt))

  useEffect(() => {
    if (!shouldLoad || !location) return
    let active = true
    void loadSharedLocalForecast(location).then(
      forecast => { if (active) setResult({ key, attempt, forecast }) },
      () => { if (active) setResult({ key, attempt }) },
    )
    return () => { active = false }
  }, [attempt, key, location, shouldLoad])

  const settled = result?.key === key && result.attempt === attempt
  return {
    available,
    forecast: available && settled ? result.forecast : undefined,
    label: key ? location?.label : undefined,
    loading: shouldLoad && !settled,
    failed: shouldLoad && settled && !result.forecast,
    request: () => setRequested(current => ({ key, attempt: current.attempt + 1 })),
  }
}
