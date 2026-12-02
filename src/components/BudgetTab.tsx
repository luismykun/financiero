import { useState } from 'react'
import { Edit3, RefreshCw, Save, ShieldCheck, X } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts'
import { db } from '../db/database'
import type { CategoryBudgetStatus, MonthlySummary } from '../engine/financeEngine'
import { centsToInput, formatMoney, fromCents, parseAmountToCents } from '../engine/money'
import { getCategoryLabel } from '../i18n/translations'
import type { FinancialConfig, Language, VariableCategory } from '../types/models'

interface BudgetTabProps {
  lang: Language
  summary: MonthlySummary
  config: FinancialConfig
  categoryBudgets: CategoryBudgetStatus[]
  onToast: (msg: string) => void
}

export function BudgetTab({
  lang,
  summary,
  config,
  categoryBudgets,
  onToast
}: BudgetTabProps) {
  const isIt = lang === 'it'
  const [editingCat, setEditingCat] = useState<VariableCategory | null>(null)
  const [customValue, setCustomValue] = useState('')
  const [rolloverOn, setRolloverOn] = useState(false)

  const [savingsInput, setSavingsInput] = useState(centsToInput(config.monthlySavingsTargetCents))
  const [reserveInput, setReserveInput] = useState(
    centsToInput(config.monthlyReserveContributionCents)
  )
  const [emergencyInput, setEmergencyInput] = useState(centsToInput(config.emergencyReserveCents))

  async function saveGlobalTargets(e: React.FormEvent) {
    e.preventDefault()
    await db.config.put({
      ...config,
      monthlySavingsTargetCents: Math.max(0, parseAmountToCents(savingsInput)),
      monthlyReserveContributionCents: Math.max(0, parseAmountToCents(reserveInput)),
      emergencyReserveCents: Math.max(0, parseAmountToCents(emergencyInput))
    })
    onToast(isIt ? 'Obiettivi di risparmio e riserva aggiornati' : 'Metas de ahorro y reserva actualizadas')
  }

  function startEditCategory(item: CategoryBudgetStatus) {
    setEditingCat(item.category)
    setCustomValue(centsToInput(item.recommendedMonthlyCents))
    setRolloverOn(item.rolloverCents > 0 || config.rolloverDefault)
  }

  async function saveCategorySetting(category: VariableCategory) {
    const parsed = parseAmountToCents(customValue)
    await db.budgetSettings.put({
      category,
      customMonthlyCents: parsed > 0 ? parsed : undefined,
      rolloverEnabled: rolloverOn
    })
    setEditingCat(null)
    onToast(isIt ? 'Budget categoria salvato' : 'Presupuesto de categoría guardado')
  }

  async function resetCategoryToRecommended(category: VariableCategory) {
    await db.budgetSettings.delete(category)
    setEditingCat(null)
    onToast(isIt ? 'Ripristinato calcolo intelligente' : 'Restaurado cálculo inteligente')
  }

  const chartData = categoryBudgets
    .filter(b => b.effectiveMonthlyCents > 0 || b.actualSpentCents > 0)
    .map(b => ({
      name: getCategoryLabel(b.category, lang).split(' ')[0],
      budget: fromCents(b.effectiveMonthlyCents),
      spent: fromCents(b.actualSpentCents),
      forecast: fromCents(b.endOfMonthForecastCents)
    }))

  return (
    <div className="stack">
      <section className="budget-hero">
        <span>{isIt ? 'Margine discrezionale mensile' : 'Presupuesto discrecional disponible'}</span>
        <strong>{formatMoney(summary.monthlyAvailableCents, lang)}</strong>
        <small>
          {isIt
            ? `Pool iniziale: ${formatMoney(summary.discretionaryPoolCents, lang)} · Speso: ${formatMoney(summary.variableSpentCents, lang)}`
            : `Base mensual: ${formatMoney(summary.discretionaryPoolCents, lang)} · Gastado: ${formatMoney(summary.variableSpentCents, lang)}`}
        </small>
      </section>

      {/* Reserves & Savings Targets */}
      <section className="card">
        <div className="card-head">
          <h2>
            <ShieldCheck size={17} /> {isIt ? 'Risparmio e riserve pianificate' : 'Ahorro y reservas planificadas'}
          </h2>
        </div>
        <form className="stack-sm" onSubmit={saveGlobalTargets}>
          <div className="three-col">
            <label>
              {isIt ? 'Risparmio / mese (€)' : 'Ahorro / mes (€)'}
              <input
                value={savingsInput}
                onChange={e => setSavingsInput(e.target.value)}
                inputMode="decimal"
              />
            </label>
            <label>
              {isIt ? 'Riserva / mese (€)' : 'Reserva / mes (€)'}
              <input
                value={reserveInput}
                onChange={e => setReserveInput(e.target.value)}
                inputMode="decimal"
              />
            </label>
            <label>
              {isIt ? 'Fondo emergenza (€)' : 'Fondo emergencia (€)'}
              <input
                value={emergencyInput}
                onChange={e => setEmergencyInput(e.target.value)}
                inputMode="decimal"
              />
            </label>
          </div>
          <button type="submit" className="secondary full">
            <Save size={15} /> {isIt ? 'Applica al motore di budget' : 'Aplicar al motor de presupuesto'}
          </button>
        </form>
      </section>

      {/* Budget vs Spent vs Forecast Chart */}
      {chartData.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>{isIt ? 'Budget vs Spesa vs Previsione fine mese' : 'Presupuesto vs Gasto vs Previsión fin de mes'}</h2>
          </div>
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--muted)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                <Tooltip formatter={(v: unknown) => `€${Number(v).toFixed(2)}`} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="budget" name={isIt ? 'Budget' : 'Presupuesto'} fill="#94a3b8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="spent" name={isIt ? 'Speso' : 'Gastado'} fill="#0f766e" radius={[4, 4, 0, 0]} />
                <Bar dataKey="forecast" name={isIt ? 'Previsione' : 'Previsión'} fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Intelligent Category Budget List */}
      <section className="list-stack">
        {categoryBudgets.map(item => {
          const pctBar = Math.min(100, item.percentUsed)
          const isEditing = editingCat === item.category
          return (
            <article className={`budget-card ${item.status}`} key={item.category}>
              <div className="budget-top">
                <div>
                  <b>{getCategoryLabel(item.category, lang)}</b>
                  <div className="budget-pills">
                    {item.isCustom && (
                      <span className="pill-subtle">{isIt ? 'Personalizzato' : 'Personalizado'}</span>
                    )}
                    {item.rolloverCents > 0 && (
                      <span className="pill-subtle positive">
                        +{formatMoney(item.rolloverCents, lang)} rollover
                      </span>
                    )}
                  </div>
                </div>
                <button
                  className="mini-btn"
                  onClick={() => (isEditing ? setEditingCat(null) : startEditCategory(item))}
                  aria-label="Editar presupuesto"
                >
                  {isEditing ? <X size={14} /> : <Edit3 size={14} />}
                </button>
              </div>

              <div className="budget-numbers">
                <span>
                  {isIt ? 'Speso:' : 'Gastado:'} <b>{formatMoney(item.actualSpentCents, lang)}</b>
                </span>
                <span>
                  {isIt ? 'Budget:' : 'Recomendado:'}{' '}
                  <b>{formatMoney(item.effectiveMonthlyCents, lang)}</b>
                </span>
                <span className={item.remainingCents < 0 ? 'negative' : 'positive'}>
                  {isIt ? 'Residuo:' : 'Restante:'} <b>{formatMoney(item.remainingCents, lang)}</b>
                </span>
              </div>

              <div className="bar-track">
                <i className={item.status} style={{ width: `${pctBar}%` }} />
              </div>

              <div className="budget-foot">
                <small>
                  {isIt ? 'Sett:' : 'Sem:'} {formatMoney(item.recommendedWeeklyCents, lang)} ·{' '}
                  {isIt ? 'Día:' : 'Día:'} {formatMoney(item.recommendedDailyCents, lang)}
                </small>
                <small>
                  {isIt ? 'Previsione fine mese:' : 'Previsión fin de mes:'}{' '}
                  <b>{formatMoney(item.endOfMonthForecastCents, lang)}</b>
                </small>
              </div>

              {isEditing && (
                <div className="inline-editor">
                  <div className="two-col">
                    <label>
                      {isIt ? 'Budget mensile (€)' : 'Límite mensual (€)'}
                      <input
                        value={customValue}
                        onChange={e => setCustomValue(e.target.value)}
                        inputMode="decimal"
                      />
                    </label>
                    <label className="checkbox-label">
                      <input
                        type="checkbox"
                        checked={rolloverOn}
                        onChange={e => setRolloverOn(e.target.checked)}
                      />
                      <span>{isIt ? 'Riporta avanzo (rollover)' : 'Arrastrar sobrante (rollover)'}</span>
                    </label>
                  </div>
                  <div className="two-col">
                    <button
                      type="button"
                      className="primary-sm"
                      onClick={() => void saveCategorySetting(item.category)}
                    >
                      <Save size={14} /> {isIt ? 'Salva' : 'Guardar'}
                    </button>
                    <button
                      type="button"
                      className="secondary-sm"
                      onClick={() => void resetCategoryToRecommended(item.category)}
                    >
                      <RefreshCw size={14} /> {isIt ? 'Auto' : 'Automático'}
                    </button>
                  </div>
                </div>
              )}
            </article>
          )
        })}
      </section>
    </div>
  )
}
