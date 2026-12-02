import { useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Euro,
  Info,
  PiggyBank,
  Plus,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wallet,
  Zap
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts'
import {
  simulateAffordability,
  type CashFlowDayPoint,
  type CategoryBudgetStatus,
  type MonthlySummary,
  type SafeSpendingLimits
} from '../engine/financeEngine'
import type { FinancialInsight } from '../engine/insightsEngine'
import { formatMoney, formatMoneyCompact, fromCents, parseAmountToCents } from '../engine/money'
import { formatMonthLabel, getCategoryLabel, tr } from '../i18n/translations'
import type { Language } from '../types/models'

interface DashboardTabProps {
  lang: Language
  yearMonth: string
  onChangeMonth: (delta: number) => void
  summary: MonthlySummary
  limits: SafeSpendingLimits
  categoryBudgets: CategoryBudgetStatus[]
  insights: FinancialInsight[]
  cashFlow: CashFlowDayPoint[]
  onQuickAction: (action: 'expense' | 'income' | 'fixed' | 'consumption' | 'budget' | 'insights') => void
}

const CHART_COLORS = ['#0f766e', '#14b8a6', '#f59e0b', '#3b82f6', '#ec4899', '#8b5cf6', '#ef4444', '#64748b']

export function DashboardTab({
  lang,
  yearMonth,
  onChangeMonth,
  summary,
  limits,
  categoryBudgets,
  insights,
  cashFlow,
  onQuickAction
}: DashboardTabProps) {
  const isIt = lang === 'it'
  const [simInput, setSimInput] = useState('')
  const [simAmountCents, setSimAmountCents] = useState<number | null>(null)

  const simulation =
    simAmountCents != null && simAmountCents > 0
      ? simulateAffordability(simAmountCents, summary, limits)
      : null

  const chartCategories = categoryBudgets
    .filter(b => b.actualSpentCents > 0)
    .map(b => ({
      name: getCategoryLabel(b.category, lang).split(' ')[0],
      fullName: getCategoryLabel(b.category, lang),
      spent: fromCents(b.actualSpentCents),
      budget: fromCents(b.effectiveMonthlyCents)
    }))

  const cashFlowChartData = cashFlow.map(p => ({
    day: p.day,
    balance: fromCents(p.balanceCents),
    reserveFloor: fromCents(p.reserveFloorCents)
  }))

  return (
    <div className="stack">
      {/* Month switcher */}
      <div className="month-bar">
        <button className="icon-pill" onClick={() => onChangeMonth(-1)} aria-label="Mes anterior">
          <ChevronLeft size={18} />
        </button>
        <strong>{formatMonthLabel(yearMonth, lang)}</strong>
        <button className="icon-pill" onClick={() => onChangeMonth(1)} aria-label="Mes siguiente">
          <ChevronRight size={18} />
        </button>
      </div>

      {/* Hero Safe Spending Card */}
      <section className={`safe-card ${limits.deficitCents > 0 ? 'danger' : ''}`}>
        <div className="safe-top">
          <div className="safe-label">
            <Wallet size={17} />
            <span>{tr(lang, 'safeTodayQuestion')}</span>
          </div>
          {summary.dataConfidence !== 'complete' && (
            <span className="confidence-pill">
              {summary.dataConfidence === 'insufficient'
                ? isIt
                  ? 'Dati incompleti'
                  : 'Datos incompletos'
                : isIt
                  ? 'Stima parziale'
                  : 'Estimación parcial'}
            </span>
          )}
        </div>

        <strong className="hero-amount">{formatMoney(limits.dailySafeCents, lang)}</strong>

        <p className="hero-sub">
          {limits.explanationCode === 'no_income' &&
            (isIt
              ? 'Registra almeno un reddito mensile per calcolare il limite sicuro reale.'
              : 'Registra tus ingresos del mes para calcular cuánto puedes gastar hoy sin riesgo.')}
          {limits.explanationCode === 'deficit' &&
            (isIt
              ? `Attenzione: impegni e riserve superano il margine di ${formatMoney(limits.deficitCents, lang)}.`
              : `Atención: compromisos y reservas superan tu margen en ${formatMoney(limits.deficitCents, lang)}.`)}
          {limits.explanationCode === 'cash_on_hand' &&
            (isIt
              ? `Basato sul denaro già incassato, proteggendo ${formatMoney(limits.upcomingBillsBeforeNextIncomeCents, lang)} di bollette in arrivo.`
              : `Calculado sobre liquidez real recibida, protegiendo ${formatMoney(limits.upcomingBillsBeforeNextIncomeCents, lang)} en recibos pendientes.`)}
          {limits.explanationCode === 'projected_income' &&
            (isIt
              ? 'Proiezione su entrate previste non ancora incassate: spendi con prudenza.'
              : 'Proyección sobre ingresos esperados aún no cobrados: gasta con prudencia.')}
        </p>

        <div className="safe-meta">
          <span>
            <b>{formatMoney(limits.weeklySafeCents, lang)}</b>
            <small>{tr(lang, 'perWeek')}</small>
          </span>
          <span>
            <b>{formatMoney(summary.monthlyAvailableCents, lang)}</b>
            <small>{tr(lang, 'availableMonth')}</small>
          </span>
          <span>
            <b>{formatMoney(summary.upcomingFixedCents, lang)}</b>
            <small>{tr(lang, 'upcomingBills')}</small>
          </span>
        </div>
      </section>

      {/* 6 Quick Actions */}
      <section className="quick-actions-6">
        <button onClick={() => onQuickAction('expense')}>
          <span className="action-icon expense"><Plus size={19} /></span>
          <b>{tr(lang, 'quickExpense')}</b>
        </button>
        <button onClick={() => onQuickAction('income')}>
          <span className="action-icon income"><Euro size={19} /></span>
          <b>{tr(lang, 'quickIncome')}</b>
        </button>
        <button onClick={() => onQuickAction('fixed')}>
          <span className="action-icon fixed"><ReceiptText size={19} /></span>
          <b>{tr(lang, 'quickFixed')}</b>
        </button>
        <button onClick={() => onQuickAction('consumption')}>
          <span className="action-icon utility"><Zap size={19} /></span>
          <b>{tr(lang, 'quickConsumption')}</b>
        </button>
        <button onClick={() => onQuickAction('budget')}>
          <span className="action-icon budget"><TrendingUp size={19} /></span>
          <b>{tr(lang, 'quickBudget')}</b>
        </button>
        <button onClick={() => onQuickAction('insights')}>
          <span className="action-icon insight"><Sparkles size={19} /></span>
          <b>{tr(lang, 'quickInsights')}</b>
        </button>
      </section>

      {/* Financial Metrics Grid: Clear Separation of Received/Expected, Paid/Upcoming, Reserves/Savings */}
      <section className="metrics-grid">
        <article className="metric-card">
          <span className="metric-title">{isIt ? 'Entrate mese' : 'Ingresos del mes'}</span>
          <strong className="positive">{formatMoney(summary.totalIncomeCents, lang)}</strong>
          <small>
            {tr(lang, 'incomeReceived')}: {formatMoneyCompact(summary.receivedIncomeCents, lang)} ·{' '}
            {tr(lang, 'incomeExpected')}: {formatMoneyCompact(summary.expectedIncomeCents, lang)}
          </small>
        </article>

        <article className="metric-card">
          <span className="metric-title">{isIt ? 'Spese fisse' : 'Gastos fijos'}</span>
          <strong>{formatMoney(summary.totalFixedCommitmentCents, lang)}</strong>
          <small>
            {tr(lang, 'fixedPaid')}: {formatMoneyCompact(summary.paidFixedCents, lang)} ·{' '}
            {tr(lang, 'fixedUpcoming')}: {formatMoneyCompact(summary.upcomingFixedCents, lang)}
          </small>
        </article>

        <article className="metric-card">
          <span className="metric-title">{tr(lang, 'variableExpenses')}</span>
          <strong>{formatMoney(summary.variableSpentCents, lang)}</strong>
          <small>
            {isIt ? 'Margine libero:' : 'Margen libre:'}{' '}
            {formatMoneyCompact(summary.discretionaryPoolCents, lang)}
          </small>
        </article>

        <article className="metric-card">
          <span className="metric-title">
            <ShieldCheck size={13} /> {tr(lang, 'reservedMoney')} &amp; <PiggyBank size={13} />
          </span>
          <strong>
            {formatMoney(
              summary.plannedReserveCents + summary.nonMonthlyReserveCents + summary.plannedSavingsCents,
              lang
            )}
          </strong>
          <small>
            {tr(lang, 'savingsAllocation')}: {formatMoneyCompact(summary.plannedSavingsCents, lang)} ·{' '}
            {tr(lang, 'nonMonthlyReserve')}: {formatMoneyCompact(summary.nonMonthlyReserveCents, lang)}
          </small>
        </article>
      </section>

      {/* Can I afford an unexpected purchase? Simulator */}
      <section className="card">
        <div className="card-head">
          <h2>
            <Calculator size={17} /> {tr(lang, 'affordabilityTitle')}
          </h2>
        </div>
        <form
          className="sim-form"
          onSubmit={e => {
            e.preventDefault()
            const c = parseAmountToCents(simInput)
            if (c > 0) setSimAmountCents(c)
          }}
        >
          <input
            value={simInput}
            onChange={e => setSimInput(e.target.value)}
            inputMode="decimal"
            placeholder={tr(lang, 'affordabilityPlaceholder')}
          />
          <button type="submit" className="primary-sm">
            {tr(lang, 'affordabilityCheck')}
          </button>
        </form>

        {simulation && (
          <div className={`sim-result ${simulation.verdict}`}>
            <div className="sim-badge">
              {simulation.verdict === 'affordable' && <CheckCircle2 size={18} />}
              {simulation.verdict === 'tight' && <AlertTriangle size={18} />}
              {simulation.verdict === 'not_recommended' && <AlertCircle size={18} />}
              <strong>
                {simulation.verdict === 'affordable'
                  ? isIt
                    ? 'Sì, puoi permettertelo senza squilibrare il mese'
                    : 'Sí, puedes permitírtelo sin descuadrar el mes'
                  : simulation.verdict === 'tight'
                    ? isIt
                      ? 'Possibile, ma riduce sensibilmente il margine giornaliero'
                      : 'Es asumible, pero ajustará bastante tu margen diario'
                    : isIt
                      ? 'Non consigliato: supera il saldo disponibile del mese'
                      : 'No recomendado: supera tu saldo disponible del mes'}
              </strong>
            </div>
            <p>
              {isIt
                ? `Dopo ${formatMoney(simulation.purchaseCents, lang)}, il limite giornaliero scenderebbe a ${formatMoney(simulation.newDailySafeCents, lang)}/giorno e il residuo mensile a ${formatMoney(simulation.remainingMonthlyAfterCents, lang)}.`
                : `Tras gastar ${formatMoney(simulation.purchaseCents, lang)}, tu límite diario bajaría a ${formatMoney(simulation.newDailySafeCents, lang)}/día y tu saldo mensual restante quedaría en ${formatMoney(simulation.remainingMonthlyAfterCents, lang)}.`}
            </p>
          </div>
        )}
      </section>

      {/* Cash-flow Forecast Chart (Recharts) */}
      {summary.totalIncomeCents > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>{tr(lang, 'cashFlowTitle')}</h2>
            <span className="pill-subtle">
              {isIt ? 'Giorno 1 – fine mese' : 'Día 1 – fin de mes'}
            </span>
          </div>
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={cashFlowChartData} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                <defs>
                  <linearGradient id="casaFlow" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0f766e" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#0f766e" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                <Tooltip
                  formatter={(v: unknown) => [`€${Number(v).toFixed(2)}`, isIt ? 'Saldo stimato' : 'Saldo previsto']}
                  labelFormatter={d => `${isIt ? 'Giorno' : 'Día'} ${d}`}
                />
                {cashFlowChartData[0]?.reserveFloor > 0 && (
                  <ReferenceLine
                    y={cashFlowChartData[0].reserveFloor}
                    stroke="#f59e0b"
                    strokeDasharray="4 4"
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="balance"
                  stroke="#0f766e"
                  strokeWidth={2.5}
                  fill="url(#casaFlow)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Variable Category Chart */}
      {chartCategories.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>{tr(lang, 'categoryBreakdown')}</h2>
          </div>
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={chartCategories} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                <Tooltip
                  formatter={(v: unknown) => [`€${Number(v).toFixed(2)}`, isIt ? 'Speso' : 'Gastado']}
                />
                <Bar dataKey="spent" radius={[6, 6, 0, 0]}>
                  {chartCategories.map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Proactive Financial Intelligence & Recommendations */}
      <section className="card" id="casa-insights">
        <div className="card-head">
          <h2>
            <Sparkles size={17} /> {tr(lang, 'insightsTitle')}
          </h2>
          <span className="pill-subtle">{insights.length}</span>
        </div>

        <div className="insight-list">
          {insights.map(item => (
            <article key={item.id} className={`insight-item ${item.severity}`}>
              <div className="insight-top">
                <span className="insight-badge">
                  {item.severity === 'high' && <AlertCircle size={15} />}
                  {item.severity === 'medium' && <AlertTriangle size={15} />}
                  {item.severity === 'info' && <Info size={15} />}
                  {item.severity === 'positive' && <CheckCircle2 size={15} />}
                  {item.classification === 'real_problem'
                    ? isIt
                      ? 'Problema reale'
                      : 'Problema real'
                    : item.classification === 'temporary_variation'
                      ? isIt
                        ? 'Variazione temporanea'
                        : 'Variación temporal'
                      : item.classification === 'insufficient_data'
                        ? isIt
                          ? 'Dati insufficienti'
                          : 'Datos insuficientes'
                        : isIt
                          ? 'Buon margine'
                          : 'Buen margen'}
                </span>
                {item.amountCents > 0 && <strong>{formatMoney(item.amountCents, lang)}</strong>}
              </div>

              <h3>{item.title}</h3>
              <p>{item.whatHappened}</p>
              <p className="insight-why">
                <b>{isIt ? 'Perché conta:' : 'Por qué importa:'}</b> {item.whyItMatters}
              </p>
              <div className="insight-action">
                <span>
                  <b>{isIt ? 'Azione:' : 'Acción:'}</b> {item.action}
                </span>
                <small>
                  <b>{isIt ? 'Impatto:' : 'Impacto estimado:'}</b> {item.estimatedImpact}
                </small>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}
