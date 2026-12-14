import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { LocateFixed, MapPin, Search } from 'lucide-react'
import { validVisitLocation, type VisitLocation } from './journal'
import { hasMapService, searchLocations } from './maps'

const LocationMap = lazy(() => import('./LocationMap'))

export function LocationPicker({ initial, placeQuery, onCancel, onConfirm }: {
  initial?: VisitLocation
  placeQuery: string
  onCancel: () => void
  onConfirm: (point: VisitLocation) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const searchRequest = useRef<AbortController | undefined>(undefined)
  const gpsRequest = useRef(0)
  const [point, setPoint] = useState(initial)
  const [focus, setFocus] = useState(initial)
  const [query, setQuery] = useState(placeQuery)
  const [coordinates, setCoordinates] = useState('')
  const [results, setResults] = useState<Awaited<ReturnType<typeof searchLocations>>>([])
  const [searching, setSearching] = useState(false)
  const [locating, setLocating] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    heading.current?.focus({ preventScroll: true })
    return () => {
      gpsRequest.current++
      searchRequest.current?.abort()
      searchRequest.current = undefined
      element?.close()
    }
  }, [])

  const pick = useCallback((selected: VisitLocation) => {
    gpsRequest.current++
    setLocating(false)
    setPoint(selected)
    setNotice('')
  }, [])

  function centerOn(selected: VisitLocation) {
    pick(selected)
    setFocus(selected)
  }

  function locate() {
    if (!navigator.geolocation) {
      setNotice('Este dispositivo no puede obtener tu ubicación. Puedes elegir el punto a mano.')
      return
    }
    const request = ++gpsRequest.current
    setNotice('')
    setLocating(true)
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (gpsRequest.current !== request) return
      const latitude = Number(coords.latitude.toFixed(6))
      const longitude = Number(coords.longitude.toFixed(6))
      centerOn({ latitude, longitude })
      if (coords.accuracy > 100) {
        setNotice('La ubicación es aproximada. Revisa el pin antes de confirmarlo.')
      }
    }, (error) => {
      if (gpsRequest.current !== request) return
      setLocating(false)
      setNotice(error.code === 1
        ? 'El permiso de ubicación está desactivado. Puedes elegir el punto a mano.'
        : 'No se pudo obtener tu ubicación. Intenta de nuevo o elige el punto a mano.')
    }, { enableHighAccuracy: true, timeout: 9000, maximumAge: 0 })
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = query.trim()
    if (!text || searching) return
    const request = new AbortController()
    searchRequest.current = request
    const timeout = window.setTimeout(() => request.abort(), 8000)
    setSearching(true)
    setResults([])
    setNotice('')
    try {
      const matches = await searchLocations(text, request.signal)
      if (searchRequest.current !== request) return
      setResults(matches)
      if (!matches.length) setNotice('No encontramos ese lugar. Prueba con la zona o márcalo en el mapa.')
    } catch {
      if (searchRequest.current === request) {
        setNotice('No pudimos buscar el lugar. Revisa tu conexión o elige el punto en el mapa.')
      }
    } finally {
      window.clearTimeout(timeout)
      if (searchRequest.current === request) {
        searchRequest.current = undefined
        setSearching(false)
      }
    }
  }

  function changeQuery(text: string) {
    searchRequest.current?.abort()
    searchRequest.current = undefined
    setSearching(false)
    setResults([])
    setNotice('')
    setQuery(text)
  }

  function useCoordinates(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parts = coordinates.split(',').map((part) => part.trim())
    const point = { latitude: Number(parts[0]), longitude: Number(parts[1]) }
    if (parts.length !== 2 || parts.some((part) => !/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(part))
      || !validVisitLocation(point)) {
      setNotice('Escribe la latitud y la longitud separadas por una coma, como en el ejemplo.')
      return
    }
    centerOn(point)
  }

  return (
    <dialog ref={dialog} className="dialog location-dialog" aria-labelledby="location-picker-title"
      onCancel={(event) => { event.preventDefault(); onCancel() }}>
      <div className="location-picker">
        <h2 id="location-picker-title" tabIndex={-1} ref={heading}>Elegir ubicación</h2>
        <button type="button" className="button secondary location-gps" onClick={locate} disabled={locating}>
          <LocateFixed size={19} aria-hidden="true" />
          {locating ? 'Buscando tu ubicación…' : 'Usar mi ubicación'}
        </button>
        {hasMapService ? (
          <>
            <form className="location-search" onSubmit={(event) => void search(event)}>
              <label className="field">
                Buscar en el mapa
                <input type="search" value={query} onChange={(event) => changeQuery(event.target.value)}
                  placeholder="Restaurante o dirección" maxLength={240} autoComplete="off" />
              </label>
              <button type="submit" className="button secondary" disabled={searching || !query.trim()}>
                <Search size={18} aria-hidden="true" /> {searching ? 'Buscando…' : 'Buscar'}
              </button>
            </form>
            {!!results.length && (
              <ul className="location-results" aria-label="Resultados de búsqueda">
                {results.map(({ label, point }, index) => (
                  <li key={index}>
                    <button type="button" className="suggestion" onClick={() => {
                      centerOn(point)
                      setResults([])
                      setQuery(label)
                      dialog.current?.querySelector<HTMLElement>('.location-map')?.focus({ preventScroll: true })
                    }}>
                      <MapPin size={17} aria-hidden="true" /> {label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <Suspense fallback={<p className="location-map-placeholder" role="status">Abriendo el mapa…</p>}>
              <LocationMap point={point} focus={focus} onPick={pick} />
            </Suspense>
            <p id="location-map-hint" className="meta">
              Toca el mapa o arrastra el pin para ajustarlo. Con el teclado, mueve el mapa y pulsa Intro.
            </p>
          </>
        ) : <p className="meta">El mapa y la búsqueda requieren configurar Geoapify. Puedes usar el GPS o ingresar coordenadas.</p>}
        <details className="location-coordinates">
          <summary>Introducir coordenadas</summary>
          <form className="location-search" onSubmit={useCoordinates}>
            <label className="field">
              Latitud, longitud
              <input type="text" value={coordinates} onChange={(event) => setCoordinates(event.target.value)}
                placeholder="9.935, -84.082" maxLength={80} autoComplete="off" />
            </label>
            <button type="submit" className="button secondary">Usar</button>
          </form>
        </details>
        {point && (
          <p className="location-selection meta" role="status">
            <MapPin size={16} aria-hidden="true" /> Punto elegido. {point.latitude.toFixed(5)}, {point.longitude.toFixed(5)}
          </p>
        )}
        {notice && <p className="feedback" role="status">{notice}</p>}
        <div className="actions action-pair">
          <button type="button" className="button secondary" onClick={onCancel}>Cancelar</button>
          <button type="button" className="button primary" disabled={!point} onClick={() => {
            if (point) onConfirm(point)
          }}>Confirmar punto</button>
        </div>
      </div>
    </dialog>
  )
}
