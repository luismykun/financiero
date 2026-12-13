import { useState } from 'react'
import { PiggyBank, Sparkles } from 'lucide-react'
import { formatMoney } from '../engine/money'
import {
  analyzeFinancesWithAi,
  loadAiConfig,
  type AiFinanceAnalysis
} from '../services/aiCategorizer'
import type { Language, Transaction } from '../types/models'

interface Props {
  lang: Language
  transactions: Transaction[]
  fixedMonthlyCents: number
  onToast: (msg: string) => void
}

export function AiFinanceSection({ lang, transactions, fixedMonthlyCents, onToast }: Props) {
  const isIt = lang === 'it'
  const [analysis, setAnalysis] = useState<AiFinanceAnalysis | null>(null)
  const [busy, setBusy] = useState(false)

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
      setAnalysis(
        await analyzeFinancesWithAi(loadAiConfig(), { lang, months, fixedMonthlyCents })
      )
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
        {isIt
          ? 'Gemini analizza i tuoi ultimi 3 mesi aggregati per categoria e negozio e propone risparmi concreti. Non si invia la lista completa dei movimenti.'
          : 'Gemini analiza tus últimos 3 meses agregados por categoría y comercio y propone ahorros concretos. No se envía la lista completa de movimientos.'}
      </p>
      <button className="primary full" onClick={() => void handleAnalyze()} disabled={busy}>
        <Sparkles size={16} />{' '}
        {busy
          ? isIt
            ? 'Gemini sta analizzando…'
            : 'Gemini está analizando…'
          : isIt
            ? 'Analizza i miei gastos con IA'
            : 'Analizar mis gastos con IA'}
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
