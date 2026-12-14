import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { CalendarDays, Camera, ImagePlus, MapPin, Plus, Star, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { limits, searchable, today, validRating, type Dish, type Place, type Visit, type VisitInput } from './journal'
import { LocationPicker } from './LocationPicker'
import { preparePhoto } from './photos'
import { BackLink, ErrorMessage, Photo } from './ui'

function PlaceField({ places, selected, name, area, setName, setArea, choose }: {
  places: Place[]
  selected?: Place
  name: string
  area: string
  setName: (name: string) => void
  setArea: (area: string) => void
  choose: (place?: Place) => void
}) {
  const query = searchable(name)
  const matches = places.filter((place) => searchable(place.name).includes(query)).slice(0, 5)

  if (selected) {
    return (
      <div className="chosen-place">
        <MapPin size={20} aria-hidden="true" />
        <span><strong>{selected.name}</strong>{selected.area && <small>{selected.area}</small>}</span>
        <button type="button" className="inline-button" onClick={() => choose()}>Cambiar</button>
      </div>
    )
  }

  return (
    <>
      <label className="field" htmlFor="nombre-lugar">
        Nombre del lugar
        <input id="nombre-lugar" value={name} onChange={(e) => setName(e.target.value)}
          placeholder="Ej. Café de la Esquina" required maxLength={limits.name} autoComplete="off" />
      </label>
      {matches.length > 0 && (
        <div className="suggestions">
          <span className="meta">Lugares guardados</span>
          {matches.map((place) => (
            <button type="button" className="suggestion" key={place.id} onClick={() => choose(place)}>
              <MapPin size={16} aria-hidden="true" />
              <span>{place.name}{place.area && <small>{place.area}</small>}</span>
            </button>
          ))}
        </div>
      )}
      <label className="field">
        <span>Zona <small>Opcional</small></span>
        <input value={area} onChange={(e) => setArea(e.target.value)}
          placeholder="Ej. Barrio Escalante" maxLength={limits.area} autoComplete="off" />
      </label>
    </>
  )
}

type DishDraft = Dish & { preparingPhoto?: boolean; photoError?: string }

function newDish(): DishDraft {
  return { id: crypto.randomUUID(), name: '', note: '', rating: 0 }
}

function DishFields({ dish, number, canRemove, update, pickPhoto, remove }: {
  dish: DishDraft
  number: number
  canRemove: boolean
  update: (changes: Partial<DishDraft>) => void
  pickPhoto: (event: ChangeEvent<HTMLInputElement>) => void
  remove: () => void
}) {
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  const ratingLabel = 'rating-label-' + dish.id

  return (
    <div className="dish-fields" role="group" aria-labelledby={'dish-heading-' + dish.id}>
      <div className="dish-heading">
        <h3 id={'dish-heading-' + dish.id}>Platillo {number}</h3>
        {canRemove && (
          <button type="button" className="inline-button remove-dish"
            aria-label={'Quitar platillo ' + number} onClick={remove}>Quitar</button>
        )}
      </div>
      <label className="field">
        ¿Qué comiste?
        <input id={'dish-name-' + dish.id} value={dish.name} onChange={(e) => update({ name: e.target.value })}
          placeholder="Ej. Tacos de pescado" required maxLength={limits.dish} />
      </label>
      <div className="rating-field" role="radiogroup" aria-labelledby={ratingLabel} aria-required="true">
        <div className="rating-label">
          <span id={ratingLabel}>Calificación</span>
          {dish.rating > 0 && <span className="rating-value" aria-hidden="true">{dish.rating}/5</span>}
        </div>
        <div className="rating-buttons">
          {[1, 2, 3, 4, 5].map((star) => (
            <label key={star} className={'star-button' + (star <= dish.rating ? ' filled' : '')}>
              <input type="radio" name={'rating-' + dish.id} value={star}
                id={star === 1 ? 'dish-rating-' + dish.id : undefined}
                aria-label={star + (star === 1 ? ' estrella' : ' estrellas')}
                checked={dish.rating === star} onChange={() => update({ rating: star })} />
              <Star size={26} aria-hidden="true" />
            </label>
          ))}
        </div>
      </div>
      <label className="field">
        <span>Comentario <small>Opcional</small></span>
        <textarea value={dish.note} onChange={(e) => update({ note: e.target.value })} rows={3}
          placeholder="¿Qué te gustó de este platillo?" maxLength={limits.note} />
      </label>
      <div className="dish-photo">
        <p className="field-label">Foto <small>Opcional</small></p>
        {dish.photo && (
          <div className="photo-preview">
            <Photo photo={dish.photo} alt="Vista previa de la foto" eager />
            <button type="button" className="icon-button remove-photo" aria-label="Quitar foto"
              onClick={() => update({ photo: undefined })} disabled={dish.preparingPhoto}>
              <X size={19} aria-hidden="true" />
            </button>
          </div>
        )}
        <div className="actions action-pair">
          <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={pickPhoto} />
          <input ref={gallery} type="file" accept="image/*" hidden onChange={pickPhoto} />
          <button type="button" className="button secondary" disabled={dish.preparingPhoto}
            onClick={() => camera.current?.click()}>
            <Camera size={18} aria-hidden="true" /> Tomar foto
          </button>
          <button type="button" className="button secondary" disabled={dish.preparingPhoto}
            onClick={() => gallery.current?.click()}>
            <ImagePlus size={18} aria-hidden="true" /> Elegir foto
          </button>
        </div>
        {dish.preparingPhoto && <p className="meta" role="status">Preparando foto…</p>}
        <ErrorMessage message={dish.photoError} />
      </div>
    </div>
  )
}

export function VisitForm({ places, initialVisit, initialPlace, cancelTo, onSave }: {
  places: Place[]
  initialVisit?: Visit
  initialPlace?: Place
  cancelTo: string
  onSave: (input: VisitInput) => Promise<void>
}) {
  const [place, choosePlace] = useState(initialPlace)
  const [name, setName] = useState('')
  const [area, setArea] = useState('')
  const [date, setDate] = useState(initialVisit?.date ?? today())
  const [location, setLocation] = useState(initialVisit?.location)
  const [choosingLocation, setChoosingLocation] = useState(false)
  const locationButton = useRef<HTMLButtonElement>(null)
  const [dishes, setDishes] = useState<DishDraft[]>(() => initialVisit?.dishes ?? [newDish()])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const isPreparing = dishes.some((dish) => dish.preparingPhoto)

  function updateDish(id: string, changes: Partial<DishDraft>) {
    setDishes((current) => current.map((dish) => dish.id === id ? { ...dish, ...changes } : dish))
  }

  function addDish() {
    const dish = newDish()
    setDishes((current) => [...current, dish])
    requestAnimationFrame(() => document.getElementById('dish-name-' + dish.id)?.focus())
  }

  async function pickPhoto(id: string, event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return

    updateDish(id, { preparingPhoto: true, photoError: undefined })
    try {
      updateDish(id, { photo: await preparePhoto(file), preparingPhoto: false })
    } catch {
      updateDish(id, {
        preparingPhoto: false,
        photoError: 'No se pudo abrir la foto. Toma una nueva o elige otra de tu galería.',
      })
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || isPreparing) return
    setError('')
    const unratedIndex = dishes.findIndex((dish) => !validRating(dish.rating))
    if (unratedIndex !== -1) {
      setError('Elige de 1 a 5 estrellas para el platillo ' + (unratedIndex + 1) + '.')
      document.getElementById('dish-rating-' + dishes[unratedIndex].id)?.focus()
      return
    }

    setBusy(true)
    try {
      await onSave({
        id: initialVisit?.id,
        place: place ? { id: place.id } : { name, area },
        date,
        location,
        dishes: dishes.map(({ id, name, rating, note, photo }) => ({ id, name, rating, note, photo })),
      })
    } catch (failure) {
      const message = failure instanceof Error && !(failure instanceof DOMException)
        ? failure.message : 'No se pudo guardar la visita. Comprueba el espacio disponible e inténtalo de nuevo.'
      setError(message)
      setBusy(false)
    }
  }

  return (
    <div className="narrow">
      <BackLink to={cancelTo} />
      <div className="page-heading">
        <div>
          <h1>{initialVisit ? 'Editar visita' : 'Nueva visita'}</h1>
          <p>Guarda los detalles de tu comida.</p>
        </div>
      </div>
      <form onSubmit={(event) => void submit(event)} className="visit-form">
        <fieldset className="form-section" aria-labelledby="visit-place-title" disabled={busy}>
          <h2 id="visit-place-title">Lugar</h2>
          <PlaceField places={places} selected={place} name={name} area={area}
            setName={setName} setArea={setArea} choose={choosePlace} />
          <div className="location-field">
            <p className="location-field-label">Ubicación <small>Opcional</small></p>
            {location && <p className="meta" role="status">
              Punto elegido. {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
            </p>}
            <div className="actions action-pair">
              <button type="button" className="button secondary" ref={locationButton}
                onClick={() => setChoosingLocation(true)}>
                <MapPin size={18} aria-hidden="true" /> {location ? 'Cambiar ubicación' : 'Agregar ubicación'}
              </button>
              {location && (
                <button type="button" className="button text-danger" onClick={() => {
                  setLocation(undefined)
                  locationButton.current?.focus()
                }}>Quitar ubicación</button>
              )}
            </div>
          </div>
        </fieldset>

        <fieldset className="form-section" aria-labelledby="visit-experience-title" disabled={busy}>
          <h2 id="visit-experience-title">Tu experiencia</h2>
          <label className="field">
            Fecha de la visita
            <span className="date-control">
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
              <CalendarDays className="date-icon" size={18} aria-hidden="true" />
            </span>
          </label>
          <div className="dish-list">
            {dishes.map((dish, index) => (
              <DishFields key={dish.id} dish={dish} number={index + 1} canRemove={dishes.length > 1}
                update={(changes) => updateDish(dish.id, changes)}
                pickPhoto={(event) => void pickPhoto(dish.id, event)}
                remove={() => setDishes((current) => current.filter((item) => item.id !== dish.id))} />
            ))}
          </div>
          <button type="button" className="button secondary add-dish" onClick={addDish}>
            <Plus size={19} aria-hidden="true" /> Agregar platillo
          </button>
        </fieldset>

        <ErrorMessage message={error} />
        <div className="actions action-pair form-actions">
          <button type="submit" className="button primary" disabled={busy || isPreparing}>
            {busy ? 'Guardando…' : initialVisit ? 'Guardar cambios' : 'Guardar visita'}
          </button>
          <Link className="button secondary" to={cancelTo}>Cancelar</Link>
        </div>
      </form>
      {choosingLocation && (
        <LocationPicker initial={location} placeQuery={[place?.name ?? name, place?.area ?? area].join(' ').trim()}
          onCancel={() => setChoosingLocation(false)} onConfirm={(point) => {
            setLocation(point)
            setChoosingLocation(false)
          }} />
      )}
    </div>
  )
}
