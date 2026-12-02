import { useState } from 'react'
import { AlertTriangle, Euro, X } from 'lucide-react'
import { db } from '../db/database'
import { detectDuplicateTransaction } from '../engine/financeEngine'
import { centsToInput, formatMoney, parseAmountToCents } from '../engine/money'
import {
  getCategoryLabel,
  getFixedCategoryLabel,
  getFrequencyLabel,
  getIncomeTypeLabel
} from '../i18n/translations'
import {
  FIXED_CATEGORIES,
  VARIABLE_CATEGORIES,
  type FixedCategory,
  type FixedExpense,
  type Frequency,
  type IncomeType,
  type Language,
  type Transaction,
  type TransactionStatus
} from '../types/models'

const INCOME_TYPES: IncomeType[] = ['salary', 'additional', 'recurring', 'occasional', 'other']

interface TransactionModalProps {
  mode: 'expense' | 'income'
  lang: Language
  editing?: Transaction | null
  existingTransactions: Transaction[]
  defaultDate: string
  onClose: () => void
  onSaved: (msg: string) => void
}

export function TransactionModal({
  mode,
  lang,
  editing,
  existingTransactions,
  defaultDate,
  onClose,
  onSaved
}: TransactionModalProps) {
  const isIt = lang === 'it'
  const [amount, setAmount] = useState(editing ? centsToInput(editing.amountCents) : '')
  const [description, setDescription] = useState(editing?.description ?? '')
  const [category, setCategory] = useState(
    editing?.category ?? (mode === 'income' ? 'salary' : 'supermarket')
  )
  const [incomeType, setIncomeType] = useState<IncomeType>(editing?.incomeType ?? 'salary')
  const [status, setStatus] = useState<TransactionStatus>(editing?.status ?? 'completed')
  const [date, setDate] = useState(editing?.date ?? defaultDate)
  const [notes, setNotes] = useState(editing?.notes ?? '')
  const [duplicateWarning, setDuplicateWarning] = useState<Transaction | null>(null)

  async function save(forceDuplicate = false) {
    const cents = parseAmountToCents(amount)
    if (cents <= 0) return

    const candidate = {
      type: mode,
      amountCents: cents,
      description:
        description.trim() ||
        (mode === 'income'
          ? getIncomeTypeLabel(incomeType, lang)
          : getCategoryLabel(category, lang)),
      category: mode === 'income' ? incomeType : category,
      date
    }

    if (!editing && !forceDuplicate) {
      const dup = detectDuplicateTransaction(candidate, existingTransactions)
      if (dup) {
        setDuplicateWarning(dup)
        return
      }
    }

    const record: Transaction = {
      ...(editing ? { id: editing.id } : {}),
      type: mode,
      amountCents: cents,
      description: candidate.description,
      category: candidate.category,
      date,
      status,
      incomeType: mode === 'income' ? incomeType : undefined,
      fixedExpenseId: editing?.fixedExpenseId,
      notes: notes.trim() || undefined,
      createdAt: editing?.createdAt ?? Date.now()
    }

    if (editing?.id != null) {
      await db.transactions.put(record)
      onSaved(isIt ? 'Movimento aggiornato' : 'Movimiento actualizado')
    } else {
      await db.transactions.add(record)
      onSaved(
        mode === 'income'
          ? isIt
            ? 'Entrata registrata'
            : 'Ingreso registrado'
          : isIt
            ? 'Spesa registrata'
            : 'Gasto registrado'
      )
    }
    onClose()
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" onClick={e => e.target === e.currentTarget && onClose()}>
      <form
        className="modal"
        onSubmit={e => {
          e.preventDefault()
          void save(false)
        }}
      >
        <div className="modal-head">
          <h2>
            {editing
              ? isIt
                ? 'Modifica movimento'
                : 'Editar movimiento'
              : mode === 'income'
                ? isIt
                  ? 'Nuova entrata'
                  : 'Añadir ingreso'
                : isIt
                  ? 'Nuova spesa'
                  : 'Añadir gasto'}
          </h2>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <label>
          {isIt ? 'Importo (€)' : 'Importe (€)'}
          <div className="amount-input">
            <Euro size={19} />
            <input
              value={amount}
              onChange={e => {
                setAmount(e.target.value)
                setDuplicateWarning(null)
              }}
              inputMode="decimal"
              placeholder="0,00"
              autoFocus
              required
            />
          </div>
        </label>

        <label>
          {isIt ? 'Descrizione' : 'Concepto'}
          <input
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder={
              mode === 'income'
                ? isIt
                  ? 'Es. Stipendio mensile'
                  : 'Ej. Nómina mensual'
                : isIt
                  ? 'Es. Spesa supermercato'
                  : 'Ej. Compra semanal supermercado'
            }
          />
        </label>

        {mode === 'income' ? (
          <div className="two-col">
            <label>
              {isIt ? 'Tipo di entrata' : 'Tipo de ingreso'}
              <select value={incomeType} onChange={e => setIncomeType(e.target.value as IncomeType)}>
                {INCOME_TYPES.map(t => (
                  <option key={t} value={t}>
                    {getIncomeTypeLabel(t, lang)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {isIt ? 'Stato' : 'Estado'}
              <select
                value={status}
                onChange={e => setStatus(e.target.value as TransactionStatus)}
              >
                <option value="completed">{isIt ? 'Ricevuto' : 'Recibido'}</option>
                <option value="expected">{isIt ? 'Previsto (non ancora incassato)' : 'Esperado (pendiente)'}</option>
              </select>
            </label>
          </div>
        ) : (
          <label>
            {isIt ? 'Categoria' : 'Categoría'}
            <select value={category} onChange={e => setCategory(e.target.value)}>
              {VARIABLE_CATEGORIES.map(c => (
                <option key={c} value={c}>
                  {getCategoryLabel(c, lang)}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="two-col">
          <label>
            {isIt ? 'Data' : 'Fecha'}
            <input type="date" value={date} onChange={e => setDate(e.target.value)} required />
          </label>
          <label>
            {isIt ? 'Note (opzionale)' : 'Notas (opcional)'}
            <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="..." />
          </label>
        </div>

        {duplicateWarning && (
          <div className="alert-box warning">
            <AlertTriangle size={18} />
            <div>
              <strong>{isIt ? 'Possibile duplicato rilevato' : 'Posible duplicado detectado'}</strong>
              <p>
                {isIt
                  ? `Esiste già "${duplicateWarning.description}" (${formatMoney(duplicateWarning.amountCents, lang)}) il ${duplicateWarning.date}.`
                  : `Ya existe "${duplicateWarning.description}" (${formatMoney(duplicateWarning.amountCents, lang)}) el ${duplicateWarning.date}.`}
              </p>
              <button
                type="button"
                className="btn-inline"
                onClick={() => void save(true)}
              >
                {isIt ? 'Salva comunque' : 'Guardar de todos modos'}
              </button>
            </div>
          </div>
        )}

        <button className="primary full" type="submit">
          {isIt ? 'Salva' : 'Guardar'}
        </button>
      </form>
    </div>
  )
}

interface FixedExpenseModalProps {
  lang: Language
  editing?: FixedExpense | null
  defaultDate: string
  onClose: () => void
  onSaved: (msg: string) => void
}

export function FixedExpenseModal({
  lang,
  editing,
  defaultDate,
  onClose,
  onSaved
}: FixedExpenseModalProps) {
  const isIt = lang === 'it'
  const [name, setName] = useState(editing?.name ?? '')
  const [amount, setAmount] = useState(editing ? centsToInput(editing.amountCents) : '')
  const [category, setCategory] = useState<FixedCategory>(editing?.category ?? 'rent_mortgage')
  const [frequency, setFrequency] = useState<Frequency>(editing?.frequency ?? 'monthly')
  const [paymentDay, setPaymentDay] = useState(String(editing?.paymentDay ?? 1))
  const [dueMonth, setDueMonth] = useState(
    String(editing?.dueMonth ?? (Number(defaultDate.slice(5, 7)) || 1))
  )
  const [startDate, setStartDate] = useState(editing?.startDate ?? defaultDate)
  const [notes, setNotes] = useState(editing?.notes ?? '')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const cents = parseAmountToCents(amount)
    if (cents <= 0) return

    const record: FixedExpense = {
      ...(editing ? { id: editing.id } : {}),
      name: name.trim() || getFixedCategoryLabel(category, lang),
      category,
      amountCents: cents,
      frequency,
      paymentDay: Math.min(31, Math.max(1, Number(paymentDay) || 1)),
      dueMonth: frequency !== 'monthly' ? Math.min(12, Math.max(1, Number(dueMonth) || 1)) : undefined,
      active: editing?.active ?? true,
      startDate,
      notes: notes.trim() || undefined,
      createdAt: editing?.createdAt ?? Date.now()
    }

    if (editing?.id != null) {
      await db.fixedExpenses.put(record)
      onSaved(isIt ? 'Spesa fissa aggiornata' : 'Gasto fijo actualizado')
    } else {
      await db.fixedExpenses.add(record)
      onSaved(isIt ? 'Spesa fissa aggiunta' : 'Gasto fijo registrado')
    }
    onClose()
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" onClick={e => e.target === e.currentTarget && onClose()}>
      <form className="modal" onSubmit={submit}>
        <div className="modal-head">
          <h2>
            {editing
              ? isIt
                ? 'Modifica spesa fissa'
                : 'Editar gasto fijo'
              : isIt
                ? 'Aggiungi spesa fissa'
                : 'Añadir gasto fijo'}
          </h2>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <label>
          {isIt ? 'Importo per periodo (€)' : 'Importe por recibo (€)'}
          <div className="amount-input">
            <Euro size={19} />
            <input
              value={amount}
              onChange={e => setAmount(e.target.value)}
              inputMode="decimal"
              placeholder="0,00"
              autoFocus
              required
            />
          </div>
        </label>

        <label>
          {isIt ? 'Nome del contratto / bolletta' : 'Nombre del recibo / compromiso'}
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder={isIt ? 'Es. Affitto, Luce, Assicurazione' : 'Ej. Hipoteca, Luz, Seguro hogar'}
            required
          />
        </label>

        <div className="two-col">
          <label>
            {isIt ? 'Categoria' : 'Categoría'}
            <select value={category} onChange={e => setCategory(e.target.value as FixedCategory)}>
              {FIXED_CATEGORIES.map(c => (
                <option key={c} value={c}>
                  {getFixedCategoryLabel(c, lang)}
                </option>
              ))}
            </select>
          </label>

          <label>
            {isIt ? 'Frequenza' : 'Frecuencia'}
            <select value={frequency} onChange={e => setFrequency(e.target.value as Frequency)}>
              {(['monthly', 'quarterly', 'yearly'] as Frequency[]).map(f => (
                <option key={f} value={f}>
                  {getFrequencyLabel(f, lang)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="two-col">
          <label>
            {isIt ? 'Giorno di addebito (1-31)' : 'Día de cobro (1-31)'}
            <input
              type="number"
              min={1}
              max={31}
              value={paymentDay}
              onChange={e => setPaymentDay(e.target.value)}
              required
            />
          </label>

          {frequency !== 'monthly' ? (
            <label>
              {isIt ? 'Mese di scadenza (1-12)' : 'Mes de cobro (1-12)'}
              <input
                type="number"
                min={1}
                max={12}
                value={dueMonth}
                onChange={e => setDueMonth(e.target.value)}
                required
              />
            </label>
          ) : (
            <label>
              {isIt ? 'Data inizio' : 'Fecha inicio'}
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                required
              />
            </label>
          )}
        </div>

        <label>
          {isIt ? 'Note' : 'Notas'}
          <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="..." />
        </label>

        <button className="primary full" type="submit">
          {isIt ? 'Salva' : 'Guardar'}
        </button>
      </form>
    </div>
  )
}
