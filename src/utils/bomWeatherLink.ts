export const BOM_LOCATION_FINDER = 'https://www.bom.gov.au/'
export const BOM_QUEENSLAND_OBSERVATIONS = 'https://www.bom.gov.au/qld/observations/'

export function parseBomWeatherUrl(value: string): string | undefined {
  if (!value.trim()) return
  const url = new URL(value.trim())
  if (url.protocol === 'https:' && ['www.bom.gov.au', 'bom.gov.au'].includes(url.hostname) &&
    !url.port && !url.username && !url.password) return url.href
  throw new Error('Enter a full https://www.bom.gov.au link.')
}
