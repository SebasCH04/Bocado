import { useEffect, useRef, useState } from 'react'
import { control, divIcon, map, marker, tileLayer, type LatLng, type Map, type Marker } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { VisitLocation } from './journal'
import { mapTiles } from './maps'

const attribution = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · '
  + '© <a href="https://openmaptiles.org/">OpenMapTiles</a> · '
  + 'Powered by <a href="https://www.geoapify.com/">Geoapify</a>'

const pin = divIcon({ className: 'location-pin', iconSize: [30, 38], iconAnchor: [15, 36] })

function asPoint(latLng: LatLng): VisitLocation {
  const { lat, lng } = latLng.wrap()
  return { latitude: Number(lat.toFixed(6)), longitude: Number(lng.toFixed(6)) }
}

export default function LocationMap({ point, focus, onPick }: {
  point?: VisitLocation
  focus?: VisitLocation
  onPick: (point: VisitLocation) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const activeMap = useRef<Map | null>(null)
  const activePin = useRef<Marker | null>(null)
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    const element = container.current
    if (!element) return
    const animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const selector = map(element, {
      worldCopyJump: true, scrollWheelZoom: false, maxZoom: 19, zoomControl: false,
      zoomAnimation: animate, fadeAnimation: animate,
    }).setView([9.94, -84.09], 8)
    control.zoom({ zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(selector)
    activeMap.current = selector
    selector.attributionControl.setPrefix(false)
    tileLayer(mapTiles, {
      attribution, maxNativeZoom: 18, maxZoom: 19, crossOrigin: 'anonymous',
    }).on('tileerror', () => setUnavailable(true))
      .on('tileload', () => setUnavailable(false))
      .addTo(selector)
    selector.on('click', (event) => onPick(asPoint(event.latlng)))
    selector.on('keypress', (event) => {
      if (event.originalEvent.key === 'Enter' && event.originalEvent.target === element) {
        onPick(asPoint(selector.getCenter()))
      }
    })

    const resize = new ResizeObserver(() => selector.invalidateSize({ pan: false }))
    resize.observe(element)
    return () => {
      resize.disconnect()
      selector.remove()
      activePin.current = null
      activeMap.current = null
    }
  }, [onPick])

  useEffect(() => {
    if (focus) activeMap.current?.setView([focus.latitude, focus.longitude], 17, { animate: false })
  }, [focus])

  useEffect(() => {
    const selector = activeMap.current
    if (!selector || !point) return
    const position: [number, number] = [point.latitude, point.longitude]
    if (activePin.current) {
      activePin.current.setLatLng(position)
      return
    }
    const selected = marker(position, { icon: pin, draggable: true, keyboard: false }).addTo(selector)
    selected.on('dragend', () => onPick(asPoint(selected.getLatLng())))
    activePin.current = selected
  }, [point, onPick])

  return (
    <div className="location-map-frame">
      <div ref={container} className="location-map" role="region" aria-label="Mapa para elegir el punto"
        aria-describedby="location-map-hint" />
      {unavailable && <p className="meta" role="status">No se pudo cargar el mapa. Puedes usar el GPS o ingresar coordenadas.</p>}
    </div>
  )
}
