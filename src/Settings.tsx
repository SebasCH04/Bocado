import { useRef, useState, type ChangeEvent } from 'react'
import { Archive, CloudCheck, Download, Navigation, Smartphone, Upload, WifiOff } from 'lucide-react'
import type { Journal } from './journal'
import { makeBackup, parseBackup, saveBackupFile } from './backup'
import { ConfirmDialog, ErrorMessage } from './ui'
import { navigationPreference, saveNavigationPreference, type NavigationPreference } from './maps'

export function Settings({ journal, offlineReady, onRestore }: {
  journal: Journal
  offlineReady: boolean
  onRestore: (journal: Journal) => Promise<void>
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File>()
  const [pending, setPending] = useState<Journal>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [navigation, setNavigation] = useState(navigationPreference)
  const [navigationError, setNavigationError] = useState('')

  function changeNavigation(value: NavigationPreference) {
    try {
      saveNavigationPreference(value)
      setNavigation(value)
      setNavigationError('')
    } catch {
      setNavigationError('No se pudo guardar tu preferencia en este dispositivo.')
    }
  }

  async function prepare() {
    setBusy(true)
    setError('')
    setStatus('')
    setFile(undefined)
    try {
      setFile(await makeBackup(journal))
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo preparar la copia.')
    } finally {
      setBusy(false)
    }
  }

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!selected) return
    setBusy(true)
    setError('')
    setStatus('')
    try {
      setPending(await parseBackup(selected))
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo abrir la copia.')
    } finally {
      setBusy(false)
    }
  }

  async function restore() {
    if (!pending) return
    setBusy(true)
    try {
      await onRestore(pending)
      setFile(undefined)
      setStatus('Copia restaurada.')
    } catch {
      setError('No se pudo restaurar la copia. Tu diario anterior se conserva.')
    } finally {
      setBusy(false)
      setPending(undefined)
    }
  }

  return (
    <div className="narrow">
      <div className="page-heading"><div><h1>Ajustes</h1><p>Cuida tu diario y llévalo contigo.</p></div></div>
      <section className="settings-card" aria-labelledby="backup-title">
        <h2 id="backup-title"><Archive size={21} aria-hidden="true" /> Copia de seguridad</h2>
        <p>Guarda tus visitas, fotos y ubicaciones en un archivo ZIP para recuperarlas si cambias de teléfono.</p>
        <div className="actions action-pair">
          <button type="button" className="button primary" disabled={busy} onClick={() => void prepare()}>
            <Download size={18} aria-hidden="true" /> {busy ? 'Un momento…' : 'Preparar copia'}
          </button>
          <button type="button" className="button secondary" disabled={busy} onClick={() => fileInput.current?.click()}>
            <Upload size={18} aria-hidden="true" /> Restaurar copia
          </button>
          <input ref={fileInput} type="file" accept=".zip,application/zip" hidden onChange={(e) => void pick(e)} />
        </div>
        {file && (
          <div className="backup-ready">
            <span className="meta">{file.name}</span>
            <button type="button" className="button secondary" onClick={() => {
              void saveBackupFile(file).catch(() => setError('No se pudo descargar la copia. Vuelve a intentarlo.'))
            }}>Guardar en Archivos</button>
          </div>
        )}
        {status && <p className="feedback success" role="status">{status}</p>}
        <ErrorMessage message={error} />
      </section>
      <section className="settings-card navigation-settings" aria-labelledby="navigation-title">
        <h2 id="navigation-title"><Navigation size={21} aria-hidden="true" /> Navegación</h2>
        <label className="field">
          Aplicación para llegar
          <select value={navigation} onChange={(event) => changeNavigation(event.currentTarget.value as NavigationPreference)}>
            <option value="ask">Preguntar siempre</option>
            <option value="waze">Waze</option>
            <option value="google">Google Maps</option>
          </select>
        </label>
        <ErrorMessage message={navigationError} />
      </section>
      <section className="settings-card" aria-labelledby="installation-title">
        <h2 id="installation-title"><Smartphone size={21} aria-hidden="true" /> En tu iPhone</h2>
        <p>Desde Safari, toca <strong>Compartir</strong>, selecciona <strong>Agregar a inicio</strong> y activa
          <strong> Abrir como app web</strong>.</p>
        <p className="offline-status" role="status">
          {offlineReady ? <CloudCheck size={20} aria-hidden="true" /> : <WifiOff size={20} aria-hidden="true" />}
          {offlineReady ? 'Listo para usar sin conexión' : 'Abre la versión publicada con internet para preparar el uso sin conexión.'}
        </p>
      </section>
      {pending && (
        <ConfirmDialog title="¿Restaurar esta copia?" action="Reemplazar diario" danger busy={busy}
          onCancel={() => setPending(undefined)} onConfirm={() => void restore()}>
          La copia contiene {pending.visits.length} {pending.visits.length === 1 ? 'visita' : 'visitas'}.
          Al confirmar, reemplazará el diario actual de este dispositivo.
        </ConfirmDialog>
      )}
    </div>
  )
}
