import { useMemo, useState } from 'react'
import {
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  PauseCircle,
  Pencil,
  Plus,
  Repeat,
  Search,
  Trash2
} from 'lucide-react'
import { db } from '../db/database'
import {
  buildUnifiedMovementFeed,
  monthlyEquivalent,
  type FixedObligationsSummary,
  type UnifiedMovementItem
} from '../engine/financeEngine'
import { formatMoney } from '../engine/money'
import {
  formatMonthLabel,
  formatShortDate,
  getCategoryLabel,
  getCategoryVisual,
  getFrequencyLabel,
  tr
} from '../i18n/translations'
import type { FixedExpense, Language, Transaction } from '../types/models'
import { AiFinanceSection } from './AiFinanceSection'

interface FinanceTabProps {
  lang: Language
  yearMonth: string
  onChangeMonth: (delta: number) => void
  transactions: Transaction[]
  fixedExpenses: FixedExpense[]
  fixedObligations: FixedObligationsSummary
  onAddExpense: () => void
  onAddIncome: () => void
  onAddRecurring: () => void
  onEditTransaction: (tx: Transaction) => void
  onEditFixed: (fe: FixedExpense) => void
  onToast: (msg: string) => void
}

export function FinanceTab({
  lang,
  yearMonth,
  onChangeMonth,
  transactions,
  fixedExpenses,
  fixedObligations,
  onAddExpense,
  onAddIncome,
  onAddRecurring,
  onEditTransaction,
  onEditFixed,
  onToast
}: FinanceTabProps) {
  const isIt = lang === 'it'
  const [subTab, setSubTab] = useState<'feed' | 'recurring'>('feed')
  const [filterType, setFilterType] = useState<'all' | 'expense' | 'income' | 'recurring'>('all')
  const [query, setQuery] = useState('')

  const fullFeed = useMemo(
    () => buildUnifiedMovementFeed({ yearMonth, transactions, fixedExpenses }),
    [yearMonth, transactions, fixedExpenses]
  )

  const filteredFeed = useMemo(() => {
    return fullFeed
      .filter(item => {
        if (filterType === 'expense') return item.type === 'expense'
        if (filterType === 'income') return item.type === 'income'
        if (filterType === 'recurring') return item.source === 'recurring'
        return true
      })
      .filter(item => {
        if (!query.trim()) return true
        const q = query.trim().toLowerCase()
        return (
          item.description.toLowerCase().includes(q) ||
          getCategoryLabel(item.category, lang).toLowerCase().includes(q)
        )
      })
  }, [fullFeed, filterType, query, lang])

  // Group movements by date (Revolut / Copilot Money style)
  const groupedByDate = useMemo(() => {
    const groups = new Map<string, UnifiedMovementItem[]>()
    for (const item of filteredFeed) {
      const arr = groups.get(item.date) ?? []
      arr.push(item)
      groups.set(item.date, arr)
    }
    return Array.from(groups.entries())
  }, [filteredFeed])

  async function deleteManualTx(tx: Transaction) {
    if (tx.id == null) return
    await db.transactions.delete(tx.id)
    onToast(isIt ? 'Movimento eliminato' : 'Movimiento eliminado')
  }

  async function skipRecurringThisMonth(rule: FixedExpense) {
    if (rule.id == null) return
    const nextSkipped = Array.from(new Set([...(rule.skippedMonths ?? []), yearMonth]))
    await db.fixedExpenses.update(rule.id, { skippedMonths: nextSkipped })
    onToast(
      isIt
        ? `Saltato solo per ${yearMonth} (resta attivo gli altri mesi)`
        : `Omitido solo en ${yearMonth} (sigue activo los demás meses)`
    )
  }

  async function markManualIncomeReceived(tx: Transaction) {
    if (tx.id == null) return
    await db.transactions.update(tx.id, { status: 'completed' })
    onToast(isIt ? 'Entrata segnata come incassata' : 'Ingreso marcado como cobrado')
  }

  async function deleteFixedRule(fe: FixedExpense) {
    if (fe.id == null) return
    await db.fixedExpenses.delete(fe.id)
    onToast(isIt ? 'Regola automatica eliminata' : 'Regla automática eliminada')
  }

  const activeRecurringExpenses = fixedExpenses.filter(
    f => f.active && (f.kind ?? 'expense') === 'expense'
  )
  const activeRecurringIncomes = fixedExpenses.filter(f => f.active && f.kind === 'income')
  const monthlyRecurringTotal = activeRecurringExpenses.reduce(
    (s, f) => s + monthlyEquivalent(f.amountCents, f.frequency),
    0
  )

  return (
    <div className="stack">
      {/* Month selector right at top of Movimientos */}
      <div className="month-bar">
        <button className="icon-pill" onClick={() => onChangeMonth(-1)} aria-label="Mes anterior">
          <ChevronLeft size={18} />
        </button>
        <strong>{formatMonthLabel(yearMonth, lang)}</strong>
        <button className="icon-pill" onClick={() => onChangeMonth(1)} aria-label="Mes siguiente">
          <ChevronRight size={18} />
        </button>
      </div>

      <AiFinanceSection
        lang={lang}
        transactions={transactions}
        fixedMonthlyCents={monthlyRecurringTotal}
        onToast={onToast}
      />

      <div className="segmented">
        <button className={subTab === 'feed' ? 'active' : ''} onClick={() => setSubTab('feed')}>
          {isIt ? `Tutti i movimenti (${fullFeed.length})` : `Lista de movimientos (${fullFeed.length})`}
        </button>
        <button
          className={subTab === 'recurring' ? 'active' : ''}
          onClick={() => setSubTab('recurring')}
        >
          <Repeat size={13} />{' '}
          {isIt
            ? `Fissi & Automatici [R] (${fixedExpenses.length})`
            : `Fijos / Mutuo [R] (${fixedExpenses.length})`}
        </button>
      </div>

      {subTab === 'feed' && (
        <>
          <div className="three-col">
            <button className="primary-sm full" onClick={onAddExpense}>
              <Plus size={15} /> {tr(lang, 'quickExpense')}
            </button>
            <button className="secondary-sm full" onClick={onAddIncome}>
              <Plus size={15} /> {tr(lang, 'quickIncome')}
            </button>
            <button className="secondary-sm full" onClick={onAddRecurring}>
              <Repeat size={14} /> {isIt ? 'Fisso [R]' : 'Fijo [R]'}
            </button>
          </div>

          <div className="filter-bar">
            <div className="search-box">
              <Search size={16} />
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder={
                  isIt ? 'Cerca mutuo, spesa, stipendio...' : 'Buscar mutuo, compra, nómina...'
                }
              />
            </div>
            <div className="chip-row">
              {(
                [
                  ['all', isIt ? 'Tutti' : 'Todos'],
                  ['expense', isIt ? 'Spese' : 'Gastos'],
                  ['income', isIt ? 'Entrate' : 'Ingresos'],
                  ['recurring', isIt ? 'Solo [R] Auto' : 'Solo [R] Automáticos']
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  className={filterType === key ? 'chip active' : 'chip'}
                  onClick={() => setFilterType(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {groupedByDate.map(([dateStr, items]) => (
            <div className="date-group" key={dateStr}>
              <div className="date-group-header">
                <span>{formatShortDate(dateStr, lang)}</span>
                <span>
                  {formatMoney(
                    items.reduce(
                      (acc, i) => acc + (i.type === 'income' ? i.amountCents : -i.amountCents),
                      0
                    ),
                    lang
                  )}
                </span>
              </div>

              <div className="list-stack">
                {items.map(item => {
                  const vis = getCategoryVisual(item.category)
                  return (
                    <article className="tx-card" key={item.uid}>
                      <span
                        className="emoji-avatar"
                        style={{ background: vis.bg, color: vis.color }}
                      >
                        {vis.emoji}
                      </span>
                      <div className="tx-main">
                        <b>
                          {item.description}
                          {item.source === 'recurring' && (
                            <span className="r-badge" title="Automático recurrente">
                              R
                            </span>
                          )}
                        </b>
                        <small>
                          {getCategoryLabel(item.category, lang)}
                          {item.state === 'auto_settled' && (
                            <span className="status-tag fixed">
                              {' '}
                              · {isIt ? 'Auto mensile' : 'Automático'}
                            </span>
                          )}
                          {item.state === 'scheduled' && (
                            <span className="status-tag expected">
                              {' '}
                              · {isIt ? 'Programmato' : 'Programado'}
                            </span>
                          )}
                        </small>
                      </div>
                      <div className="tx-right">
                        <strong className={item.type === 'income' ? 'positive' : ''}>
                          {item.type === 'income' ? '+' : '-'}
                          {formatMoney(item.amountCents, lang)}
                        </strong>
                        <div className="row-actions">
                          {item.transaction &&
                            item.type === 'income' &&
                            item.state === 'scheduled' && (
                              <button
                                className="mini-btn success"
                                onClick={() => void markManualIncomeReceived(item.transaction!)}
                                title={tr(lang, 'markReceived')}
                              >
                                <CheckCircle2 size={13} />
                              </button>
                            )}
                          {item.transaction ? (
                            <>
                              <button
                                className="mini-btn"
                                onClick={() => onEditTransaction(item.transaction!)}
                                aria-label="Editar"
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                className="mini-btn danger"
                                onClick={() => void deleteManualTx(item.transaction!)}
                                aria-label="Eliminar"
                              >
                                <Trash2 size={13} />
                              </button>
                            </>
                          ) : item.recurringRule ? (
                            <>
                              <button
                                className="mini-btn"
                                onClick={() => onEditFixed(item.recurringRule!)}
                                title={isIt ? 'Modifica regola mensile' : 'Editar regla mensual'}
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                className="mini-btn"
                                onClick={() => void skipRecurringThisMonth(item.recurringRule!)}
                                title={isIt ? 'Salta solo questo mese' : 'Omitir solo este mes'}
                              >
                                <PauseCircle size={13} />
                              </button>
                            </>
                          ) : null}
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            </div>
          ))}

          {groupedByDate.length === 0 && <div className="empty">{tr(lang, 'noDataYet')}</div>}
        </>
      )}

      {subTab === 'recurring' && (
        <>
          <div className="summary-strip">
            <div>
              <span>{isIt ? 'Totale fisso/mese' : 'Fijos / mes'}</span>
              <strong>{formatMoney(monthlyRecurringTotal, lang)}</strong>
            </div>
            <div>
              <span>{tr(lang, 'fixedPaid')}</span>
              <strong className="positive">
                {formatMoney(fixedObligations.paidFixedCents, lang)}
              </strong>
            </div>
            <div>
              <span>{tr(lang, 'fixedUpcoming')}</span>
              <strong>{formatMoney(fixedObligations.upcomingFixedCents, lang)}</strong>
            </div>
          </div>

          <div className="smart-banner">
            <div>
              <b>
                <Repeat size={15} />{' '}
                {isIt
                  ? 'Configura una sola volta, vale per tutti i mesi'
                  : 'Configúralo una sola vez: se repite solo cada mes'}
              </b>
              <small>
                {isIt
                  ? 'Mutuo, affitto, stipendio e abbonamenti appaiono da soli ogni mese senza riscriverli.'
                  : 'Tu Mutuo/Hipoteca, Nómina, Luz o Internet se aplican solos cada mes sin volver a meterlos.'}
              </small>
            </div>
            <button className="primary-sm" onClick={onAddRecurring}>
              <Plus size={14} /> {isIt ? 'Nuovo' : 'Añadir'}
            </button>
          </div>

          {activeRecurringIncomes.length > 0 && (
            <div className="date-group">
              <div className="date-group-header">
                <span>{isIt ? 'ENTRATE AUTOMATICHE [R]' : 'INGRESOS AUTOMÁTICOS [R]'}</span>
              </div>
              <div className="list-stack">
                {activeRecurringIncomes.map(rule => {
                  const vis = getCategoryVisual(rule.category)
                  return (
                    <article className="tx-card" key={rule.id}>
                      <span
                        className="emoji-avatar"
                        style={{ background: vis.bg, color: vis.color }}
                      >
                        {vis.emoji}
                      </span>
                      <div className="tx-main">
                        <b>
                          {rule.name} <span className="r-badge">R</span>
                        </b>
                        <small>
                          {getFrequencyLabel(rule.frequency, lang)} · <Calendar size={11} />{' '}
                          {isIt ? 'Giorno' : 'Día'} {rule.paymentDay}
                        </small>
                      </div>
                      <div className="tx-right">
                        <strong className="positive">+{formatMoney(rule.amountCents, lang)}</strong>
                        <div className="row-actions">
                          <button className="mini-btn" onClick={() => onEditFixed(rule)}>
                            <Pencil size={13} />
                          </button>
                          <button
                            className="mini-btn danger"
                            onClick={() => void deleteFixedRule(rule)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            </div>
          )}

          <div className="date-group">
            <div className="date-group-header">
              <span>{isIt ? 'SPESE FISSE & MUTUO [R]' : 'GASTOS FIJOS Y MUTUO [R]'}</span>
            </div>
            <div className="list-stack">
              {activeRecurringExpenses.map(rule => {
                const vis = getCategoryVisual(rule.category)
                const eq = monthlyEquivalent(rule.amountCents, rule.frequency)
                return (
                  <article className="tx-card" key={rule.id}>
                    <span
                      className="emoji-avatar"
                      style={{ background: vis.bg, color: vis.color }}
                    >
                      {vis.emoji}
                    </span>
                    <div className="tx-main">
                      <b>
                        {rule.name} <span className="r-badge">R</span>
                      </b>
                      <small>
                        {getCategoryLabel(rule.category, lang)} ·{' '}
                        {getFrequencyLabel(rule.frequency, lang)} · <Calendar size={11} />{' '}
                        {isIt ? 'Giorno' : 'Día'} {rule.paymentDay}
                        {rule.frequency !== 'monthly' &&
                          ` (${formatMoney(eq, lang)}/${isIt ? 'mese' : 'mes'})`}
                      </small>
                    </div>
                    <div className="tx-right">
                      <strong>-{formatMoney(rule.amountCents, lang)}</strong>
                      <div className="row-actions">
                        <button className="mini-btn" onClick={() => onEditFixed(rule)}>
                          <Pencil size={13} />
                        </button>
                        <button
                          className="mini-btn danger"
                          onClick={() => void deleteFixedRule(rule)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </article>
                )
              })}
              {activeRecurringExpenses.length === 0 && (
                <div className="empty">
                  {isIt
                    ? 'Aggiungi qui Mutuo, Affitto, Fibra o Abbonamenti una sola volta.'
                    : 'Añade aquí tu Mutuo, Alquiler, Fibra o Seguro una sola vez.'}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
