import {
  BlobReader, BlobWriter, TextReader, TextWriter, ZipReader, ZipWriter, type FileEntry,
} from '@zip.js/zip.js'
import {
  limits, placeKey, today, validDate, validRating, validVisitLocation,
  type Dish, type Journal, type Place, type Visit,
} from './journal'

const fileLimit = 250 * 1024 * 1024
const manifestLimit = 10 * 1024 * 1024
const manifestName = 'bocado.json'
const zipOptions = { useWebWorkers: false }

type BackupDish = Omit<Dish, 'photo'> & { photo?: string }
type BackupVisit = Omit<Visit, 'dishes' | 'mapPreview'> & { dishes: BackupDish[]; mapPreview?: string }

function imagePath(visitId: string, dishId: string) {
  return 'fotos/' + visitId + '-' + dishId + '.jpg'
}

function mapPath(visitId: string) {
  return 'mapas/' + visitId + '.jpg'
}

export async function makeBackup(journal: Journal) {
  const images: { name: string; image: Blob }[] = []
  const visits: BackupVisit[] = journal.visits.map(({ dishes, mapPreview, ...visit }) => {
    const savedMap = visit.location && mapPreview ? mapPath(visit.id) : undefined
    if (savedMap && mapPreview) images.push({ name: savedMap, image: mapPreview })
    return {
      ...visit,
      mapPreview: savedMap,
      dishes: dishes.map(({ photo, ...dish }) => {
        if (!photo) return dish
        const name = imagePath(visit.id, dish.id)
        images.push({ name, image: photo })
        return { ...dish, photo: name }
      }),
    }
  })
  const manifest = JSON.stringify({
    format: 'bocado',
    version: 3,
    places: journal.places,
    visits,
  })

  const dataSize = new Blob([manifest]).size
  const imageSize = images.reduce((sum, { image }) => sum + image.size, 0)
  if (dataSize > manifestLimit || dataSize + imageSize > fileLimit) {
    throw new Error('El diario supera el tamaño admitido para una copia.')
  }

  const writer = new ZipWriter(new BlobWriter('application/zip'), { ...zipOptions, level: 0 })
  await writer.add(manifestName, new TextReader(manifest))
  for (const { name, image } of images) {
    await writer.add(name, new BlobReader(image))
  }
  const blob = await writer.close()
  if (blob.size > fileLimit) throw new Error('El diario supera el tamaño admitido para una copia.')
  return new File([blob], 'bocado-' + today() + '.zip', { type: 'application/zip' })
}

function invalidBackup(): never {
  throw new Error('El archivo no es una copia válida de Bocado.')
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalidBackup()
  return value as Record<string, unknown>
}

function field(value: unknown, max: number, required = false) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) invalidBackup()
  return value
}

function identifier(value: unknown) {
  const id = field(value, 36, true)
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) invalidBackup()
  return id
}

function parseDish(row: Record<string, unknown>, id: string, expectedPhoto: string): BackupDish {
  const name = field(row.name, limits.dish, true)
  const note = field(row.note, limits.note)
  const rating = row.rating
  const photo = row.photo
  if (!validRating(rating) || (photo !== undefined && photo !== expectedPhoto)) invalidBackup()
  return { id, name, note, rating, photo }
}

function parseDishes(row: Record<string, unknown>, visitId: string, version: 1 | 2 | 3): BackupDish[] {
  if (version === 1) {
    return [parseDish({ ...row, name: row.dish }, visitId, 'fotos/' + visitId + '.jpg')]
  }
  if (!Array.isArray(row.dishes) || row.dishes.length === 0) invalidBackup()
  const ids = new Set<string>()
  return row.dishes.map((item: unknown) => {
    const dish = object(item)
    const id = identifier(dish.id)
    if (ids.has(id)) invalidBackup()
    ids.add(id)
    return parseDish(dish, id, imagePath(visitId, id))
  })
}

function parseManifest(text: string): { places: Place[]; visits: BackupVisit[] } {
  const data = object(JSON.parse(text))
  const version = data.version
  if (data.format !== 'bocado' || (version !== 1 && version !== 2 && version !== 3) || !Array.isArray(data.places)
    || !Array.isArray(data.visits)) invalidBackup()

  const placeIds = new Set<string>()
  const placeKeys = new Set<string>()
  const places = data.places.map((item: unknown) => {
    const row = object(item)
    const id = identifier(row.id)
    const name = field(row.name, limits.name, true)
    const area = field(row.area, limits.area)
    const key = placeKey(name, area)
    if (placeIds.has(id) || placeKeys.has(key)) invalidBackup()
    placeIds.add(id)
    placeKeys.add(key)
    return { id, name, area }
  })

  const visitIds = new Set<string>()
  const visits = data.visits.map((item: unknown) => {
    const row = object(item)
    const id = identifier(row.id)
    const placeId = identifier(row.placeId)
    const date = field(row.date, 10, true)
    const createdAt = field(row.createdAt, 24, true)
    const timestamp = new Date(createdAt)
    if (visitIds.has(id) || !placeIds.has(placeId) || !validDate(date)
      || Number.isNaN(timestamp.getTime()) || timestamp.toISOString() !== createdAt) invalidBackup()
    visitIds.add(id)
    const location = version === 3 ? row.location : undefined
    const mapPreview = version === 3 ? row.mapPreview : undefined
    if (location !== undefined && !validVisitLocation(location)) invalidBackup()
    if (mapPreview !== undefined && (!location || mapPreview !== mapPath(id))) invalidBackup()
    return {
      id, placeId, date, createdAt, dishes: parseDishes(row, id, version),
      location: location && { latitude: location.latitude, longitude: location.longitude },
      mapPreview,
    }
  })

  return { places, visits }
}

async function readJpeg(entries: Map<string, FileEntry>, path: string, maxSize: number) {
  const entry = entries.get(path)
  if (!entry || entry.uncompressedSize < 4 || entry.uncompressedSize > maxSize) invalidBackup()
  const photo = await entry.getData(new BlobWriter('image/jpeg'), { checkSignature: true })
  const header = new Uint8Array(await photo.slice(0, 3).arrayBuffer())
  if (header[0] !== 255 || header[1] !== 216 || header[2] !== 255) invalidBackup()
  entries.delete(path)
  return photo
}

export async function parseBackup(file: File): Promise<Journal> {
  if (file.size > fileLimit) throw new Error('La copia supera el tamaño admitido por Bocado.')
  const reader = new ZipReader(new BlobReader(file), zipOptions)
  try {
    const entries = new Map<string, FileEntry>()
    let totalSize = 0
    for (const entry of await reader.getEntries()) {
      if (entry.directory || entry.encrypted || entries.has(entry.filename)) invalidBackup()
      totalSize += entry.uncompressedSize
      if (totalSize > fileLimit) invalidBackup()
      entries.set(entry.filename, entry)
    }
    const index = entries.get(manifestName)
    if (!index || index.uncompressedSize > manifestLimit) invalidBackup()
    const manifest = await index.getData(new TextWriter(), { checkSignature: true })
    const { places, visits } = parseManifest(manifest)
    entries.delete(manifestName)

    const restored: Visit[] = []
    for (const { dishes, mapPreview, ...visit } of visits) {
      const restoredDishes: Dish[] = []
      for (const { photo, ...dish } of dishes) {
        restoredDishes.push({ ...dish, photo: photo ? await readJpeg(entries, photo, limits.photo) : undefined })
      }
      const image = mapPreview ? await readJpeg(entries, mapPreview, limits.mapPreview) : undefined
      restored.push({ ...visit, dishes: restoredDishes, mapPreview: image })
    }
    if (entries.size !== 0) invalidBackup()
    return { places, visits: restored }
  } catch {
    return invalidBackup()
  } finally {
    await reader.close()
  }
}

export async function saveBackupFile(file: File) {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
    }
  }

  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
