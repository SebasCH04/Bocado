import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import {
  limits, placeKey, sameVisitLocation, validDate, validRating, validVisitLocation, visitOrder,
  type Journal, type Place, type Visit, type VisitInput, type VisitLocation,
} from './journal'

interface StoredPlace extends Place {
  key: string
}

type StoredVisit = Omit<Visit, 'mapPreview'>

type LegacyVisit = Omit<StoredVisit, 'dishes'> & {
  dish: string
  note: string
  rating: number
  photo?: Blob
}

function normalizeVisit(record: StoredVisit | LegacyVisit): StoredVisit {
  if ('dishes' in record) return record

  const { dish, note, rating, photo, ...visit } = record
  return { ...visit, dishes: [{ id: record.id, name: dish, note, rating, photo }] }
}

interface JournalDatabase extends DBSchema {
  places: {
    key: string
    value: StoredPlace
    indexes: { byKey: string }
  }
  visits: {
    key: string
    value: StoredVisit | LegacyVisit
  }
  mapPreviews: {
    key: string
    value: { visitId: string; image: Blob }
  }
}

let database: Promise<IDBPDatabase<JournalDatabase>> | undefined

function openJournal() {
  database ??= openDB<JournalDatabase>('bocado:' + import.meta.env.BASE_URL, 3, {
    upgrade(db, oldVersion) {
      if (oldVersion === 0) {
        db.createObjectStore('places', { keyPath: 'id' }).createIndex('byKey', 'key', { unique: true })
        db.createObjectStore('visits', { keyPath: 'id' })
      }
      if (oldVersion < 3) db.createObjectStore('mapPreviews', { keyPath: 'visitId' })
    },
    blocking(_current, _next, event) {
      const connection = event.target as IDBDatabase
      connection.close()
      database = undefined
    },
    terminated() {
      database = undefined
    },
  }).catch((error: unknown) => {
    database = undefined
    throw error
  })
  return database
}

export async function readJournal(): Promise<Journal> {
  const db = await openJournal()
  const tx = db.transaction(['places', 'visits', 'mapPreviews'])
  const [places, visits, previews] = await Promise.all([
    tx.objectStore('places').getAll(),
    tx.objectStore('visits').getAll(),
    tx.objectStore('mapPreviews').getAll(),
    tx.done,
  ])
  const previewByVisit = new Map(previews.map(({ visitId, image }) => [visitId, image]))
  return {
    places: places.map(({ id, name, area }) => ({ id, name, area })),
    visits: visits.map((record) => {
      const visit = normalizeVisit(record)
      return visit.location ? { ...visit, mapPreview: previewByVisit.get(visit.id) } : visit
    }).sort(visitOrder),
  }
}

export async function saveVisit(input: VisitInput) {
  const { location } = input
  if (location !== undefined && !validVisitLocation(location)) throw new Error('Elige una ubicación válida.')
  if (!validDate(input.date)) throw new Error('Elige una fecha válida.')
  if (!input.dishes.length) throw new Error('Agrega al menos un platillo.')
  if (new Set(input.dishes.map(({ id }) => id)).size !== input.dishes.length) {
    throw new Error('No se pudo guardar la lista de platillos.')
  }
  const dishes = input.dishes.map((dish, index) => {
    const name = dish.name.trim()
    const note = dish.note.trim()
    const number = index + 1
    if (!name || name.length > limits.dish) throw new Error('Escribe el nombre del platillo ' + number + '.')
    if (!validRating(dish.rating)) throw new Error('Elige de 1 a 5 estrellas para el platillo ' + number + '.')
    if (note.length > limits.note) throw new Error('El comentario del platillo ' + number + ' es demasiado largo.')
    if (dish.photo && (dish.photo.type !== 'image/jpeg' || dish.photo.size > limits.photo)) {
      throw new Error('No se pudo guardar la foto del platillo ' + number + '. Elige otra imagen.')
    }
    return { ...dish, name, note }
  })

  const choice = input.place
  const name = 'name' in choice ? choice.name.trim() : ''
  const area = 'area' in choice ? choice.area.trim() : ''
  if ('name' in choice && (!name || name.length > limits.name || area.length > limits.area)) {
    throw new Error('Escribe un nombre válido para el lugar.')
  }

  for (const [index, dish] of dishes.entries()) {
    const photo = dish.photo
    if (!photo) continue

    // WebKit can invalidate a rendered Blob when the same IndexedDB record is overwritten.
    try {
      const bytes = await photo.arrayBuffer()
      if (bytes.byteLength !== photo.size) throw new Error('Incomplete photo data')
      dish.photo = new Blob([bytes], { type: photo.type })
    } catch {
      throw new Error('No se pudo leer la foto del platillo ' + (index + 1) + '. Vuelve a abrir la visita e inténtalo de nuevo.')
    }
  }

  const db = await openJournal()
  const tx = db.transaction(['places', 'visits', 'mapPreviews'], 'readwrite')
  const places = tx.objectStore('places')
  const visits = tx.objectStore('visits')

  try {
    const previous = input.id ? await visits.get(input.id) : undefined
    if (input.id && !previous) throw new Error('Esta visita ya no está disponible.')

    let placeId: string
    if ('id' in choice) {
      const place = await places.get(choice.id)
      if (!place) throw new Error('Elige de nuevo el lugar de la visita.')
      placeId = place.id
    } else {
      const key = placeKey(name, area)
      const existingId = await places.index('byKey').getKey(key)
      placeId = existingId ?? crypto.randomUUID()
      if (!existingId) await places.add({ id: placeId, name, area, key })
    }

    const id = previous?.id ?? crypto.randomUUID()
    await visits.put({
      id, placeId, dishes, location, date: input.date,
      createdAt: previous?.createdAt ?? new Date().toISOString(),
    })
    if (previous && !sameVisitLocation(previous.location, location)) {
      await tx.objectStore('mapPreviews').delete(id)
    }
    await tx.done
    return id
  } catch (error) {
    await tx.done.catch(() => undefined)
    throw error
  }
}

export async function saveMapPreview(id: string, location: VisitLocation, image: Blob) {
  if (image.type !== 'image/jpeg' || image.size < 4 || image.size > limits.mapPreview) {
    throw new Error('La imagen del mapa no es válida.')
  }
  const db = await openJournal()
  // A preview download must not overwrite edits or recreate a deleted visit.
  const tx = db.transaction(['visits', 'mapPreviews'], 'readwrite')
  const visit = await tx.objectStore('visits').get(id)
  if (visit && sameVisitLocation(visit.location, location)) {
    await tx.objectStore('mapPreviews').put({ visitId: id, image })
  }
  await tx.done
}

export async function deleteVisit(id: string) {
  const db = await openJournal()
  const tx = db.transaction(['visits', 'mapPreviews'], 'readwrite')
  await Promise.all([
    tx.objectStore('visits').delete(id),
    tx.objectStore('mapPreviews').delete(id),
    tx.done,
  ])
}

export async function replaceJournal(journal: Journal) {
  const db = await openJournal()
  const tx = db.transaction(['places', 'visits', 'mapPreviews'], 'readwrite')
  const places = tx.objectStore('places')
  const visits = tx.objectStore('visits')
  const previews = tx.objectStore('mapPreviews')
  const writes: Promise<unknown>[] = [
    places.clear(),
    visits.clear(),
    previews.clear(),
    ...journal.places.map((place) => places.add({ ...place, key: placeKey(place.name, place.area) })),
  ]
  for (const { mapPreview, ...visit } of journal.visits) {
    writes.push(visits.add(visit))
    if (visit.location && mapPreview) writes.push(previews.add({ visitId: visit.id, image: mapPreview }))
  }
  await Promise.all([...writes, tx.done])
}
