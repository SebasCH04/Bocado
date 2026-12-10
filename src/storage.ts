import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import {
  limits, placeKey, validDate, validRating, visitOrder,
  type Journal, type Place, type Visit, type VisitInput,
} from './journal'

interface StoredPlace extends Place {
  key: string
}

type LegacyVisit = Omit<Visit, 'dishes'> & {
  dish: string
  note: string
  rating: number
  photo?: Blob
}

function normalizeVisit(record: Visit | LegacyVisit): Visit {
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
    value: Visit | LegacyVisit
  }
}

let database: Promise<IDBPDatabase<JournalDatabase>> | undefined

function openJournal() {
  database ??= openDB<JournalDatabase>('bocado:' + import.meta.env.BASE_URL, 2, {
    upgrade(db, oldVersion) {
      if (oldVersion === 0) {
        db.createObjectStore('places', { keyPath: 'id' }).createIndex('byKey', 'key', { unique: true })
        db.createObjectStore('visits', { keyPath: 'id' })
      }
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
  const tx = db.transaction(['places', 'visits'])
  const [places, visits] = await Promise.all([
    tx.objectStore('places').getAll(),
    tx.objectStore('visits').getAll(),
    tx.done,
  ])
  return {
    places: places.map(({ id, name, area }) => ({ id, name, area })),
    visits: visits.map(normalizeVisit).sort(visitOrder),
  }
}

export async function saveVisit(input: VisitInput) {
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
  const tx = db.transaction(['places', 'visits'], 'readwrite')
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
      id, placeId, dishes, date: input.date,
      createdAt: previous?.createdAt ?? new Date().toISOString(),
    })
    await tx.done
    return id
  } catch (error) {
    await tx.done.catch(() => undefined)
    throw error
  }
}

export async function deleteVisit(id: string) {
  const db = await openJournal()
  await db.delete('visits', id)
}

export async function replaceJournal(journal: Journal) {
  const db = await openJournal()
  const tx = db.transaction(['places', 'visits'], 'readwrite')
  const places = tx.objectStore('places')
  const visits = tx.objectStore('visits')
  await Promise.all([
    places.clear(),
    visits.clear(),
    ...journal.places.map((place) => places.add({ ...place, key: placeKey(place.name, place.area) })),
    ...journal.visits.map((visit) => visits.add(visit)),
    tx.done,
  ])
}
