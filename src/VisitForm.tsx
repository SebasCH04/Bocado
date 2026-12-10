import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Camera, ImagePlus, MapPin, Star, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { limits, searchable, today, validRating, type Place, type Visit, type VisitInput } from './journal'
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
  const [dish, setDish] = useState(initialVisit?.dish ?? '')
  const [note, setNote] = useState(initialVisit?.note ?? '')
  const [rating, setRating] = useState(initialVisit?.rating ?? 0)
  const [photo, setPhoto] = useState(initialVisit?.photo)
  const [busy, setBusy] = useState(false)
  const [isPreparing, setIsPreparing] = useState(false)
  const [error, setError] = useState('')
  const [photoError, setPhotoError] = useState('')
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  const firstStar = useRef<HTMLInputElement>(null)

  async function pickPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    setPhotoError('')
    setIsPreparing(true)
    try {
      setPhoto(await preparePhoto(file))
    } catch {
      setPhotoError('No se pudo abrir la foto. Toma una nueva o elige otra de tu galería.')
    } finally {
      setIsPreparing(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || isPreparing) return
    setError('')
    if (!validRating(rating)) {
      setError('Elige una calificación de 1 a 5 estrellas.')
      firstStar.current?.focus()
      return
    }
    setBusy(true)
    try {
      await onSave({
        id: initialVisit?.id,
        place: place ? { id: place.id } : { name, area },
        date, dish, note, rating, photo,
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
        <fieldset className="form-section">
          <legend>Lugar</legend>
          <PlaceField places={places} selected={place} name={name} area={area}
            setName={setName} setArea={setArea} choose={choosePlace} />
        </fieldset>

        <fieldset className="form-section">
          <legend>Tu experiencia</legend>
          <div className="form-row">
            <label className="field">
              ¿Qué comiste?
              <input value={dish} onChange={(e) => setDish(e.target.value)}
                placeholder="Ej. Tacos de pescado" required maxLength={limits.dish} />
            </label>
            <label className="field date-field">
              Fecha
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
          </div>
          <div className="rating-field" role="radiogroup" aria-labelledby="rating-label">
            <span id="rating-label">Calificación</span>
            <div className="rating-buttons">
              {[1, 2, 3, 4, 5].map((star) => (
                <label key={star} className={'star-button' + (star <= rating ? ' filled' : '')}>
                  <input type="radio" name="rating" value={star}
                    ref={star === 1 ? firstStar : undefined}
                    aria-label={star + (star === 1 ? ' estrella' : ' estrellas')}
                    checked={rating === star} onChange={() => setRating(star)} />
                  <Star size={26} aria-hidden="true" />
                </label>
              ))}
              {rating > 0 && <span className="rating-value" aria-hidden="true">{rating}/5</span>}
            </div>
          </div>
          <label className="field">
            <span>Comentario <small>Opcional</small></span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3}
              placeholder="¿Qué te gustó? ¿Qué pedirías la próxima vez?" maxLength={limits.note} />
          </label>
        </fieldset>

        <fieldset className="form-section">
          <legend>Foto <small>Opcional</small></legend>
          {photo && (
            <div className="photo-preview">
              <Photo photo={photo} alt="Vista previa de la foto" eager />
              <button type="button" className="icon-button remove-photo" aria-label="Quitar foto"
                onClick={() => setPhoto(undefined)} disabled={isPreparing}>
                <X size={19} aria-hidden="true" />
              </button>
            </div>
          )}
          <div className="actions">
            <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void pickPhoto(e)} />
            <input ref={gallery} type="file" accept="image/*" hidden onChange={(e) => void pickPhoto(e)} />
            <button type="button" className="button secondary" disabled={isPreparing} onClick={() => camera.current?.click()}>
              <Camera size={18} aria-hidden="true" /> Tomar foto
            </button>
            <button type="button" className="button secondary" disabled={isPreparing} onClick={() => gallery.current?.click()}>
              <ImagePlus size={18} aria-hidden="true" /> Elegir de Fotos
            </button>
          </div>
          {isPreparing && <p className="meta" role="status">Preparando foto…</p>}
          <ErrorMessage message={photoError} />
        </fieldset>

        <ErrorMessage message={error} />
        <div className="actions form-actions">
          <button type="submit" className="button primary" disabled={busy || isPreparing}>
            {busy ? 'Guardando…' : initialVisit ? 'Guardar cambios' : 'Guardar visita'}
          </button>
          <Link className="button secondary" to={cancelTo}>Cancelar</Link>
        </div>
      </form>
    </div>
  )
}
