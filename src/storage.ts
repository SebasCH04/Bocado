import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import {
  limits, placeKey, validDate, validRating, visitOrder,
  type Journal, type Place, type Visit, type VisitInput,
} from './journal'

interface StoredPlace extends Place {
  key: string
}

interface JournalDatabase extends DBSchema {
  places: {
    key: string
    value: StoredPlace
    indexes: { byKey: string }
  }
  visits: {
    key: string
    value: Visit
  }
}

let database: Promise<IDBPDatabase<JournalDatabase>> | undefined

function openJournal() {
  database ??= openDB<JournalDatabase>('bocado:' + import.meta.env.BASE_URL, 1, {
    upgrade(db) {
      db.createObjectStore('places', { keyPath: 'id' }).createIndex('byKey', 'key', { unique: true })
      db.createObjectStore('visits', { keyPath: 'id' })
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
    visits: visits.sort(visitOrder),
  }
}

export async function saveVisit(input: VisitInput) {
  const dish = input.dish.trim()
  const note = input.note.trim()
  if (!validDate(input.date)) throw new Error('Elige una fecha válida.')
  if (!dish || dish.length > limits.dish) throw new Error('Escribe qué comiste.')
  if (!validRating(input.rating)) throw new Error('Elige una calificación de 1 a 5 estrellas.')
  if (note.length > limits.note) throw new Error('El comentario es demasiado largo.')
  if (input.photo && (input.photo.type !== 'image/jpeg' || input.photo.size > limits.photo)) {
    throw new Error('No se pudo guardar la foto. Elige otra imagen.')
  }

  const choice = input.place
  const name = 'name' in choice ? choice.name.trim() : ''
  const area = 'area' in choice ? choice.area.trim() : ''
  if ('name' in choice && (!name || name.length > limits.name || area.length > limits.area)) {
    throw new Error('Escribe un nombre válido para el lugar.')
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
      id, placeId, dish, note, date: input.date, rating: input.rating,
      createdAt: previous?.createdAt ?? new Date().toISOString(),
      photo: input.photo,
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
