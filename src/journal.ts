export interface Place {
  id: string
  name: string
  area: string
}

export interface Dish {
  id: string
  name: string
  note: string
  rating: number
  photo?: Blob
}

export interface VisitLocation {
  latitude: number
  longitude: number
}

export interface Visit {
  id: string
  placeId: string
  date: string
  createdAt: string
  dishes: Dish[]
  location?: VisitLocation
  mapPreview?: Blob
}

export interface Journal {
  places: Place[]
  visits: Visit[]
}

export type PlaceChoice = { id: string } | { name: string; area: string }

export interface VisitInput {
  id?: string
  place: PlaceChoice
  date: string
  dishes: Dish[]
  location?: VisitLocation
}

export const limits = {
  name: 100,
  area: 100,
  dish: 140,
  note: 2000,
  photo: 5 * 1024 * 1024,
  mapPreview: 512 * 1024,
}

export function validVisitLocation(value: unknown): value is VisitLocation {
  if (!value || typeof value !== 'object') return false
  const { latitude, longitude } = value as Partial<VisitLocation>
  return typeof latitude === 'number' && Math.abs(latitude) <= 90
    && typeof longitude === 'number' && Math.abs(longitude) <= 180
}

export function sameVisitLocation(first?: VisitLocation, second?: VisitLocation) {
  return first?.latitude === second?.latitude && first?.longitude === second?.longitude
}

export function searchable(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es').trim().replace(/\s+/g, ' ')
}

export function placeKey(name: string, area: string) {
  return JSON.stringify([searchable(name), searchable(area)])
}

export function today() {
  const date = new Date()
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

export function validDate(value: string) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value + 'T12:00:00Z')
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

const dateFormatter = new Intl.DateTimeFormat('es-CR', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
})

export function formatDate(value: string) {
  return dateFormatter.format(new Date(value + 'T12:00:00Z'))
}

export function visitOrder(a: Visit, b: Visit) {
  return b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
}

export function validRating(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5
}
