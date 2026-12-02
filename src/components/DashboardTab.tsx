import { useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Info,
  Plus,
  Repeat,
  ShoppingBag,
  Sparkles
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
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
  type SafeSpendingLimits,
  type UnifiedMovementItem
} from '../engine/financeEngine'
import type { FinancialInsight } from '../engine/insightsEngine'
import { formatMoney, formatMoneyCompact, fromCents, parseAmountToCents } from '../engine/money'
import {
  formatMonthLabel,
  formatShortDate,
  getCategoryLabel,
  getCategoryVisual,
  tr
} from '../i18n/translations'
import type { Language, ShoppingItem } from '../types/models'

interface DashboardTabProps {
  lang: Language
  yearMonth: string
  hideBalances: boolean
  onToggleHideBalances: () => void
  onChangeMonth: (delta: number) => void
  summary: MonthlySummary
  limits: SafeSpendingLimits
  categoryBudgets: CategoryBudgetStatus[]
  insights: FinancialInsight[]
  cashFlow: CashFlowDayPoint[]
  unifiedFeed: UnifiedMovementItem[]
  shoppingList: ShoppingItem[]
  isEmptyDatabase: boolean
  onLoadDemo: () => void
  onOpenMovements: () => void
  onOpenShopping: () => void
  onQuickAction: (
    action: 'expense' | 'income' | 'fixed' | 'shopping' | 'consumption' | 'budget'
  ) => void
}

export function DashboardTab({
  lang,
  yearMonth,
  hideBalances,
  onToggleHideBalances,
  onChangeMonth,
  summary,
  limits,
  categoryBudgets,
  insights,
  cashFlow,
  unifiedFeed,
  shoppingList,
  isEmptyDatabase,
  onLoadDemo,
  onOpenMovements,
  onOpenShopping,
  onQuickAction
}: DashboardTabProps) {
  const isIt = lang === 'it'
  const [simInput, setSimInput] = useState('')
  const [simAmountCents, setSimAmountCents] = useState<number | null>(null)

  const mask = (cents: number, compact = false) =>
    hideBalances ? '•••• €' : compact ? formatMoneyCompact(cents, lang) : formatMoney(cents, lang)

  const simulation =
    simAmountCents != null && simAmountCents > 0
      ? simulateAffordability(simAmountCents, summary, limits)
      : null

  const upcomingItems = summary.fixedObligations.items.filter(
    i => i.dueThisMonth && !i.isPaid && i.remainingDueCents > 0
  )

  const recentMovements = unifiedFeed.slice(0, 5)
  const foodBudget = categoryBudgets.find(b => b.category === 'supermarket')
  const pendingShoppingCount = shoppingList.filter(s => !s.checked).length

  const cashFlowChartData = cashFlow.map(p => ({
    day: p.day,
    balance: fromCents(p.balanceCents),
    reserveFloor: fromCents(p.reserveFloorCents)
  }))

  const activeCategoryBars = categoryBudgets
    .filter(b => b.category !== 'savings' && (b.actualSpentCents > 0 || b.effectiveMonthlyCents > 0))
    .slice(0, 5)

  return (
    <div className="stack">
      {/* Month Switcher Pill */}
      <div className="month-bar">
        <button className="icon-pill" onClick={() => onChangeMonth(-1)} aria-label="Mes anterior">
          <ChevronLeft size={18} />
        </button>
        <strong>{formatMonthLabel(yearMonth, lang)}</strong>
        <button className="icon-pill" onClick={() => onChangeMonth(1)} aria-label="Mes siguiente">
          <ChevronRight size={18} />
        </button>
      </div>

      {/* Onboarding Banner when brand new */}
      {isEmptyDatabase && (
        <section className="onboarding-bento">
          <div className="onboarding-text">
            <span className="ai-ready-pill">
              <Sparkles size={12} /> {isIt ? 'Benvenuto in CASA' : 'Bienvenido a CASA'}
            </span>
            <h2>
              {isIt
                ? 'Inizia in 10 secondi o esplora un esempio reale'
                : 'Configura tu Nómina y Mutuo una sola vez, o explora el ejemplo'}
            </h2>
            <p>
              {isIt
                ? 'Le spese fisse mensili (Mutuo, Luce, Stipendio) si impostano una volta e compaiono automaticamente ogni mese.'
                : 'Los fijos mensuales (Mutuo, Luz, Nómina) se guardan una sola vez y aparecen solos todos los meses.'}
            </p>
          </div>
          <div className="two-col">
            <button className="primary-glow" onClick={onLoadDemo}>
              ✨ {tr(lang, 'loadDemo')}
            </button>
            <button className="secondary" onClick={() => onQuickAction('fixed')}>
              <Repeat size={15} /> {isIt ? 'Aggiungi Mutuo/Fisso' : 'Añadir Mutuo / Fijo'}
            </button>
          </div>
        </section>
      )}

      {/* Cinematic Hero Card (Copilot Money "Free to Spend" Style) */}
      <section className={`safe-card ${limits.deficitCents > 0 ? 'danger' : ''}`}>
        <div className="safe-glow" />
        <div className="safe-top">
          <span className="safe-eyebrow">{tr(lang, 'safeTodayQuestion')}</span>
          <div className="row-actions">
            {summary.dataConfidence !== 'complete' && (
              <span className="confidence-pill">
                {summary.dataConfidence === 'insufficient'
                  ? isIt
                    ? 'Senza entrate'
                    : 'Sin ingresos'
                  : isIt
                    ? 'Parziale'
                    : 'Parcial'}
              </span>
            )}
            <button
              className="eye-btn"
              onClick={onToggleHideBalances}
              aria-label="Ocultar o mostrar importes"
            >
              {hideBalances ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
        </div>

        <strong className="hero-amount tabular">{mask(limits.dailySafeCents)}</strong>

        <p className="hero-sub">
          {limits.explanationCode === 'no_income' &&
            (isIt
              ? 'Aggiungi il tuo Stipendio automatico [R] per calcolare il margine reale.'
              : 'Añade tu Nómina automática [R] para activar el cálculo diario real.')}
          {limits.explanationCode === 'deficit' &&
            (isIt
              ? `Impegni superiori alle entrate di ${mask(limits.deficitCents)}.`
              : `Tus compromisos superan el margen en ${mask(limits.deficitCents)}.`)}
          {limits.explanationCode === 'cash_on_hand' &&
            (isIt
              ? `Protetti ${mask(limits.upcomingBillsBeforeNextIncomeCents)} di addebiti automatici in arrivo.`
              : `Ya descontados ${mask(limits.upcomingBillsBeforeNextIncomeCents)} de recibos automáticos próximos.`)}
          {limits.explanationCode === 'projected_income' &&
            (isIt
              ? 'Calcolato sulle entrate previste del mese.'
              : 'Calculado sobre tus ingresos previstos del mes.')}
        </p>

        <div className="safe-meta">
          <div className="safe-stat">
            <b className="tabular">{mask(limits.weeklySafeCents)}</b>
            <small>{tr(lang, 'perWeek')}</small>
          </div>
          <div className="safe-stat">
            <b className="tabular">{mask(summary.monthlyAvailableCents)}</b>
            <small>{tr(lang, 'availableMonth')}</small>
          </div>
          <div className="safe-stat">
            <b className="tabular">{mask(summary.upcomingFixedCents)}</b>
            <small>{tr(lang, 'upcomingBills')}</small>
          </div>
        </div>
      </section>

      {/* Quick Action Strip */}
      <section className="quick-pill-bar">
        <button onClick={() => onQuickAction('expense')}>
          <span>💸</span> {tr(lang, 'quickExpense')}
        </button>
        <button onClick={() => onQuickAction('income')}>
          <span>💰</span> {tr(lang, 'quickIncome')}
        </button>
        <button onClick={() => onQuickAction('fixed')}>
          <span>🏦</span> {tr(lang, 'quickFixed')}
        </button>
        <button onClick={() => onQuickAction('shopping')}>
          <span>🛒</span> {tr(lang, 'quickShopping')}
        </button>
        <button onClick={() => onQuickAction('consumption')}>
          <span>⚡</span> {tr(lang, 'quickConsumption')}
        </button>
      </section>

      {/* Upcoming Automatic Bills Horizontal Strip (Copilot Money style) */}
      {upcomingItems.length > 0 && (
        <section className="upcoming-strip-wrap">
          <div className="section-label-row">
            <span>
              <Repeat size={13} />{' '}
              {isIt ? 'PROSSIMI ADDEBITI AUTOMATICI [R]' : 'PRÓXIMOS COBROS AUTOMÁTICOS [R]'}
            </span>
          </div>
          <div className="upcoming-strip">
            {upcomingItems.map(item => {
              const vis = getCategoryVisual(item.expense.category)
              return (
                <div className="upcoming-chip" key={item.expense.id}>
                  <span className="up-emoji">{vis.emoji}</span>
                  <div>
                    <b>{item.expense.name}</b>
                    <small>
                      {isIt ? 'Giorno' : 'Día'} {item.expense.paymentDay} ·{' '}
                      {mask(item.remainingDueCents)}
                    </small>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* PROMINENT RECENT MOVEMENTS RIGHT ON HOME */}
      <section className="card">
        <div className="card-head">
          <h2>
            {isIt ? 'Ultimi movimenti' : 'Últimos movimientos'}
            <span className="pill-subtle">{unifiedFeed.length}</span>
          </h2>
          <button className="link-btn" onClick={onOpenMovements}>
            {isIt ? 'Vedi tutti' : 'Ver todos'} <ArrowRight size={14} />
          </button>
        </div>

        {recentMovements.length > 0 ? (
          <div className="compact-feed">
            {recentMovements.map(item => {
              const vis = getCategoryVisual(item.category)
              return (
                <div className="compact-tx" key={item.uid} onClick={onOpenMovements}>
                  <span className="emoji-avatar sm" style={{ background: vis.bg }}>
                    {vis.emoji}
                  </span>
                  <div className="tx-main">
                    <b>
                      {item.description}
                      {item.source === 'recurring' && <span className="r-badge">R</span>}
                    </b>
                    <small>
                      {formatShortDate(item.date, lang)} · {getCategoryLabel(item.category, lang)}
                      {item.state === 'scheduled'
                        ? isIt
                          ? ' · Programmato'
                          : ' · Programado'
                        : ''}
                    </small>
                  </div>
                  <strong className={`tabular ${item.type === 'income' ? 'positive' : ''}`}>
                    {item.type === 'income' ? '+' : '-'}
                    {mask(item.amountCents)}
                  </strong>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="empty-inline">
            <span>{tr(lang, 'noDataYet')}</span>
            <button className="primary-sm" onClick={() => onQuickAction('expense')}>
              <Plus size={14} /> {tr(lang, 'quickExpense')}
            </button>
          </div>
        )}
      </section>

      {/* Bento 2x2 Overview + Food & Smart Shopping Tile */}
      <section className="bento-grid">
        <article className="bento-tile">
          <span className="metric-title">{isIt ? 'Entrate mese' : 'Ingresos mes'}</span>
          <strong className="positive tabular">{mask(summary.totalIncomeCents)}</strong>
          <small>
            {tr(lang, 'incomeReceived')}: {mask(summary.receivedIncomeCents, true)} ·{' '}
            {tr(lang, 'incomeExpected')}: {mask(summary.expectedIncomeCents, true)}
          </small>
        </article>

        <article className="bento-tile">
          <span className="metric-title">{isIt ? 'Fissi & Mutuo [R]' : 'Fijos y Mutuo [R]'}</span>
          <strong className="tabular">{mask(summary.totalFixedCommitmentCents)}</strong>
          <small>
            {tr(lang, 'fixedPaid')}: {mask(summary.paidFixedCents, true)} ·{' '}
            {tr(lang, 'fixedUpcoming')}: {mask(summary.upcomingFixedCents, true)}
          </small>
        </article>

        <article className="bento-tile">
          <span className="metric-title">{tr(lang, 'variableExpenses')}</span>
          <strong className="tabular">{mask(summary.variableSpentCents)}</strong>
          <small>
            {isIt ? 'Su margine di' : 'De un margen de'} {mask(summary.discretionaryPoolCents, true)}
          </small>
        </article>

        <article className="bento-tile">
          <span className="metric-title">{tr(lang, 'reservedMoney')}</span>
          <strong className="tabular">
            {mask(
              summary.plannedReserveCents +
                summary.nonMonthlyReserveCents +
                summary.plannedSavingsCents
            )}
          </strong>
          <small>
            {tr(lang, 'savingsAllocation')}: {mask(summary.plannedSavingsCents, true)}
          </small>
        </article>

        {/* Wide Bento Tile: Food Budget + Smart Shopping List & Meals */}
        {foodBudget && (
          <article className="bento-tile wide food-bento" onClick={onOpenShopping}>
            <div className="food-bento-left">
              <span className="eyebrow-accent">
                <ShoppingBag size={13} />{' '}
                {isIt ? 'SPESA ALIMENTARE & CUCINA' : 'COMPRA COMIDA & MENÚ'}
              </span>
              <strong className="tabular">{mask(foodBudget.remainingCents)}</strong>
              <small>
                {isIt
                  ? `Disponibili per supermercato (${mask(foodBudget.recommendedWeeklyCents)}/sett.)`
                  : `Disponibles para comida (${mask(foodBudget.recommendedWeeklyCents)}/sem.)`}
              </small>
            </div>
            <div className="food-bento-right">
              <span className="shopping-count-badge">
                🛒 {pendingShoppingCount} {isIt ? 'in lista' : 'en lista'}
              </span>
              <span className="link-btn">
                {isIt ? 'Apri lista' : 'Abrir compra'} <ArrowRight size={14} />
              </span>
            </div>
          </article>
        )}
      </section>

      {/* Vivid Category Pacing Bars */}
      {activeCategoryBars.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>{tr(lang, 'categoryBreakdown')}</h2>
            <button className="link-btn" onClick={() => onQuickAction('budget')}>
              {tr(lang, 'navBudget')} <ArrowRight size={14} />
            </button>
          </div>
          <div className="vivid-bars">
            {activeCategoryBars.map(b => {
              const vis = getCategoryVisual(b.category)
              const pct = Math.min(100, b.percentUsed)
              return (
                <div className="vivid-bar-row" key={b.category}>
                  <div className="vivid-bar-top">
                    <span>
                      {vis.emoji} <b>{getCategoryLabel(b.category, lang)}</b>
                    </span>
                    <span className="tabular">
                      <b>{mask(b.actualSpentCents)}</b>{' '}
                      <small>/ {mask(b.effectiveMonthlyCents, true)}</small>
                    </span>
                  </div>
                  <div className="bar-track">
                    <i
                      style={{
                        width: `${pct}%`,
                        background:
                          b.status === 'overrun'
                            ? 'var(--danger)'
                            : b.status === 'warning'
                              ? 'var(--warning)'
                              : vis.color
                      }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* Cash-Flow Pacing AreaChart */}
      {summary.totalIncomeCents > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>{tr(lang, 'cashFlowTitle')}</h2>
            <span className="pill-subtle">{isIt ? 'Giorni 1–31' : 'Días 1–31'}</span>
          </div>
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height={190}>
              <AreaChart
                data={cashFlowChartData}
                margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="casaNeon" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                <Tooltip
                  contentStyle={{
                    background: 'var(--surface)',
                    borderColor: 'var(--border)',
                    borderRadius: 12
                  }}
                  formatter={(v: unknown) => [
                    `€${Number(v).toFixed(2)}`,
                    isIt ? 'Liquidità' : 'Liquidez'
                  ]}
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
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fill="url(#casaNeon)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Unexpected Purchase Simulator */}
      <section className="card">
        <div className="card-head">
          <h2>
            <Calculator size={16} /> {tr(lang, 'affordabilityTitle')}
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
              {simulation.verdict === 'affordable' && <CheckCircle2 size={17} />}
              {simulation.verdict === 'tight' && <AlertTriangle size={17} />}
              {simulation.verdict === 'not_recommended' && <AlertCircle size={17} />}
              <strong>
                {simulation.verdict === 'affordable'
                  ? isIt
                    ? 'Sì, rientra comodamente nel tuo margine'
                    : 'Sí, entra cómodamente en tu margen'
                  : simulation.verdict === 'tight'
                    ? isIt
                      ? 'Fattibile, ma riduce il limite giornaliero'
                      : 'Asumible, pero ajustará tu límite diario'
                    : isIt
                      ? 'Sconsigliato: intacca le tue riserve'
                      : 'No recomendado: supera tu saldo libre'}
              </strong>
            </div>
            <p>
              {isIt
                ? `Nuovo limite giornaliero: ${formatMoney(simulation.newDailySafeCents, lang)}/giorno · Residuo mese: ${formatMoney(simulation.remainingMonthlyAfterCents, lang)}.`
                : `Nuevo límite diario: ${formatMoney(simulation.newDailySafeCents, lang)}/día · Margen restante: ${formatMoney(simulation.remainingMonthlyAfterCents, lang)}.`}
            </p>
          </div>
        )}
      </section>

      {/* Financial Intelligence Insights */}
      <section className="card" id="casa-insights">
        <div className="card-head">
          <h2>
            <Sparkles size={16} /> {tr(lang, 'insightsTitle')}
          </h2>
          <span className="pill-subtle">{insights.length}</span>
        </div>

        <div className="insight-list">
          {insights.map(item => (
            <article key={item.id} className={`insight-item ${item.severity}`}>
              <div className="insight-top">
                <span className="insight-badge">
                  {item.severity === 'high' && <AlertCircle size={14} />}
                  {item.severity === 'medium' && <AlertTriangle size={14} />}
                  {item.severity === 'info' && <Info size={14} />}
                  {item.severity === 'positive' && <CheckCircle2 size={14} />}
                  {item.classification === 'real_problem'
                    ? isIt
                      ? 'Attenzione reale'
                      : 'Alerta real'
                    : item.classification === 'temporary_variation'
                      ? isIt
                        ? 'Variazione puntuale'
                        : 'Variación puntual'
                      : item.classification === 'insufficient_data'
                        ? isIt
                          ? 'In attesa di storico'
                          : 'Faltan datos'
                        : isIt
                          ? 'Ottimo ritmo'
                          : 'Buen ritmo'}
                </span>
                {item.amountCents > 0 && (
                  <strong className="tabular">{mask(item.amountCents)}</strong>
                )}
              </div>
              <h3>{item.title}</h3>
              <p>{item.whatHappened}</p>
              <div className="insight-action">
                <span>
                  <b>👉</b> {item.action}
                </span>
                <small>{item.estimatedImpact}</small>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}
