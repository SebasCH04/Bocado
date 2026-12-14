import { limits, validVisitLocation, type VisitLocation } from './journal'

const apiKey = import.meta.env.VITE_GEOAPIFY_KEY?.trim()
export const hasMapService = Boolean(apiKey)
const mapStyle = 'osm-bright'
export const mapTiles = 'https://maps.geoapify.com/v1/tile/' + mapStyle
  + '/{z}/{x}/{y}.png?apiKey=' + encodeURIComponent(apiKey ?? '')

export type NavigationApp = 'waze' | 'google'
export type NavigationPreference = NavigationApp | 'ask'

const preferenceKey = 'bocado:' + import.meta.env.BASE_URL + ':navigation'

export function navigationPreference(): NavigationPreference {
  try {
    const value = localStorage.getItem(preferenceKey)
    if (value === 'waze' || value === 'google') return value
  } catch {
    // The chooser is still available when browser storage is disabled.
  }
  return 'ask'
}

export function saveNavigationPreference(value: NavigationPreference) {
  localStorage.setItem(preferenceKey, value)
}

export function navigationUrl(app: NavigationApp, { latitude, longitude }: VisitLocation) {
  const point = latitude + ',' + longitude
  if (app === 'waze') {
    const url = new URL('https://waze.com/ul')
    url.search = new URLSearchParams({ ll: point, navigate: 'yes', utm_source: 'bocado' }).toString()
    return url.href
  }
  const url = new URL('https://www.google.com/maps/dir/')
  url.search = new URLSearchParams({ api: '1', destination: point, travelmode: 'driving' }).toString()
  return url.href
}

interface LocationResult {
  label: string
  point: VisitLocation
}

export async function searchLocations(query: string, signal: AbortSignal): Promise<LocationResult[]> {
  const url = new URL('https://api.geoapify.com/v1/geocode/search')
  url.search = new URLSearchParams({
    text: query, lang: 'es', limit: '5', format: 'json', bias: 'countrycode:cr', apiKey: apiKey ?? '',
  }).toString()
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('Location search failed')
  const { results } = await response.json() as {
    results: { lat: number; lon: number; formatted: string }[]
  }
  return results.flatMap(({ lat, lon, formatted }) => {
    const point = { latitude: lat, longitude: lon }
    return validVisitLocation(point) && typeof formatted === 'string' && formatted.trim()
      ? [{ point, label: formatted }]
      : []
  })
}

export async function fetchMapPreview({ latitude, longitude }: VisitLocation, signal: AbortSignal) {
  const url = new URL('https://maps.geoapify.com/v1/staticmap')
  const point = 'lonlat:' + longitude + ',' + latitude
  url.search = new URLSearchParams({
    style: mapStyle, width: '720', height: '360', format: 'jpeg', zoom: '16', lang: 'es',
    center: point, marker: point + ';color:#963f2e;size:42', apiKey: apiKey ?? '',
  }).toString()
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('Map preview request failed')
  const image = await response.blob()
  if (image.type !== 'image/jpeg' || image.size < 4 || image.size > limits.mapPreview) {
    throw new Error('Invalid map preview')
  }
  const header = new Uint8Array(await image.slice(0, 3).arrayBuffer())
  if (header[0] !== 255 || header[1] !== 216 || header[2] !== 255) {
    throw new Error('Invalid JPEG header')
  }
  return image
}
