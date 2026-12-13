import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowLeft, BookOpen, MapPin, Plus, Search, Settings, Star, Utensils } from 'lucide-react'
import { Link, matchPath, useLocation } from 'react-router-dom'

const tabs = [
  { to: '/', label: 'Diario', Icon: BookOpen },
  { to: '/lugares', label: 'Lugares', Icon: MapPin },
  { to: '/comida', label: 'Comida', Icon: Utensils },
  { to: '/ajustes', label: 'Ajustes', Icon: Settings },
]

export function Shell({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation()
  const isVisit = matchPath('/visitas/*', pathname)
  const visitTab = new URLSearchParams(search).has('platillo') ? '/comida' : '/'
  const tabPath = isVisit ? visitTab : pathname
  const activeTab = tabs.findIndex(({ to }) => matchPath({ path: to, end: to === '/' }, tabPath))
  const tabStyle = { '--tab-count': tabs.length, '--tab-index': Math.max(0, activeTab) } as CSSProperties

  return (
    <div className="shell">
      <header className="sidebar">
        <Link className="brand" to="/" aria-label="Bocado, ir al diario">
          <span className="brand-mark"><Utensils size={22} aria-hidden="true" /></span>
          <span className="brand-name">Bocado<span>.</span></span>
        </Link>
        <nav className="tabs" aria-label="Navegación principal">
          <div className="tab-track" style={tabStyle} data-active={activeTab >= 0}>
            <span className="tab-indicator" aria-hidden="true" />
            {tabs.map(({ to, label, Icon }, index) => (
              <Link key={to} to={to} className={index === activeTab ? 'active' : undefined}
                aria-current={index === activeTab ? (pathname === to ? 'page' : 'location') : undefined}>
                <Icon size={21} aria-hidden="true" />
                {label}
              </Link>
            ))}
          </div>
        </nav>
        <Link className="button primary sidebar-new" to="/visitas/nueva">
          <Plus size={20} aria-hidden="true" /> Nueva visita
        </Link>
      </header>
      <main className="workspace" id="contenido" tabIndex={-1}>{children}</main>
    </div>
  )
}

export function BackLink({ to, children = 'Volver' }: { to: string; children?: ReactNode }) {
  return <Link className="back-link" to={to}><ArrowLeft size={18} aria-hidden="true" />{children}</Link>
}

export function SearchBox({ label, value, onChange }: {
  label: string; value: string; onChange: (value: string) => void
}) {
  return (
    <label className="search-box">
      <Search size={20} aria-hidden="true" />
      <span className="sr-only">{label}</span>
      <input type="search" placeholder={label} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}

export function Stars({ rating }: { rating: number }) {
  return (
    <span className="stars" role="img" aria-label={rating + ' de 5 estrellas'}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star size={17} key={star} className={star <= rating ? 'filled' : ''} aria-hidden="true" />
      ))}
    </span>
  )
}

export function Photo({ photo, alt, className, eager = false }: {
  photo: Blob; alt: string; className?: string; eager?: boolean
}) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const next = URL.createObjectURL(photo)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [photo])

  return url ? (
    <img src={url} alt={alt} className={className} loading={eager ? 'eager' : 'lazy'} />
  ) : <span className={className} aria-hidden="true" />
}

export function ConfirmDialog({ title, children, action, danger, busy, onCancel, onConfirm }: {
  title: string
  children: ReactNode
  action: string
  danger?: boolean
  busy?: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  return (
    <dialog
      ref={dialog}
      className="dialog"
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onCancel()
      }}
    >
      <h2 id="dialog-title">{title}</h2>
      <p>{children}</p>
      <div className="actions action-pair">
        <button type="button" className="button secondary" autoFocus disabled={busy} onClick={onCancel}>Cancelar</button>
        <button
          type="button" className={danger ? 'button danger' : 'button primary'} disabled={busy} onClick={onConfirm}
        >{busy ? 'Un momento…' : action}</button>
      </div>
    </dialog>
  )
}

export function EmptyState({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return <div className="empty-state"><h2>{title}</h2><p>{children}</p>{action}</div>
}

export function ErrorMessage({ message }: { message?: string }) {
  return message ? <p className="feedback error" role="alert">{message}</p> : null
}
