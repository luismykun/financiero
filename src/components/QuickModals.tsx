import { useState } from 'react'
import { AlertTriangle, Repeat, X } from 'lucide-react'
import { db } from '../db/database'
import { detectDuplicateTransaction } from '../engine/financeEngine'
import { centsToInput, formatMoney, parseAmountToCents } from '../engine/money'
import {
  getCategoryLabel,
  getCategoryVisual,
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

interface UnifiedEntryModalProps {
  initialMode: 'expense' | 'income'
  initialRecurring?: boolean
  lang: Language
  editingTx?: Transaction | null
  editingFixed?: FixedExpense | null
  existingTransactions: Transaction[]
  defaultDate: string
  onClose: () => void
  onSaved: (msg: string) => void
}

export function UnifiedEntryModal({
  initialMode,
  initialRecurring = false,
  lang,
  editingTx,
  editingFixed,
  existingTransactions,
  defaultDate,
  onClose,
  onSaved
}: UnifiedEntryModalProps) {
  const isIt = lang === 'it'

  const derivedMode: 'expense' | 'income' = editingFixed
    ? editingFixed.kind === 'income'
      ? 'income'
      : 'expense'
    : editingTx
      ? editingTx.type
      : initialMode

  const [mode, setMode] = useState<'expense' | 'income'>(derivedMode)
  const [isRecurring, setIsRecurring] = useState<boolean>(
    Boolean(editingFixed) || initialRecurring
  )

  const [amount, setAmount] = useState(
    editingFixed
      ? centsToInput(editingFixed.amountCents)
      : editingTx
        ? centsToInput(editingTx.amountCents)
        : ''
  )
  const [description, setDescription] = useState(
    editingFixed?.name ?? editingTx?.description ?? ''
  )

  const [varCategory, setVarCategory] = useState<string>(
    editingTx && editingTx.type === 'expense' ? editingTx.category : 'supermarket'
  )
  const [fixedCategory, setFixedCategory] = useState<FixedCategory>(
    editingFixed && (editingFixed.kind ?? 'expense') === 'expense'
      ? (editingFixed.category as FixedCategory)
      : 'rent_mortgage'
  )
  const [incomeType, setIncomeType] = useState<IncomeType>(
    editingFixed && editingFixed.kind === 'income'
      ? (editingFixed.category as IncomeType)
      : editingTx?.incomeType ?? 'salary'
  )

  const [status, setStatus] = useState<TransactionStatus>(editingTx?.status ?? 'completed')
  const [date, setDate] = useState(editingTx?.date ?? editingFixed?.startDate ?? defaultDate)
  const [frequency, setFrequency] = useState<Frequency>(editingFixed?.frequency ?? 'monthly')
  const [paymentDay, setPaymentDay] = useState(
    String(editingFixed?.paymentDay ?? (Number(defaultDate.slice(8, 10)) || 1))
  )
  const [dueMonth, setDueMonth] = useState(
    String(editingFixed?.dueMonth ?? (Number(defaultDate.slice(5, 7)) || 1))
  )
  const [notes, setNotes] = useState(editingFixed?.notes ?? editingTx?.notes ?? '')
  const [duplicateWarning, setDuplicateWarning] = useState<Transaction | null>(null)

  async function handleSave(forceDuplicate = false) {
    const cents = parseAmountToCents(amount)
    if (cents <= 0) return

    // 1. Recurring rule (Mutuo, Alquiler, Luz, Nómina mensual, etc.) -> saved ONCE, applies every period automatically!
    if (isRecurring) {
      const cat = mode === 'income' ? incomeType : fixedCategory
      const fallbackName =
        mode === 'income'
          ? getIncomeTypeLabel(incomeType, lang)
          : getFixedCategoryLabel(fixedCategory, lang)

      const record: FixedExpense = {
        ...(editingFixed?.id != null ? { id: editingFixed.id } : {}),
        kind: mode,
        name: description.trim() || fallbackName,
        category: cat,
        amountCents: cents,
        frequency,
        paymentDay: Math.min(31, Math.max(1, Number(paymentDay) || 1)),
        dueMonth:
          frequency !== 'monthly' ? Math.min(12, Math.max(1, Number(dueMonth) || 1)) : undefined,
        autoPost: true,
        skippedMonths: editingFixed?.skippedMonths ?? [],
        active: editingFixed?.active ?? true,
        startDate: editingFixed?.startDate ?? `${date.slice(0, 7)}-01`,
        notes: notes.trim() || undefined,
        createdAt: editingFixed?.createdAt ?? Date.now()
      }

      if (editingFixed?.id != null) {
        await db.fixedExpenses.put(record)
        onSaved(isIt ? 'Regola automatica aggiornata' : 'Automático actualizado')
      } else {
        await db.fixedExpenses.add(record)
        onSaved(
          isIt
            ? 'Salvato: si ripeterà automaticamente ogni mese'
            : 'Guardado: se aplicará automáticamente cada mes'
        )
      }
      onClose()
      return
    }

    // 2. One-off manual movement
    const chosenCat = mode === 'income' ? incomeType : varCategory
    const fallbackDesc =
      mode === 'income'
        ? getIncomeTypeLabel(incomeType, lang)
        : getCategoryLabel(chosenCat, lang)

    const candidate = {
      type: mode,
      amountCents: cents,
      description: description.trim() || fallbackDesc,
      category: chosenCat,
      date
    }

    if (!editingTx && !forceDuplicate) {
      const dup = detectDuplicateTransaction(candidate, existingTransactions)
      if (dup) {
        setDuplicateWarning(dup)
        return
      }
    }

    const record: Transaction = {
      ...(editingTx?.id != null ? { id: editingTx.id } : {}),
      type: mode,
      amountCents: cents,
      description: candidate.description,
      category: candidate.category,
      date,
      status,
      incomeType: mode === 'income' ? incomeType : undefined,
      fixedExpenseId: editingTx?.fixedExpenseId,
      notes: notes.trim() || undefined,
      createdAt: editingTx?.createdAt ?? Date.now()
    }

    if (editingTx?.id != null) {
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
    <div
      className="overlay"
      role="dialog"
      aria-modal="true"
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <form
        className="sheet"
        onSubmit={e => {
          e.preventDefault()
          void handleSave(false)
        }}
      >
        <div className="sheet-handle" />
        <div className="sheet-head">
          {!editingTx && !editingFixed ? (
            <div className="mode-pills">
              <button
                type="button"
                className={mode === 'expense' ? 'mode-pill active-expense' : 'mode-pill'}
                onClick={() => setMode('expense')}
              >
                {isIt ? 'Spesa' : 'Gasto'}
              </button>
              <button
                type="button"
                className={mode === 'income' ? 'mode-pill active-income' : 'mode-pill'}
                onClick={() => setMode('income')}
              >
                {isIt ? 'Entrata' : 'Ingreso'}
              </button>
            </div>
          ) : (
            <h3>
              {editingFixed
                ? isIt
                  ? 'Modifica automatico [R]'
                  : 'Editar automático [R]'
                : isIt
                  ? 'Modifica movimento'
                  : 'Editar movimiento'}
            </h3>
          )}
          <button type="button" className="icon-close" onClick={onClose} aria-label="Cerrar">
            <X size={19} />
          </button>
        </div>

        {/* Big Fintech Amount Display */}
        <div className="big-amount-box">
          <span className="currency-symbol">€</span>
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

        {/* One-off vs Automatic Every Month Toggle */}
        {!editingTx && (
          <div className="repeat-toggle-card">
            <div className="repeat-toggle-row">
              <div className="repeat-label">
                <Repeat size={16} />
                <div>
                  <b>
                    {isIt
                      ? 'Ripeti automaticamente ogni mese [R]'
                      : 'Repetir automáticamente cada mes [R]'}
                  </b>
                  <small>
                    {mode === 'expense'
                      ? isIt
                        ? 'Ideale per Mutuo, Affitto, Luce, Fibra, Abbonamenti'
                        : 'Ideal para Mutuo / Hipoteca, Alquiler, Fibra, Suscripciones'
                      : isIt
                        ? 'Ideale per Stipendio mensile fisso'
                        : 'Ideal para Nómina / Stipendio de todos los meses'}
                  </small>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isRecurring}
                className={isRecurring ? 'ios-switch on' : 'ios-switch'}
                onClick={() => !editingFixed && setIsRecurring(v => !v)}
              >
                <span />
              </button>
            </div>

            {isRecurring && (
              <div className="repeat-extra">
                <div className="two-col">
                  <label>
                    {isIt ? 'Frequenza' : 'Frecuencia'}
                    <select
                      value={frequency}
                      onChange={e => setFrequency(e.target.value as Frequency)}
                    >
                      {(['monthly', 'quarterly', 'yearly'] as Frequency[]).map(f => (
                        <option key={f} value={f}>
                          {getFrequencyLabel(f, lang)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {isIt ? 'Giorno del mese (1-31)' : 'Día del mes (1-31)'}
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={paymentDay}
                      onChange={e => setPaymentDay(e.target.value)}
                      required
                    />
                  </label>
                </div>
                {frequency !== 'monthly' && (
                  <label>
                    {isIt ? 'Mese di scadenza (1-12)' : 'Mes en que se cobra (1-12)'}
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={dueMonth}
                      onChange={e => setDueMonth(e.target.value)}
                      required
                    />
                  </label>
                )}
              </div>
            )}
          </div>
        )}

        <label>
          {isIt ? 'Concetto / Nome' : 'Concepto / Nombre'}
          <input
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder={
              isRecurring
                ? mode === 'expense'
                  ? isIt
                    ? 'Es. Mutuo casa, Netflix...'
                    : 'Ej. Mutuo casa, Hipoteca, Fibra...'
                  : isIt
                    ? 'Es. Stipendio mensile'
                    : 'Ej. Nómina mensual'
                : mode === 'expense'
                  ? isIt
                    ? 'Es. Spesa supermercato'
                    : 'Ej. Compra supermercado'
                  : isIt
                    ? 'Es. Rimborso / Extra'
                    : 'Ej. Ingreso extra'
            }
          />
        </label>

        {/* Visual Emoji Category Grid */}
        <div className="cat-picker-wrap">
          <span className="field-caption">{isIt ? 'Categoria' : 'Categoría'}</span>
          <div className="cat-chip-grid">
            {mode === 'income'
              ? INCOME_TYPES.map(t => {
                  const vis = getCategoryVisual(t)
                  const selected = incomeType === t
                  return (
                    <button
                      type="button"
                      key={t}
                      className={selected ? 'cat-chip selected' : 'cat-chip'}
                      onClick={() => setIncomeType(t)}
                    >
                      <span>{vis.emoji}</span>
                      <span>{getIncomeTypeLabel(t, lang)}</span>
                    </button>
                  )
                })
              : isRecurring
                ? FIXED_CATEGORIES.map(c => {
                    const vis = getCategoryVisual(c)
                    const selected = fixedCategory === c
                    return (
                      <button
                        type="button"
                        key={c}
                        className={selected ? 'cat-chip selected' : 'cat-chip'}
                        onClick={() => setFixedCategory(c)}
                      >
                        <span>{vis.emoji}</span>
                        <span>{getFixedCategoryLabel(c, lang)}</span>
                      </button>
                    )
                  })
                : VARIABLE_CATEGORIES.map(c => {
                    const vis = getCategoryVisual(c)
                    const selected = varCategory === c
                    return (
                      <button
                        type="button"
                        key={c}
                        className={selected ? 'cat-chip selected' : 'cat-chip'}
                        onClick={() => setVarCategory(c)}
                      >
                        <span>{vis.emoji}</span>
                        <span>{getCategoryLabel(c, lang)}</span>
                      </button>
                    )
                  })}
          </div>
        </div>

        {!isRecurring && (
          <div className="two-col">
            <label>
              {isIt ? 'Data' : 'Fecha'}
              <input type="date" value={date} onChange={e => setDate(e.target.value)} required />
            </label>
            {mode === 'income' ? (
              <label>
                {isIt ? 'Stato' : 'Estado'}
                <select
                  value={status}
                  onChange={e => setStatus(e.target.value as TransactionStatus)}
                >
                  <option value="completed">{isIt ? 'Già incassato' : 'Ya cobrado'}</option>
                  <option value="expected">{isIt ? 'Previsto' : 'Previsto'}</option>
                </select>
              </label>
            ) : (
              <label>
                {isIt ? 'Nota rapida' : 'Nota opcional'}
                <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="..." />
              </label>
            )}
          </div>
        )}

        {duplicateWarning && (
          <div className="alert-box warning">
            <AlertTriangle size={18} />
            <div>
              <strong>{isIt ? 'Possibile duplicato' : 'Posible duplicado'}</strong>
              <p>
                {isIt
                  ? `Esiste già "${duplicateWarning.description}" (${formatMoney(duplicateWarning.amountCents, lang)}) il ${duplicateWarning.date}.`
                  : `Ya existe "${duplicateWarning.description}" (${formatMoney(duplicateWarning.amountCents, lang)}) el ${duplicateWarning.date}.`}
              </p>
              <button type="button" className="btn-inline" onClick={() => void handleSave(true)}>
                {isIt ? 'Salva comunque' : 'Guardar igualmente'}
              </button>
            </div>
          </div>
        )}

        <button className="primary-glow full" type="submit">
          {isRecurring
            ? isIt
              ? 'Salva regola automatica [R]'
              : 'Guardar como automático cada mes [R]'
            : isIt
              ? 'Salva movimento'
              : 'Guardar movimiento'}
        </button>
      </form>
    </div>
  )
}
