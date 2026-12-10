import { useState } from 'react'
import { ArrowRight, ChevronRight, MapPin, Pencil, Plus, Search, Trash2, Utensils } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatDate, searchable, type Journal, type Place, type Visit } from './journal'
import { BackLink, ConfirmDialog, EmptyState, ErrorMessage, Photo, Stars } from './ui'

function VisitCards({ visits, places }: { visits: Visit[]; places: Place[] }) {
  const names = new Map(places.map((place) => [place.id, place.name]))

  return (
    <ul className="visit-grid">
      {visits.map((visit) => (
        <li key={visit.id}>
          <Link className="visit-card" to={'/visitas/' + visit.id}>
            {visit.photo && <Photo photo={visit.photo} alt="" className="card-photo" />}
            <div className="visit-card-content">
              <span className="meta">{formatDate(visit.date)}</span>
              <h2>{visit.dish}</h2>
              <span className="card-place"><MapPin size={15} aria-hidden="true" />{names.get(visit.placeId)}</span>
              <Stars rating={visit.rating} />
              {visit.note && <p className="card-note">{visit.note}</p>}
            </div>
          </Link>
        </li>
      ))}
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
    <>
      <div className="page-heading">
        <div><h1>Lugares</h1><p>Encuentra los restaurantes que has guardado.</p></div>
      </div>
      <label className="search-box">
        <Search size={20} aria-hidden="true" />
        <span className="sr-only">Buscar por nombre o zona</span>
        <input type="search" placeholder="Buscar por nombre o zona" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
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
    </>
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

export function VisitDetail({ visit, place, onDelete }: { visit: Visit; place: Place; onDelete: () => Promise<void> }) {
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const placeUrl = '/lugares/' + place.id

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
      <BackLink to="/">Mi diario</BackLink>
      <div className="page-heading">
        <div><h1>{visit.dish}</h1><p>{formatDate(visit.date)}</p></div>
      </div>
      <article className="detail">
        {visit.photo && <Photo photo={visit.photo} alt={'Foto de ' + visit.dish} className="detail-photo" eager />}
        <div className="detail-content">
          <Link className="card-place" to={placeUrl}><MapPin size={19} aria-hidden="true" /> {place.name}</Link>
          {place.area && <p className="meta">{place.area}</p>}
          <Stars rating={visit.rating} />
          {visit.note && <div className="detail-note"><h2>Comentario</h2><p>{visit.note}</p></div>}
        </div>
      </article>
      <div className="actions detail-actions">
        <Link className="button secondary" to={'/visitas/' + visit.id + '/editar'}><Pencil size={17} aria-hidden="true" /> Editar</Link>
        <button className="button text-danger" type="button" onClick={() => setConfirm(true)}>
          <Trash2 size={17} aria-hidden="true" /> Eliminar
        </button>
      </div>
      <ErrorMessage message={error} />
      {confirm && (
        <ConfirmDialog title="¿Eliminar esta visita?" action="Eliminar visita" danger busy={busy}
          onCancel={() => setConfirm(false)} onConfirm={() => void remove()}>
          Se eliminarán la reseña y la foto de esta visita.
        </ConfirmDialog>
      )}
    </div>
  )
}
