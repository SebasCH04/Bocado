import { useState } from 'react'
import { ArrowRight, ChevronRight, MapPin, Pencil, Plus, Trash2, Utensils } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatDate, searchable, type Journal, type Place, type Visit } from './journal'
import { BackLink, ConfirmDialog, EmptyState, ErrorMessage, Photo, SearchBox, Stars } from './ui'
import { VisitMap } from './VisitMap'

function VisitCards({ visits, places }: { visits: Visit[]; places: Place[] }) {
  const names = new Map(places.map((place) => [place.id, place.name]))

  return (
    <ul className="visit-grid">
      {visits.map((visit) => {
        const [first] = visit.dishes
        const cover = visit.dishes.find((dish) => dish.photo)?.photo
        const hasMultipleDishes = visit.dishes.length > 1

        return (
          <li key={visit.id}>
            <Link className="visit-card" to={'/visitas/' + visit.id}>
              {cover && <Photo photo={cover} alt="" className="card-photo" />}
              <div className="visit-card-content">
                <span className="meta">{formatDate(visit.date)}</span>
                <h2>{hasMultipleDishes ? visit.dishes.length + ' platillos' : first.name}</h2>
                <span className="card-place"><MapPin size={15} aria-hidden="true" />{names.get(visit.placeId)}</span>
                {hasMultipleDishes ? (
                  <ul className="card-dishes">
                    {visit.dishes.map((dish) => <li key={dish.id}><span>{dish.name}</span><Stars rating={dish.rating} /></li>)}
                  </ul>
                ) : (
                  <>
                    <Stars rating={first.rating} />
                    {first.note && <p className="card-note">{first.note}</p>}
                  </>
                )}
              </div>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

export function Diary({ journal }: { journal: Journal }) {
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Mi diario</h1>
          <p>Tus comidas, tus lugares y lo que vale la pena recordar.</p>
        </div>
        {journal.visits.length > 0 && (
          <Link className="button primary mobile-new" to="/visitas/nueva">
            <Plus size={19} aria-hidden="true" /> Nueva visita
          </Link>
        )}
      </div>
      {journal.visits.length ? (
        <>
          <h2 className="section-title">Visitas recientes</h2>
          <VisitCards visits={journal.visits} places={journal.places} />
        </>
      ) : (
        <section className="intro" aria-labelledby="first-visit">
          <div className="intro-content">
            <span className="intro-mark"><Utensils size={19} aria-hidden="true" /></span>
            <h2 id="first-visit">Tu primera visita</h2>
            <p>Anota qué comiste, guarda una foto y ponle estrellas a la experiencia.</p>
            <Link className="button primary" to="/visitas/nueva">
              Registrar visita <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
          <img className="intro-photo" src={import.meta.env.BASE_URL + 'diario.jpg'} alt="" />
        </section>
      )}
    </>
  )
}

export function Places({ journal }: { journal: Journal }) {
  const [query, setQuery] = useState('')
  const words = searchable(query).split(' ').filter(Boolean)
  const places = journal.places.filter((place) => {
    const text = searchable(place.name + ' ' + place.area)
    return words.every((word) => text.includes(word))
  }).sort((a, b) => a.name.localeCompare(b.name, 'es') || a.area.localeCompare(b.area, 'es'))
  const counts = new Map<string, number>()
  journal.visits.forEach(({ placeId }) => counts.set(placeId, (counts.get(placeId) ?? 0) + 1))

  return (
    <div className="narrow">
      <div className="page-heading">
        <div><h1>Lugares</h1><p>Encuentra los restaurantes que has guardado.</p></div>
      </div>
      <SearchBox label="Buscar por nombre o zona" value={query} onChange={setQuery} />
      {places.length ? (
        <ul className="place-list">
          {places.map((place) => {
            const count = counts.get(place.id) ?? 0
            return (
              <li key={place.id}>
                <Link to={'/lugares/' + place.id}>
                  <span className="place-icon"><MapPin size={22} aria-hidden="true" /></span>
                  <span className="place-label">
                    <strong>{place.name}</strong>
                    {place.area && <span>{place.area}</span>}
                  </span>
                  <span className="place-count">{count} {count === 1 ? 'visita' : 'visitas'}</span>
                  <ChevronRight size={19} aria-hidden="true" />
                </Link>
              </li>
            )
          })}
        </ul>
      ) : journal.places.length ? (
        <EmptyState title="Sin coincidencias">Prueba con otro nombre o zona.</EmptyState>
      ) : (
        <EmptyState title="Todavía no hay lugares" action={<Link className="button primary" to="/visitas/nueva">Registrar visita</Link>}>
          Tu primer lugar aparecerá al guardar una visita.
        </EmptyState>
      )}
    </div>
  )
}

export function PlaceDetail({ place, journal }: { place: Place; journal: Journal }) {
  const visits = journal.visits.filter((visit) => visit.placeId === place.id)
  const newVisitUrl = '/visitas/nueva?lugar=' + encodeURIComponent(place.id)
  return (
    <>
      <BackLink to="/lugares">Lugares</BackLink>
      <div className="page-heading">
        <div><h1>{place.name}</h1>{place.area && <p>{place.area}</p>}</div>
        <Link className="button primary" to={newVisitUrl}><Plus size={19} aria-hidden="true" /> Nueva visita</Link>
      </div>
      {visits.length ? (
        <><h2 className="section-title">Historial de visitas</h2><VisitCards visits={visits} places={[place]} /></>
      ) : <EmptyState title="Sin visitas guardadas">Aquí aparecerán tus visitas a este lugar.</EmptyState>}
    </>
  )
}

export function VisitDetail({ visit, place, foodBackTo, editTo, onDelete, reloadJournal }: {
  visit: Visit; place: Place; foodBackTo?: string; editTo: string
  onDelete: () => Promise<void>; reloadJournal: () => Promise<void>
}) {
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const placeUrl = '/lugares/' + place.id
  const hasMultipleDishes = visit.dishes.length > 1
  const placeInfo = (
    <>
      <Link className="card-place" to={placeUrl}>
        <MapPin size={19} aria-hidden="true" /> {hasMultipleDishes ? 'Ver lugar' : place.name}
      </Link>
      {place.area && <p className="meta">{place.area}</p>}
    </>
  )

  async function remove() {
    setBusy(true)
    try {
      await onDelete()
    } catch {
      setError('No se pudo eliminar la visita. Puedes volver a intentarlo.')
      setBusy(false)
      setConfirm(false)
    }
  }

  return (
    <div className="narrow">
      <BackLink to={foodBackTo ?? '/'}>{foodBackTo ? 'Comida' : 'Mi diario'}</BackLink>
      <div className="page-heading">
        <div><h1>{hasMultipleDishes ? place.name : visit.dishes[0].name}</h1><p>{formatDate(visit.date)}</p></div>
      </div>
      {hasMultipleDishes && <div className="detail-location">{placeInfo}</div>}
      <div className="detail-dishes">
        {visit.dishes.map((dish) => (
          <article className="detail" key={dish.id}>
            {dish.photo && <Photo photo={dish.photo} alt={'Foto de ' + dish.name} className="detail-photo" eager />}
            <div className="detail-content">
              {hasMultipleDishes ? <h2>{dish.name}</h2> : placeInfo}
              <Stars rating={dish.rating} />
              {dish.note && (
                <div className="detail-note">
                  <p className="detail-note-label">Comentario</p>
                  <p>{dish.note}</p>
                </div>
              )}
            </div>
          </article>
        ))}
      </div>
      {visit.location && (
        <VisitMap visitId={visit.id} location={visit.location} preview={visit.mapPreview}
          placeName={place.name} reloadJournal={reloadJournal} />
      )}
      <div className="actions action-pair detail-actions">
        <Link className="button secondary" to={editTo}><Pencil size={17} aria-hidden="true" /> Editar</Link>
        <button className="button text-danger" type="button" onClick={() => setConfirm(true)}>
          <Trash2 size={17} aria-hidden="true" /> Eliminar
        </button>
      </div>
      <ErrorMessage message={error} />
      {confirm && (
        <ConfirmDialog title="¿Eliminar esta visita?" action="Eliminar visita" danger busy={busy}
          onCancel={() => setConfirm(false)} onConfirm={() => void remove()}>
          Se eliminarán los platillos y las fotos de esta visita.
        </ConfirmDialog>
      )}
    </div>
  )
}
