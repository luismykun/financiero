import { useState } from 'react'
import { CheckCircle2, Sparkles } from 'lucide-react'
import {
  loadAiConfig,
  saveAiConfig,
  testAiConnection,
  type AiCategorizerConfig
} from '../services/aiCategorizer'
import type { Language } from '../types/models'
import { pendingAiJobs } from '../services/aiQueue'

interface Props {
  lang: Language
  onToast: (msg: string) => void
}

/**
 * Global AI configuration for the whole app: Fineco categorization,
 * kitchen meal planning and future AI features all share this one key.
 * Stored only in this device's localStorage, never in backups or the repo.
 */
export function AiSettingsSection({ lang, onToast }: Props) {
  const isIt = lang === 'it'
  const [config, setConfig] = useState<AiCategorizerConfig>(() => loadAiConfig())
  const [busy, setBusy] = useState(false)
  const configured = Boolean(config.apiKey.trim())
  const pending = pendingAiJobs()

  function update(patch: Partial<AiCategorizerConfig>) {
    setConfig(prev => {
      const next = { ...prev, ...patch }
      saveAiConfig(next)
      return next
    })
  }

  async function handleTest() {
    setBusy(true)
    try {
      await testAiConnection(config)
      onToast(isIt ? 'IA collegata correttamente' : 'IA conectada correctamente')
    } catch (error) {
      onToast(error instanceof Error ? error.message : isIt ? 'Errore IA' : 'Error de IA')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card">
      <h2>
        <Sparkles size={17} /> {isIt ? 'Intelligenza artificiale (Gemini)' : 'Inteligencia artificial (Gemini)'}
        {configured && <CheckCircle2 size={16} style={{ marginLeft: 6, verticalAlign: -2 }} />}
      </h2>
      <p className="muted-sm">
        {isIt
          ? 'Una sola chiave per tutta l’app: categorie Fineco, menù settimanale, lista della spesa, budget e analisi risparmi. Se un modello gratuito è saturo, prova automaticamente con gli altri. La chiave resta solo su questo dispositivo.'
          : 'Una sola clave para toda la app: categorías Fineco, menú semanal, lista de la compra, presupuesto y análisis de ahorro. Si un modelo gratuito está saturado, prueba automáticamente con los demás. La clave queda solo en este dispositivo.'}
      </p>
      <input
        aria-label={isIt ? 'Chiave API Gemini' : 'Clave API de Gemini'}
        type="password"
        placeholder={isIt ? 'Incolla la tua chiave API Gemini' : 'Pega tu clave API de Gemini'}
        value={config.apiKey}
        onChange={e => update({ apiKey: e.target.value.trim() })}
        style={{ width: '100%', marginTop: 8 }}
      />
      <div className="two-col" style={{ marginTop: 8 }}>
        <input
          aria-label={isIt ? 'Modello IA' : 'Modelo IA'}
          placeholder="gemini-3.8-flash (preferido)"
          value={config.model}
          onChange={e => update({ model: e.target.value })}
        />
        <button className="secondary-sm" onClick={() => void handleTest()} disabled={busy || !configured}>
          {busy ? (isIt ? 'Prova…' : 'Probando…') : isIt ? 'Prova connessione' : 'Probar conexión'}
        </button>
      </div>
      {pending > 0 && (
        <p className="muted-sm" style={{ marginTop: 8 }}>
          {isIt
            ? `${pending} revisione IA in standby: si applicherà da sola appena un modello risponde.`
            : `${pending} revisión IA en standby: se aplicará sola en cuanto un modelo responda.`}
        </p>
      )}
      <details style={{ marginTop: 8 }}>
        <summary className="muted-sm">{isIt ? 'Endpoint avanzato' : 'Endpoint avanzado'}</summary>
        <input
          aria-label="Endpoint IA"
          value={config.endpoint}
          onChange={e => update({ endpoint: e.target.value })}
          style={{ width: '100%', marginTop: 6 }}
        />
      </details>
    </section>
  )
}
