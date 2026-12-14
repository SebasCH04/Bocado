import { useEffect, useState } from 'react'
import { ChevronDown, ExternalLink, MapPin, Navigation } from 'lucide-react'
import type { VisitLocation } from './journal'
import { fetchMapPreview, hasMapService, navigationPreference, navigationUrl } from './maps'
import { saveMapPreview } from './storage'
import { Photo } from './ui'

function Directions({ location }: { location: VisitLocation }) {
  const preference = navigationPreference()
  if (preference !== 'ask') {
    return (
      <a className="button secondary" href={navigationUrl(preference, location)} target="_blank" rel="noopener noreferrer">
        <Navigation size={18} aria-hidden="true" /> Cómo llegar
        <span className="sr-only"> con {preference === 'waze' ? 'Waze' : 'Google Maps'}</span>
      </a>
    )
  }

  return (
    <details className="directions">
      <summary className="button secondary">
        <Navigation size={18} aria-hidden="true" /> Cómo llegar <ChevronDown size={18} aria-hidden="true" />
      </summary>
      <div className="actions action-pair">
        <a className="button secondary" href={navigationUrl('waze', location)} target="_blank" rel="noopener noreferrer">
          Waze <ExternalLink size={16} aria-hidden="true" />
        </a>
        <a className="button secondary" href={navigationUrl('google', location)} target="_blank" rel="noopener noreferrer">
          Google Maps <ExternalLink size={16} aria-hidden="true" />
        </a>
      </div>
    </details>
  )
}

export function VisitMap({ visitId, location, preview, placeName, reloadJournal }: {
  visitId: string
  location: VisitLocation
  preview?: Blob
  placeName: string
  reloadJournal: () => Promise<void>
}) {
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const { latitude, longitude } = location

  useEffect(() => {
    if (preview || !hasMapService) return
    let active = true
    const request = new AbortController()
    const timeout = window.setTimeout(() => request.abort(), 8000)

    async function load() {
      const point = { latitude, longitude }
      try {
        const image = await fetchMapPreview(point, request.signal)
        if (!active) return
        if (request.signal.aborted) throw new Error('Map preview timed out')
        await saveMapPreview(visitId, point, image)
        if (active) await reloadJournal()
      } catch {
        if (active) setFailed(true)
      } finally {
        window.clearTimeout(timeout)
      }
    }
    void load()
    return () => {
      active = false
      request.abort()
      window.clearTimeout(timeout)
    }
  }, [visitId, latitude, longitude, preview, attempt, reloadJournal])

  return (
    <section className="detail visit-map" aria-labelledby="visit-map-title">
      {preview && <Photo photo={preview} alt={'Mapa con la ubicación de ' + placeName} className="visit-map-image" eager />}
      <div className="detail-content">
        <h2 id="visit-map-title"><MapPin size={20} aria-hidden="true" /> Ubicación</h2>
        {!preview && (
          <div className="visit-map-status">
            <p className="meta" role="status">
              {!hasMapService ? 'Punto guardado. La imagen requiere configurar Geoapify.'
                : failed ? 'No se pudo descargar la imagen del mapa.' : 'Descargando la imagen del mapa…'}
            </p>
            {hasMapService && failed && (
              <button type="button" className="inline-button" onClick={() => {
                setFailed(false)
                setAttempt((count) => count + 1)
              }}>Reintentar descarga</button>
            )}
          </div>
        )}
        <Directions location={location} />
      </div>
    </section>
  )
}
