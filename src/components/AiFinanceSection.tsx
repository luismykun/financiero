import { useEffect, useRef, useState } from 'react'
import { PiggyBank, Sparkles } from 'lucide-react'
import { formatMoney } from '../engine/money'
import {
  analyzeFinancesWithAi,
  loadAiConfig,
  type AiFinanceAnalysis
} from '../services/aiCategorizer'
import type { Language, Transaction } from '../types/models'
import {
  clearFinanceAnalysisRequest,
  financeAnalysisRequestedAt
} from '../services/aiQueue'

const CACHE_KEY = 'casa-ai-finance-analysis'

interface Props {
  lang: Language
  transactions: Transaction[]
  fixedMonthlyCents: number
  onToast: (msg: string) => void
}

export function AiFinanceSection({ lang, transactions, fixedMonthlyCents, onToast }: Props) {
  const isIt = lang === 'it'
  const [analysis, setAnalysis] = useState<AiFinanceAnalysis | null>(() => {
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null')
      return cached?.analysis ?? null
    } catch {
      return null
    }
  })
  const [busy, setBusy] = useState(false)
  const autoRan = useRef(false)

  // Proactivo: tras importar movimientos o si el análisis tiene más de
  // una semana, se regenera solo al abrir Movimientos.
  useEffect(() => {
    if (autoRan.current || transactions.length === 0 || !loadAiConfig().apiKey) return
    let cachedAt = 0
    try {
      cachedAt = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null')?.at ?? 0
    } catch {
      cachedAt = 0
    }
    const requested = financeAnalysisRequestedAt()
    const stale = Date.now() - cachedAt > 7 * 24 * 60 * 60 * 1000
    if (requested > cachedAt || stale) {
      autoRan.current = true
      void handleAnalyze()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions.length])

  async function handleAnalyze() {
    setBusy(true)
    try {
      const months = [...new Set(transactions.map(t => t.date.slice(0, 7)))]
        .sort()
        .slice(-3)
        .map(yearMonth => {
          const monthTx = transactions.filter(
            t => t.date.startsWith(yearMonth) && !t.isInternalTransfer
          )
          const expenseByCategory: Record<string, number> = {}
          const merchants = new Map<string, { totalCents: number; count: number }>()
          let incomeCents = 0
          for (const tx of monthTx) {
            if (tx.type === 'income') incomeCents += tx.amountCents
            else {
              expenseByCategory[tx.category] =
                (expenseByCategory[tx.category] ?? 0) + tx.amountCents
              const key = tx.description.slice(0, 40)
              const current = merchants.get(key) ?? { totalCents: 0, count: 0 }
              merchants.set(key, {
                totalCents: current.totalCents + tx.amountCents,
                count: current.count + 1
              })
            }
          }
          return {
            yearMonth,
            incomeCents,
            expenseByCategory,
            topMerchants: [...merchants.entries()]
              .map(([name, v]) => ({ name, ...v }))
              .sort((a, b) => b.totalCents - a.totalCents)
              .slice(0, 15)
          }
        })
      const result = await analyzeFinancesWithAi(loadAiConfig(), {
        lang,
        months,
        fixedMonthlyCents
      })
      setAnalysis(result)
      localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), analysis: result }))
      clearFinanceAnalysisRequest()
    } catch (error) {
      onToast(
        error instanceof Error
          ? error.message
          : isIt
            ? 'Errore IA: controlla la chiave in Impostazioni'
            : 'Error de IA: revisa la clave en Ajustes'
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card">
      <h2>
        <PiggyBank size={17} />{' '}
        {isIt ? 'Analisi IA: dove puoi risparmiare' : 'Análisis IA: dónde puedes ahorrar'}
      </h2>
      <p className="muted-sm">
        {busy
          ? isIt
            ? 'Gemini sta analizzando i tuoi gastos…'
            : 'Gemini está analizando tus gastos…'
          : isIt
            ? 'Si aggiorna da solo dopo ogni importazione. Analizza gli ultimi 3 mesi per categoria e negozio.'
            : 'Se actualiza solo después de cada importación. Analiza tus últimos 3 meses por categoría y comercio.'}
      </p>
      <button className="primary full" onClick={() => void handleAnalyze()} disabled={busy}>
        <Sparkles size={16} />{' '}
        {busy
          ? isIt
            ? 'Analizzando…'
            : 'Analizando…'
          : isIt
            ? 'Aggiorna analisi ora'
            : 'Actualizar análisis ahora'}
      </button>
      {analysis && (
        <div style={{ marginTop: 12 }}>
          {analysis.summary && <p>{analysis.summary}</p>}
          {analysis.savingsOpportunities.map((opp, idx) => (
            <article key={idx} style={{ padding: '8px 0', borderBottom: '1px solid rgba(148,163,184,0.18)' }}>
              <b>{opp.title}</b>{' '}
              {opp.estimatedMonthlySavingCents > 0 && (
                <span className="positive">
                  ~{formatMoney(opp.estimatedMonthlySavingCents, lang)}/{isIt ? 'mese' : 'mes'}
                </span>
              )}
              <div className="muted-sm">{opp.detail}</div>
            </article>
          ))}
          {analysis.warnings.map((warning, idx) => (
            <p key={idx} className="muted-sm">
              ⚠️ {warning}
            </p>
          ))}
          {analysis.suggestedBudgetAdjustments.map((adj, idx) => (
            <p key={idx} className="muted-sm">
              <b>{adj.category}:</b> {adj.suggestion}
            </p>
          ))}
        </div>
      )}
    </section>
  )
}
