import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, RefreshCw, X } from 'lucide-react'
import { Link, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { VisitForm } from './VisitForm'
import { Settings } from './Settings'
import { FoodHistory, FoodList, foodQueryString } from './Food'
import { Diary, PlaceDetail, Places, VisitDetail } from './views'
import { EmptyState, Shell } from './ui'
import { deleteVisit, readJournal, replaceJournal, saveVisit } from './storage'
import type { Journal, VisitInput } from './journal'

function Missing() {
  return <EmptyState title="Aquí no hay nada guardado" action={<Link className="button primary" to="/">Volver al diario</Link>}>
    Es posible que hayas eliminado la visita o que se haya guardado en otro dispositivo.
  </EmptyState>
}

function VisitRoute({ journal, onChange, mode }: {
  journal: Journal; onChange: () => Promise<void>; mode: 'new' | 'edit' | 'detail'
}) {
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const visit = journal.visits.find((item) => item.id === id)
  const place = journal.places.find((item) => item.id === (visit?.placeId ?? params.get('lugar')))
  const dishKey = visit ? params.get('platillo') : null
  const query = params.get('q') ?? ''
  const visitSearch = dishKey ? foodQueryString(query, dishKey) : ''
  const foodBackTo = dishKey ? '/comida/platillo' + visitSearch : undefined

  async function save(input: VisitInput) {
    const savedId = await saveVisit(input)
    await onChange()
    if (navigator.storage?.persist) void navigator.storage.persist().catch(() => false)
    void navigate('/visitas/' + savedId + visitSearch, { replace: true })
  }

  if (mode === 'detail') {
    if (!visit || !place) return <Missing />
    return (
      <VisitDetail visit={visit} place={place} foodBackTo={foodBackTo} reloadJournal={onChange}
        editTo={'/visitas/' + visit.id + '/editar' + visitSearch}
        onDelete={async () => {
          await deleteVisit(visit.id)
          await onChange()
          void navigate(foodBackTo ? '/comida' + foodQueryString(query) : '/', { replace: true })
        }} />
    )
  }

  if (mode === 'edit' && !visit) return <Missing />
  const cancelTo = visit ? '/visitas/' + visit.id + visitSearch : place ? '/lugares/' + place.id : '/'
  return <VisitForm key={visit?.id ?? ('new:' + (place?.id ?? ''))}
    places={journal.places} initialVisit={visit} initialPlace={place} cancelTo={cancelTo} onSave={save} />
}

function PlaceRoute({ journal }: { journal: Journal }) {
  const { id } = useParams()
  const place = journal.places.find((item) => item.id === id)
  return place ? <PlaceDetail place={place} journal={journal} /> : <Missing />
}

export function App() {
  const [journal, setJournal] = useState<Journal>()
  const [loadError, setLoadError] = useState(false)
  const { pathname } = useLocation()
  const [registered, setRegistered] = useState(() => Boolean(navigator.serviceWorker?.controller))
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh],
  } = useRegisterSW({
    onNeedReload() {},
    onRegisteredSW(_url, registration) {
      if (registration?.active) setRegistered(true)
    },
    onOfflineReady() {
      setRegistered(true)
    },
  })

  const load = useCallback(async () => {
    try {
      setJournal(await readJournal())
      setLoadError(false)
    } catch {
      setLoadError(true)
    }
  }, [])

  useEffect(() => { void load() }, [load])
  useEffect(() => {
    window.scrollTo({ top: 0 })
    document.getElementById('contenido')?.focus({ preventScroll: true })
  }, [pathname])

  useEffect(() => {
    const root = document.documentElement
    let scrollEnd = 0

    const updateBackground = () => {
      const offset = window.scrollY
      // Set the backdrop before iOS starts stretching the bottom edge.
      root.classList.toggle('near-scroll-end', offset > 0 && offset >= scrollEnd - 48)
    }
    const updateScrollEnd = () => {
      scrollEnd = root.scrollHeight - root.clientHeight
      updateBackground()
    }

    updateScrollEnd()
    const observer = new ResizeObserver(updateScrollEnd)
    observer.observe(document.body)
    window.addEventListener('resize', updateScrollEnd)
    window.addEventListener('scroll', updateBackground, { passive: true })

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', updateScrollEnd)
      window.removeEventListener('scroll', updateBackground)
      root.classList.remove('near-scroll-end')
    }
  }, [])

  async function applyUpdate() {
    const registration = await navigator.serviceWorker.getRegistration()
    const waiting = registration?.waiting
    if (!waiting) {
      window.location.reload()
      return
    }
    navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true })
    waiting.postMessage({ type: 'SKIP_WAITING' })
  }

  return (
    <Shell>
      {needRefresh && (
        <div className="update-notice">
          <span>Hay una nueva versión de Bocado.</span>
          <button type="button" className="button secondary" onClick={() => void applyUpdate().catch(() => window.location.reload())}>
            <RefreshCw size={16} aria-hidden="true" /> Actualizar
          </button>
        </div>
      )}
      {loadError ? (
        <EmptyState title="No pudimos abrir el diario"
          action={<button className="button secondary" type="button" onClick={() => void load()}>Volver a intentar</button>}>
          Revisa si el navegador permite usar el almacenamiento de este sitio.
        </EmptyState>
      ) : !journal ? <p className="loading" role="status">Abriendo tu diario…</p> : (
        <div key={pathname} className="route-content">
          <Routes>
            <Route path="/" element={<Diary journal={journal} />} />
            <Route path="/lugares" element={<Places journal={journal} />} />
            <Route path="/lugares/:id" element={<PlaceRoute journal={journal} />} />
            <Route path="/comida" element={<FoodList journal={journal} />} />
            <Route path="/comida/platillo" element={<FoodHistory journal={journal} />} />
            <Route path="/visitas/nueva" element={<VisitRoute journal={journal} onChange={load} mode="new" />} />
            <Route path="/visitas/:id" element={<VisitRoute journal={journal} onChange={load} mode="detail" />} />
            <Route path="/visitas/:id/editar" element={<VisitRoute journal={journal} onChange={load} mode="edit" />} />
            <Route path="/ajustes" element={<Settings journal={journal} offlineReady={registered || offlineReady}
              onRestore={async (data) => { await replaceJournal(data); await load() }} />} />
            <Route path="*" element={<Missing />} />
          </Routes>
        </div>
      )}
      {offlineReady && (
        <div className="toast" role="status">
          <CheckCircle2 size={20} aria-hidden="true" />
          <span>Listo para usar sin conexión</span>
          <button type="button" className="icon-button" aria-label="Cerrar aviso" onClick={() => setOfflineReady(false)}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      )}

    </Shell>
  )
}
