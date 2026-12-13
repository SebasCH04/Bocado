import { useMemo } from 'react'
import { ChevronRight, Utensils } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { formatDate, searchable, type Dish, type Journal, type Visit } from './journal'
import { BackLink, EmptyState, Photo, SearchBox, Stars } from './ui'

interface DishEntry {
  dish: Dish
  visit: Visit
}

function groupDishes(visits: Visit[]) {
  const groups = new Map<string, DishEntry[]>()

  for (const visit of visits) {
    for (const dish of visit.dishes) {
      const key = searchable(dish.name)
      const entry = { dish, visit }
      const group = groups.get(key)
      if (group) group.push(entry)
      else groups.set(key, [entry])
    }
  }

  return groups
}

export function foodQueryString(query: string, dishKey?: string) {
  const params = new URLSearchParams()
  if (dishKey) params.set('platillo', dishKey)
  if (query) params.set('q', query)
  const encoded = params.toString()
  return encoded ? '?' + encoded : ''
}

export function FoodList({ journal }: { journal: Journal }) {
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const words = searchable(query).split(' ').filter(Boolean)
  const groups = useMemo(() => groupDishes(journal.visits), [journal.visits])
  const results = [...groups].filter(([key]) => words.every((word) => key.includes(word)))
    .sort(([, a], [, b]) => a[0].dish.name.localeCompare(b[0].dish.name, 'es'))

  return (
    <div className="narrow">
      <div className="page-heading">
        <div><h1>Comida</h1><p>Encuentra tus platillos y compara dónde los probaste.</p></div>
      </div>
      <SearchBox label="Buscar por nombre de platillo" value={query}
        onChange={(value) => setParams(value ? { q: value } : {}, { replace: true })} />
      {results.length ? (
        <ul className="place-list">
          {results.map(([key, entries]) => {
            const visitCount = new Set(entries.map(({ visit }) => visit.id)).size
            const placeCount = new Set(entries.map(({ visit }) => visit.placeId)).size
            return (
              <li key={key}>
                <Link to={'/comida/platillo' + foodQueryString(query, key)}>
                  <span className="place-icon"><Utensils size={20} aria-hidden="true" /></span>
                  <span className="place-label">
                    <strong>{entries[0].dish.name}</strong>
                    <span>{placeCount} {placeCount === 1 ? 'lugar' : 'lugares'}</span>
                  </span>
                  <span className="place-count">{visitCount} {visitCount === 1 ? 'visita' : 'visitas'}</span>
                  <ChevronRight size={19} aria-hidden="true" />
                </Link>
              </li>
            )
          })}
        </ul>
      ) : groups.size ? (
        <EmptyState title="Sin coincidencias">Prueba con otro nombre de platillo.</EmptyState>
      ) : (
        <EmptyState title="Todavía no hay platillos" action={<Link className="button primary" to="/visitas/nueva">Registrar visita</Link>}>
          Los platillos de tus visitas aparecerán aquí.
        </EmptyState>
      )}
    </div>
  )
}

export function FoodHistory({ journal }: { journal: Journal }) {
  const [params] = useSearchParams()
  const query = params.get('q') ?? ''
  const dishKey = params.get('platillo') ?? ''
  const groups = useMemo(() => groupDishes(journal.visits), [journal.visits])
  const places = new Map(journal.places.map((place) => [place.id, place.name]))
  const entries = groups.get(dishKey)
  const listUrl = '/comida' + foodQueryString(query)
  const visitQuery = foodQueryString(query, dishKey)

  return (
    <div className="narrow">
      <BackLink to={listUrl}>Comida</BackLink>
      {entries ? (
        <>
          <div className="page-heading"><div><h1>{entries[0].dish.name}</h1></div></div>
          <h2 className="section-title">Dónde lo probaste</h2>
          <ul className="visit-grid">
            {entries.map(({ dish, visit }) => (
              <li key={visit.id + '/' + dish.id}>
                <Link className="visit-card" to={'/visitas/' + visit.id + visitQuery}>
                  {dish.photo && <Photo photo={dish.photo} alt="" className="card-photo" />}
                  <div className="visit-card-content">
                    <span className="meta">{formatDate(visit.date)}</span>
                    <h2>{places.get(visit.placeId) ?? 'Lugar sin nombre'}</h2>
                    <Stars rating={dish.rating} />
                    {dish.note && <p className="card-note">{dish.note}</p>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <EmptyState title="Platillo no disponible">Busca otro platillo en tu diario.</EmptyState>
      )}
    </div>
  )
}
