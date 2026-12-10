import {
  BlobReader, BlobWriter, TextReader, TextWriter, ZipReader, ZipWriter, type FileEntry,
} from '@zip.js/zip.js'
import {
  limits, placeKey, today, validDate, validRating,
  type Journal, type Place, type Visit,
} from './journal'

const fileLimit = 250 * 1024 * 1024
const manifestLimit = 10 * 1024 * 1024
const manifestName = 'bocado.json'
const zipOptions = { useWebWorkers: false }

type BackupVisit = Omit<Visit, 'photo'> & { photo?: string }

function imagePath(id: string) {
  return 'fotos/' + id + '.jpg'
}

export async function makeBackup(journal: Journal) {
  const photos = journal.visits.flatMap(({ id, photo }) => photo ? [{ name: imagePath(id), photo }] : [])
  const manifest = JSON.stringify({
    format: 'bocado',
    version: 1,
    places: journal.places,
    visits: journal.visits.map(({ photo, ...visit }) => ({
      ...visit, photo: photo ? imagePath(visit.id) : undefined,
    })),
  })

  const dataSize = new Blob([manifest]).size
  const photoSize = photos.reduce((sum, { photo }) => sum + photo.size, 0)
  if (dataSize > manifestLimit || dataSize + photoSize > fileLimit) {
    throw new Error('El diario supera el tamaño admitido para una copia.')
  }

  const writer = new ZipWriter(new BlobWriter('application/zip'), { ...zipOptions, level: 0 })
  await writer.add(manifestName, new TextReader(manifest))
  for (const { name, photo } of photos) {
    await writer.add(name, new BlobReader(photo))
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

function parseManifest(text: string): { places: Place[]; visits: BackupVisit[] } {
  const data = object(JSON.parse(text))
  if (data.format !== 'bocado' || data.version !== 1 || !Array.isArray(data.places)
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
    const dish = field(row.dish, limits.dish, true)
    const note = field(row.note, limits.note)
    const rating = row.rating
    const createdAt = field(row.createdAt, 24, true)
    const timestamp = new Date(createdAt)
    if (visitIds.has(id) || !placeIds.has(placeId) || !validDate(date) || !validRating(rating)
      || Number.isNaN(timestamp.getTime()) || timestamp.toISOString() !== createdAt
      || (row.photo !== undefined && row.photo !== imagePath(id))) invalidBackup()
    visitIds.add(id)
    return { id, placeId, date, dish, note, rating, createdAt, photo: row.photo }
  })

  return { places, visits }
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
    const restored: Visit[] = []
    let photos = 0
    for (const { photo: path, ...visit } of visits) {
      if (!path) {
        restored.push(visit)
        continue
      }
      const entry = entries.get(path)
      if (!entry || entry.uncompressedSize < 4 || entry.uncompressedSize > limits.photo) invalidBackup()
      const photo = await entry.getData(new BlobWriter('image/jpeg'), { checkSignature: true })
      const header = new Uint8Array(await photo.slice(0, 3).arrayBuffer())
      if (header[0] !== 255 || header[1] !== 216 || header[2] !== 255) invalidBackup()
      restored.push({ ...visit, photo })
      photos += 1
    }
    if (entries.size !== photos + 1) invalidBackup()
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
