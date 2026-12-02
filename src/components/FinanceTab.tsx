import { useState } from 'react'
import {
  Calendar,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  ReceiptText,
  Search,
  Trash2,
  TrendingUp
} from 'lucide-react'
import { db } from '../db/database'
import type { FixedObligationsSummary } from '../engine/financeEngine'
import { formatMoney } from '../engine/money'
import {
  getCategoryLabel,
  getFixedCategoryLabel,
  getFrequencyLabel,
  tr
} from '../i18n/translations'
import type { FixedExpense, Language, Transaction } from '../types/models'

interface FinanceTabProps {
  lang: Language
  yearMonth: string
  transactions: Transaction[]
  fixedObligations: FixedObligationsSummary
  onAddExpense: () => void
  onAddIncome: () => void
  onAddFixed: () => void
  onEditTransaction: (tx: Transaction) => void
  onEditFixed: (fe: FixedExpense) => void
  onToast: (msg: string) => void
}

export function FinanceTab({
  lang,
  yearMonth,
  transactions,
  fixedObligations,
  onAddExpense,
  onAddIncome,
  onAddFixed,
  onEditTransaction,
  onEditFixed,
  onToast
}: FinanceTabProps) {
  const isIt = lang === 'it'
  const [subTab, setSubTab] = useState<'movements' | 'fixed'>('movements')
  const [filterType, setFilterType] = useState<'all' | 'income' | 'expense'>('all')
  const [query, setQuery] = useState('')

  const monthTxs = transactions
    .filter(t => t.date.startsWith(yearMonth))
    .filter(t => (filterType === 'all' ? true : t.type === filterType))
    .filter(t => {
      if (!query.trim()) return true
      const q = query.trim().toLowerCase()
      return (
        t.description.toLowerCase().includes(q) ||
        getCategoryLabel(t.category, lang).toLowerCase().includes(q) ||
        (t.notes?.toLowerCase().includes(q) ?? false)
      )
    })
    .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? 0) - (a.createdAt ?? 0))

  async function deleteTx(tx: Transaction) {
    if (tx.id == null) return
    await db.transactions.delete(tx.id)
    onToast(isIt ? 'Movimento eliminato' : 'Movimiento eliminado')
  }

  async function markIncomeReceived(tx: Transaction) {
    if (tx.id == null) return
    await db.transactions.update(tx.id, { status: 'completed' })
    onToast(isIt ? 'Entrata segnata come ricevuta' : 'Ingreso marcado como recibido')
  }

  async function markFixedAsPaid(item: FixedObligationsSummary['items'][number]) {
    if (item.isPaid || item.expense.id == null) return
    await db.transactions.add({
      type: 'expense',
      amountCents: item.dueAmountCents || item.expense.amountCents,
      description: item.expense.name,
      category: item.expense.category,
      date: item.paymentDate,
      status: 'completed',
      fixedExpenseId: item.expense.id,
      createdAt: Date.now()
    })
    onToast(isIt ? 'Spesa fissa registrata come pagata' : 'Recibo fijo marcado como pagado')
  }

  async function deleteFixed(fe: FixedExpense) {
    if (fe.id == null) return
    await db.fixedExpenses.delete(fe.id)
    onToast(isIt ? 'Spesa fissa eliminata' : 'Gasto fijo eliminado')
  }

  return (
    <div className="stack">
      <div className="segmented">
        <button
          className={subTab === 'movements' ? 'active' : ''}
          onClick={() => setSubTab('movements')}
        >
          {isIt ? 'Movimenti del mese' : 'Movimientos del mes'}
        </button>
        <button
          className={subTab === 'fixed' ? 'active' : ''}
          onClick={() => setSubTab('fixed')}
        >
          {isIt ? 'Spese fisse e bollette' : 'Gastos fijos y recibos'}
        </button>
      </div>

      {subTab === 'movements' && (
        <>
          <div className="two-col">
            <button className="primary full" onClick={onAddExpense}>
              <Plus size={17} /> {tr(lang, 'quickExpense')}
            </button>
            <button className="secondary full" onClick={onAddIncome}>
              <Plus size={17} /> {tr(lang, 'quickIncome')}
            </button>
          </div>

          <div className="filter-bar">
            <div className="search-box">
              <Search size={16} />
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder={isIt ? 'Cerca movimento...' : 'Buscar concepto o categoría...'}
              />
            </div>
            <div className="chip-row">
              {(['all', 'expense', 'income'] as const).map(f => (
                <button
                  key={f}
                  className={filterType === f ? 'chip active' : 'chip'}
                  onClick={() => setFilterType(f)}
                >
                  {f === 'all'
                    ? isIt
                      ? 'Tutti'
                      : 'Todos'
                    : f === 'expense'
                      ? isIt
                        ? 'Spese'
                        : 'Gastos'
                      : isIt
                        ? 'Entrate'
                        : 'Ingresos'}
                </button>
              ))}
            </div>
          </div>

          <section className="list-stack">
            {monthTxs.map(tx => (
              <article className="tx-card" key={tx.id}>
                <span className={`tx-icon ${tx.type}`}>
                  {tx.type === 'income' ? <TrendingUp size={18} /> : <ReceiptText size={18} />}
                </span>
                <div className="tx-main">
                  <b>{tx.description}</b>
                  <small>
                    {getCategoryLabel(tx.category, lang)} · {tx.date}
                    {tx.status === 'expected' && (
                      <span className="status-tag expected"> · {tr(lang, 'expected')}</span>
                    )}
                    {tx.fixedExpenseId != null && (
                      <span className="status-tag fixed"> · {isIt ? 'Fisso' : 'Fijo'}</span>
                    )}
                  </small>
                </div>
                <div className="tx-right">
                  <strong className={tx.type === 'income' ? 'positive' : ''}>
                    {tx.type === 'income' ? '+' : '-'}
                    {formatMoney(tx.amountCents, lang)}
                  </strong>
                  <div className="row-actions">
                    {tx.type === 'income' && tx.status === 'expected' && (
                      <button
                        className="mini-btn success"
                        onClick={() => void markIncomeReceived(tx)}
                        title={tr(lang, 'markReceived')}
                      >
                        <CheckCircle2 size={14} />
                      </button>
                    )}
                    <button
                      className="mini-btn"
                      onClick={() => onEditTransaction(tx)}
                      aria-label={tr(lang, 'edit')}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      className="mini-btn danger"
                      onClick={() => void deleteTx(tx)}
                      aria-label={tr(lang, 'delete')}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </article>
            ))}

            {monthTxs.length === 0 && <div className="empty">{tr(lang, 'noDataYet')}</div>}
          </section>
        </>
      )}

      {subTab === 'fixed' && (
        <>
          <div className="summary-strip">
            <div>
              <span>{tr(lang, 'fixedPaid')}</span>
              <strong className="positive">{formatMoney(fixedObligations.paidFixedCents, lang)}</strong>
            </div>
            <div>
              <span>{tr(lang, 'fixedUpcoming')}</span>
              <strong>{formatMoney(fixedObligations.upcomingFixedCents, lang)}</strong>
            </div>
            <div>
              <span>{tr(lang, 'nonMonthlyReserve')}</span>
              <strong>{formatMoney(fixedObligations.nonMonthlyReserveCents, lang)}</strong>
            </div>
          </div>

          <button className="primary full" onClick={onAddFixed}>
            <Plus size={17} /> {isIt ? 'Nuova spesa fissa' : 'Añadir gasto fijo o suscripción'}
          </button>

          <section className="list-stack">
            {fixedObligations.items.map(item => (
              <article className="tx-card" key={item.expense.id}>
                <span className={`tx-icon ${item.isPaid ? 'income' : 'fixed'}`}>
                  {item.isPaid ? <CheckCircle2 size={18} /> : <Clock size={18} />}
                </span>
                <div className="tx-main">
                  <b>{item.expense.name}</b>
                  <small>
                    {getFixedCategoryLabel(item.expense.category, lang)} ·{' '}
                    {getFrequencyLabel(item.expense.frequency, lang)} ·{' '}
                    <Calendar size={11} /> {isIt ? 'Giorno' : 'Día'} {item.expense.paymentDay}
                  </small>
                  <small>
                    {item.expense.frequency !== 'monthly'
                      ? `${isIt ? 'Equiv. mensile:' : 'Equiv. mensual:'} ${formatMoney(item.monthlyEquivalentCents, lang)} · ${
                          item.dueThisMonth
                            ? isIt
                              ? 'Scade questo mese'
                              : 'Vence este mes'
                            : isIt
                              ? 'Riserva accantonata'
                              : 'Reserva prorrateada'
                        }`
                      : item.isPaid
                        ? isIt
                          ? 'Già pagato questo mese (non duplicato)'
                          : 'Pagado este mes (sin duplicar)'
                        : isIt
                          ? 'In attesa di addebito'
                          : 'Pendiente de cobro'}
                  </small>
                </div>
                <div className="tx-right">
                  <strong>{formatMoney(item.expense.amountCents, lang)}</strong>
                  <div className="row-actions">
                    {item.dueThisMonth && !item.isPaid && (
                      <button
                        className="mini-btn success"
                        onClick={() => void markFixedAsPaid(item)}
                        title={tr(lang, 'markPaid')}
                      >
                        <CheckCircle2 size={14} />
                      </button>
                    )}
                    <button
                      className="mini-btn"
                      onClick={() => onEditFixed(item.expense)}
                      aria-label={tr(lang, 'edit')}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      className="mini-btn danger"
                      onClick={() => void deleteFixed(item.expense)}
                      aria-label={tr(lang, 'delete')}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </article>
            ))}

            {fixedObligations.items.length === 0 && (
              <div className="empty">
                {isIt
                  ? 'Nessuna spesa fissa registrata. Aggiungi affitto, bollette, assicurazioni o abbonamenti.'
                  : 'No hay gastos fijos registrados. Añade alquiler/hipoteca, suministros, seguros o suscripciones.'}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
