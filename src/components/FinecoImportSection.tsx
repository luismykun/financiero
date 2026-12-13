import { useMemo, useState } from 'react'
import { Landmark, Sparkles, Undo2, Upload } from 'lucide-react'
import { db } from '../db/database'
import {
  importFinecoMovements,
  readFinecoWorkbook,
  undoFinecoImport,
  type FinecoParseResult
} from '../engine/finecoImport'
import { formatMoney } from '../engine/money'
import { getCategoryLabel } from '../i18n/translations'
import { FIXED_CATEGORIES, VARIABLE_CATEGORIES, type Language } from '../types/models'
import {
  categorizeWithAi,
  loadAiConfig,
  saveAiConfig,
  type AiCategorizerConfig
} from '../services/aiCategorizer'

const RULES_KEY = 'casa-merchant-rules'

function merchantKey(description: string): string {
  return description
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 3)
    .join(' ')
}

function loadRules(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(RULES_KEY) ?? '{}')
  } catch {
    return {}
  }
}

interface Props {
  lang: Language
  onToast: (msg: string) => void
}

export function FinecoImportSection({ lang, onToast }: Props) {
  const isIt = lang === 'it'
  const [parsed, setParsed] = useState<FinecoParseResult | null>(null)
  const [overrides, setOverrides] = useState<Record<string, { category: string; isInternalTransfer?: boolean }>>({})
  const [busy, setBusy] = useState(false)
  const [lastBatchId, setLastBatchId] = useState<string | null>(null)
  const [aiConfig, setAiConfig] = useState<AiCategorizerConfig>(() => loadAiConfig())
  const [showAiConfig, setShowAiConfig] = useState(false)

  const totals = useMemo(() => {
    if (!parsed) return null
    let income = 0
    let expense = 0
    let funding = 0
    let pets = 0
    let pending = 0
    for (const m of parsed.movements) {
      if (m.internalKind === 'funding') funding += m.transaction.amountCents
      else if (m.transaction.type === 'income') income += m.transaction.amountCents
      else expense += m.transaction.amountCents
      if (m.internalKind === 'own_out' && overrides[m.transaction.externalHash ?? '']?.category === 'pets') pets += m.transaction.amountCents
      if (m.pending) pending++
    }
    return { income, expense, funding, pets, pending }
  }, [parsed, overrides])

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      const result = await readFinecoWorkbook(file)
      if (result.movements.length === 0) {
        onToast(isIt ? 'Nessun movimento trovato nel file' : 'No se encontraron movimientos en el archivo')
        return
      }
      setParsed(result)
      // Suggest pet expenses for the recurring monthly transfer to the same
      // own account (Luis sends 30 EUR/month to the dogs account); every
      // suggestion stays editable in the preview.
      const groups = new Map<string, typeof result.movements>()
      for (const m of result.movements) {
        if (m.internalKind !== 'own_out' || !m.destinationLast4) continue
        const key = `${m.destinationLast4}|${m.transaction.amountCents}`
        groups.set(key, [...(groups.get(key) ?? []), m])
      }
      const suggested: Record<string, { category: string; isInternalTransfer: boolean }> = {}
      for (const group of groups.values()) {
        if (group.length < 3) continue
        const last4 = group[0].destinationLast4
        for (const m of result.movements) {
          if (m.internalKind === 'own_out' && m.destinationLast4 === last4 && m.transaction.externalHash) {
            suggested[m.transaction.externalHash] = { category: 'pets', isInternalTransfer: false }
          }
        }
      }
      const rules = loadRules()
      for (const m of result.movements) {
        const rule = rules[merchantKey(m.transaction.description)]
        if (rule && m.transaction.externalHash) {
          suggested[m.transaction.externalHash] = {
            category: rule,
            isInternalTransfer: rule === 'transfer'
          }
        }
      }
      setOverrides(suggested)
      setLastBatchId(null)
    } catch (error) {
      onToast(error instanceof Error ? error.message : isIt ? 'Errore di lettura' : 'Error al leer el archivo')
    } finally {
      setBusy(false)
    }
  }

  async function handleImport() {
    if (!parsed) return
    setBusy(true)
    try {
      const result = await importFinecoMovements(db, parsed, overrides)
      setLastBatchId(result.batchId)
      setParsed(null)
      onToast(
        isIt
          ? `Fineco: ${result.inserted} nuovi, ${result.updated} aggiornati, ${result.duplicates} duplicati ignorati`
          : `Fineco: ${result.inserted} nuevos, ${result.updated} actualizados, ${result.duplicates} duplicados ignorados`
      )
    } catch {
      onToast(isIt ? 'Importazione non riuscita' : 'La importación no se pudo completar')
    } finally {
      setBusy(false)
    }
  }

  async function handleUndo() {
    if (!lastBatchId) return
    const removed = await undoFinecoImport(db, lastBatchId)
    setLastBatchId(null)
    onToast(isIt ? `Importazione annullata: ${removed} movimenti rimossi` : `Importación deshecha: ${removed} movimientos eliminados`)
  }

  async function handleAiReview() {
    if (!parsed) return
    saveAiConfig(aiConfig)
    setBusy(true)
    try {
      const inputs = parsed.movements
        .filter(m => m.transaction.externalHash)
        .map(m => ({
          hash: m.transaction.externalHash!,
          date: m.transaction.date,
          amountCents: m.transaction.amountCents,
          type: m.transaction.type,
          description: m.transaction.description,
          currentCategory: overrides[m.transaction.externalHash!]?.category ?? m.transaction.category
        }))
      const result = await categorizeWithAi(aiConfig, inputs)
      setOverrides(prev => {
        const next = { ...prev }
        for (const [hash, category] of Object.entries(result)) {
          next[hash] = { category, isInternalTransfer: category === 'transfer' }
        }
        return next
      })
      onToast(
        isIt
          ? `IA: ${Object.keys(result).length} categorie riviste`
          : `IA: ${Object.keys(result).length} categorías revisadas`
      )
    } catch (error) {
      onToast(error instanceof Error ? error.message : isIt ? 'Errore IA' : 'Error de IA')
    } finally {
      setBusy(false)
    }
  }

  const categoryOptions = [...VARIABLE_CATEGORIES, ...FIXED_CATEGORIES, 'transfer', 'other', 'occasional']

  return (
    <section className="card">
      <h2>
        <Landmark size={17} /> {isIt ? 'Importa movimenti Fineco' : 'Importar movimientos de Fineco'}
      </h2>
      <p className="muted-sm">
        {isIt
          ? 'Scegli il file Excel esportato da Fineco. Vedrai un’anteprima prima di salvare: i trasferimenti dal conto stipendio sono finanziamento, quelli verso il conto dei cani sono spesa, e gli autorizzati contano subito.'
          : 'Elige el Excel exportado de Fineco. Verás una vista previa antes de guardar: las transferencias desde la cuenta del salario son financiación, las enviadas a la cuenta de los perros son gasto, y los autorizados cuentan enseguida.'}
      </p>

      <label className="upload-btn">
        <Upload size={16} />
        <span>{busy ? (isIt ? 'Lettura…' : 'Leyendo…') : isIt ? 'Scegli file Fineco (.xlsx)' : 'Elegir archivo Fineco (.xlsx)'}</span>
        <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={handleFile} hidden disabled={busy} />
      </label>

      {lastBatchId && (
        <button className="secondary full" style={{ marginTop: 10 }} onClick={() => void handleUndo()}>
          <Undo2 size={16} /> {isIt ? 'Annulla ultima importazione' : 'Deshacer última importación'}
        </button>
      )}

      {parsed && totals && (
        <div style={{ marginTop: 12 }}>
          <p className="muted-sm">
            {parsed.periodLabel ? `${parsed.periodLabel} · ` : ''}
            {parsed.movements.length} {isIt ? 'movimenti' : 'movimientos'} ·{' '}
            {isIt ? 'entrate' : 'entradas'} {formatMoney(totals.income, lang)} ·{' '}
            {isIt ? 'uscite' : 'salidas'} {formatMoney(totals.expense, lang)}
            {totals.funding > 0 && ` · ${isIt ? 'finanziamento' : 'financiación'} ${formatMoney(totals.funding, lang)}`}
            {totals.pets > 0 && ` · ${isIt ? 'cani' : 'perros'} ${formatMoney(totals.pets, lang)}`}
            {totals.pending > 0 && ` · ${totals.pending} ${isIt ? 'in attesa' : 'pendientes'}`}
          </p>

          <div style={{ marginTop: 10 }}>
            <button className="secondary full" onClick={() => setShowAiConfig(v => !v)}>
              <Sparkles size={16} /> {isIt ? 'Revisione categorie con IA' : 'Revisar categorías con IA'}
            </button>
            {showAiConfig && (
              <div style={{ marginTop: 8 }}>
                <p className="muted-sm">
                  {isIt
                    ? 'Opzionale: preset Gemini (endpoint compatibile OpenAI). Incolla la tua chiave API Gemini, salvata solo su questo dispositivo. Premendo il pulsante invii data, importo e descrizione (senza IBAN) a Google.'
                    : 'Opcional: viene preconfigurado Gemini. Pega tu clave API de Gemini, guardada solo en este dispositivo. Al pulsar el botón envías fecha, importe y descripción (sin IBAN) a Google.'}
                </p>
                <input
                  aria-label="Endpoint IA"
                  placeholder="https://generativelanguage.googleapis.com/v1beta/openai"
                  value={aiConfig.endpoint}
                  onChange={e => setAiConfig(c => ({ ...c, endpoint: e.target.value }))}
                  style={{ width: '100%', marginTop: 6 }}
                />
                <input
                  aria-label={isIt ? 'Modello IA' : 'Modelo IA'}
                  placeholder="gemini-2.5-flash"
                  value={aiConfig.model}
                  onChange={e => setAiConfig(c => ({ ...c, model: e.target.value }))}
                  style={{ width: '100%', marginTop: 6 }}
                />
                <input
                  aria-label={isIt ? 'Chiave API IA' : 'Clave API IA'}
                  type="password"
                  placeholder={isIt ? 'Chiave API' : 'Clave API'}
                  value={aiConfig.apiKey}
                  onChange={e => setAiConfig(c => ({ ...c, apiKey: e.target.value }))}
                  style={{ width: '100%', marginTop: 6 }}
                />
                <button className="primary full" style={{ marginTop: 8 }} onClick={() => void handleAiReview()} disabled={busy}>
                  <Sparkles size={16} /> {isIt ? 'Chiedi alla IA' : 'Pedir revisión a la IA'}
                </button>
              </div>
            )}
          </div>

          <div style={{ maxHeight: 360, overflowY: 'auto', marginTop: 8 }}>
            {parsed.movements.map(m => {
              const tx = m.transaction
              const hash = tx.externalHash ?? ''
              return (
                <div
                  key={hash}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr auto',
                    gap: 8,
                    padding: '8px 0',
                    borderBottom: '1px solid rgba(148,163,184,0.18)'
                  }}
                >
                  <div>
                    <div style={{ fontSize: 14 }}>{tx.description}</div>
                    <div className="muted-sm">
                      {tx.date}
                      {m.pending ? (isIt ? ' · in attesa' : ' · pendiente') : ''}
                      {m.internalKind === 'funding' ? (isIt ? ' · finanziamento' : ' · financiación') : ''}
                      {m.internalKind === 'own_out' ? ` · ${isIt ? 'conto' : 'cuenta'} …${m.destinationLast4 ?? ''}` : ''}
                    </div>
                    <select
                      aria-label={isIt ? 'Categoria' : 'Categoría'}
                      value={overrides[hash]?.category ?? tx.category}
                      onChange={e => {
                        const category = e.target.value
                        const rules = loadRules()
                        rules[merchantKey(tx.description)] = category
                        localStorage.setItem(RULES_KEY, JSON.stringify(rules))
                        setOverrides(prev => ({
                          ...prev,
                          [hash]: { category, isInternalTransfer: category === 'transfer' }
                        }))
                      }}
                      style={{ marginTop: 4, maxWidth: '100%' }}
                    >
                      {categoryOptions.map(category => (
                        <option key={category} value={category}>
                          {getCategoryLabel(category, lang)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <strong className={tx.type === 'income' ? 'positive' : undefined}>
                    {tx.type === 'income' ? '+' : '-'}
                    {formatMoney(tx.amountCents, lang)}
                  </strong>
                </div>
              )
            })}
          </div>

          <div className="two-col" style={{ marginTop: 12 }}>
            <button className="secondary-sm" onClick={() => setParsed(null)} disabled={busy}>
              {isIt ? 'Annulla' : 'Cancelar'}
            </button>
            <button className="primary-sm" onClick={() => void handleImport()} disabled={busy}>
              {isIt ? 'Importa' : 'Importar'} ({parsed.movements.length})
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
