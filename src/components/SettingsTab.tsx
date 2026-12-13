import { useState } from 'react'
import {
  Database,
  Download,
  Globe,
  Lock,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Upload
} from 'lucide-react'
import { db } from '../db/database'
import {
  clearAllData,
  exportFullBackup,
  loadDemoHouseholdData,
  restoreFullBackup,
  validateBackupPayload
} from '../engine/backup'
import type { FinancialConfig, Language } from '../types/models'
import { FinecoImportSection } from './FinecoImportSection'
import { AiSettingsSection } from './AiSettingsSection'

interface SettingsTabProps {
  config: FinancialConfig
  onToast: (msg: string) => void
}

export function SettingsTab({ config, onToast }: SettingsTabProps) {
  const lang = config.language
  const isIt = lang === 'it'
  const [restoreMode, setRestoreMode] = useState<'replace' | 'merge'>('replace')
  const [payDay, setPayDay] = useState(String(config.nextIncomeDay || 1))

  async function updateLanguage(language: Language) {
    await db.config.put({ ...config, language })
    onToast(language === 'it' ? 'Lingua impostata su Italiano' : 'Idioma cambiado a Español')
  }

  async function toggleTheme() {
    const theme = config.theme === 'dark' ? 'light' : 'dark'
    await db.config.put({ ...config, theme })
  }

  async function savePayDay(e: React.FormEvent) {
    e.preventDefault()
    const day = Math.min(28, Math.max(1, Number(payDay) || 1))
    await db.config.put({ ...config, nextIncomeDay: day })
    onToast(isIt ? 'Giorno di accredito salvato' : 'Día habitual de cobro guardado')
  }

  async function handleExport() {
    const payload = await exportFullBackup(db)
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `CASA-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    onToast(
      isIt
        ? 'Backup JSON esportato (salvalo su iCloud Drive / File)'
        : 'Copia de seguridad exportada (guárdala en iCloud Drive / Archivos)'
    )
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const parsed = JSON.parse(text)
      const check = validateBackupPayload(parsed)
      if (!check.valid || !check.payload) {
        onToast(check.error || 'Archivo inválido')
        return
      }
      const res = await restoreFullBackup(check.payload, restoreMode, db)
      onToast(
        isIt
          ? `Ripristino completato: ${res.restoredRecords} elementi`
          : `Restauración completada: ${res.restoredRecords} registros`
      )
    } catch {
      onToast(isIt ? 'Errore nella lettura del file JSON' : 'Error al leer el archivo de respaldo')
    }
    e.target.value = ''
  }

  async function handleLoadDemo() {
    await loadDemoHouseholdData(db)
    onToast(isIt ? 'Dati dimostrativi caricati' : 'Datos de demostración cargados')
  }

  async function handleClearAll() {
    await clearAllData(db)
    onToast(isIt ? 'Tutti i dati locali eliminati' : 'Todos los datos locales han sido borrados')
  }

  return (
    <div className="stack">
      {/* Language & Appearance */}
      <section className="card">
        <h2>
          <Globe size={17} /> {isIt ? 'Lingua e aspetto' : 'Idioma y apariencia'}
        </h2>
        <div className="two-col" style={{ marginTop: 10 }}>
          <button
            className={lang === 'es' ? 'primary-sm' : 'secondary-sm'}
            onClick={() => void updateLanguage('es')}
          >
            Español
          </button>
          <button
            className={lang === 'it' ? 'primary-sm' : 'secondary-sm'}
            onClick={() => void updateLanguage('it')}
          >
            Italiano
          </button>
        </div>
        <button className="secondary full" style={{ marginTop: 10 }} onClick={() => void toggleTheme()}>
          {config.theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          {config.theme === 'dark'
            ? isIt
              ? 'Passa al tema chiaro'
              : 'Cambiar a tema claro'
            : isIt
              ? 'Passa al tema scuro'
              : 'Cambiar a tema oscuro'}
        </button>

        <form className="sim-form" style={{ marginTop: 12 }} onSubmit={savePayDay}>
          <input
            type="number"
            min={1}
            max={28}
            value={payDay}
            onChange={e => setPayDay(e.target.value)}
            aria-label="Día habitual de nómina"
          />
          <button type="submit" className="secondary-sm">
            {isIt ? 'Giorno stipendio' : 'Guardar día cobro'}
          </button>
        </form>
      </section>

      {/* iCloud Drive / Local Backup & Restore */}
      <section className="card">
        <h2>
          <Database size={17} /> {isIt ? 'Backup e ripristino (iCloud Drive)' : 'Copia de seguridad y restauración (iCloud Drive)'}
        </h2>
        <p className="muted-sm">
          {isIt
            ? 'Esporta un file JSON completo (movimenti, bollette, pellet, inventario, manutenzione e documenti) e salvalo nella tua cartella iCloud Drive tramite l’app File di iPhone.'
            : 'Exporta un archivo JSON completo (movimientos, gastos fijos, suministros, pellets, inventario, mantenimiento y documentos) y guárdalo en iCloud Drive mediante la app Archivos de iPhone.'}
        </p>

        <button className="primary full" onClick={() => void handleExport()}>
          <Download size={16} /> {isIt ? 'Esporta backup completo (.json)' : 'Exportar copia completa (.json)'}
        </button>

        <div className="restore-box">
          <div className="two-col">
            <label className="checkbox-label">
              <input
                type="radio"
                name="rmode"
                checked={restoreMode === 'replace'}
                onChange={() => setRestoreMode('replace')}
              />
              <span>{isIt ? 'Sostituisci tutto' : 'Reemplazar todo'}</span>
            </label>
            <label className="checkbox-label">
              <input
                type="radio"
                name="rmode"
                checked={restoreMode === 'merge'}
                onChange={() => setRestoreMode('merge')}
              />
              <span>{isIt ? 'Unisci ai dati esistenti' : 'Combinar sin borrar'}</span>
            </label>
          </div>
          <label className="upload-btn">
            <Upload size={16} />
            <span>{isIt ? 'Ripristina da file JSON' : 'Restaurar copia de seguridad (.json)'}</span>
            <input type="file" accept="application/json" onChange={handleImport} hidden />
          </label>
        </div>
      </section>

      <AiSettingsSection lang={lang} onToast={onToast} />

      <FinecoImportSection lang={lang} onToast={onToast} />

      {/* Isolated Demo Mode */}
      <section className="card">
        <h2>{isIt ? 'Ambiente di prova (dati demo isolati)' : 'Datos de demostración (aislados)'}</h2>
        <p className="muted-sm">
          {isIt
            ? 'Puoi caricare un profilo domestico realistico di esempio per esplorare grafici, pellet, Ravelli/Ferroli e consigli. Non viene mai mescolato silenziosamente ai tuoi dati reali.'
            : 'Puedes cargar un hogar de ejemplo realista (nómina, recibos, luz, pellets, Ravelli/Ferroli, inventario) para probar todas las funciones. Nunca se mezcla en silencio con tus datos reales.'}
        </p>
        <div className="two-col">
          <button className="secondary-sm" onClick={() => void handleLoadDemo()}>
            {isIt ? 'Carica demo' : 'Cargar demo'}
          </button>
          <button className="danger-sm" onClick={() => void handleClearAll()}>
            <Trash2 size={14} /> {isIt ? 'Azzera tutto' : 'Borrar todo'}
          </button>
        </div>
      </section>

      {/* iPhone Safari PWA Install Guide */}
      <section className="card">
        <h2>
          <Smartphone size={17} /> {isIt ? 'Installare CASA su iPhone (Safari)' : 'Instalar CASA en iPhone (Safari)'}
        </h2>
        <ol className="guide-list">
          <li>
            {isIt
              ? 'Apri CASA in Safari sul tuo iPhone (dalla rete locale o dal tuo hosting HTTPS privato).'
              : 'Abre CASA en Safari desde tu iPhone (en tu red Wi-Fi local o desde tu enlace HTTPS privado).'}
          </li>
          <li>
            {isIt
              ? 'Tocca il pulsante Condividi (quadrato con freccia verso l’alto) nella barra inferiore.'
              : 'Pulsa el botón Compartir (cuadrado con flecha hacia arriba) en la barra inferior de Safari.'}
          </li>
          <li>
            {isIt
              ? 'Scorri e seleziona “Aggiungi alla schermata Home” → “Aggiungi”.'
              : 'Desliza y toca “Añadir a pantalla de inicio” → “Añadir”.'}
          </li>
          <li>
            {isIt
              ? 'Apri l’icona CASA dalla Home: funzionerà a schermo intero e anche offline grazie al Service Worker e IndexedDB.'
              : 'Abre el icono de CASA desde la pantalla de inicio: funcionará a pantalla completa y sin conexión gracias al Service Worker e IndexedDB.'}
          </li>
        </ol>
      </section>

      {/* Privacy Guarantee */}
      <section className="card">
        <h2>
          <ShieldCheck size={17} /> {isIt ? 'Privacy e sicurezza locale' : 'Privacidad y control total'}
        </h2>
        <ul className="privacy-list">
          <li><Lock size={14} /> {isIt ? '100% local-first: tutti i dati restano in IndexedDB sul dispositivo.' : '100% local-first: tus datos financieros nunca salen de tu dispositivo.'}</li>
          <li><Lock size={14} /> {isIt ? 'Nessun account cloud obbligatorio, nessuna pubblicità, nessun tracker.' : 'Sin cuentas externas obligatorias, sin publicidad ni analíticas.'}</li>
          <li><Lock size={14} /> {isIt ? 'Nessun invio di dati a servizi AI esterni: tutti i calcoli avvengono localmente.' : 'Sin envío de datos a servicios de IA externos: toda la inteligencia se calcula en local.'}</li>
        </ul>
      </section>
    </div>
  )
}
