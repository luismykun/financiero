import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Euro, Home, Plus, ReceiptText, Settings, Sun, Moon, TrendingUp, Wallet } from 'lucide-react'
import { db, type Transaction } from './db'
import { calculateAvailable, money, monthlyEquivalent, safeLimits, toCents, type Frequency } from './finance'

type Tab = 'inicio' | 'movimientos' | 'presupuesto' | 'ajustes'

const categories = ['Alimentación', 'Restaurantes', 'Transporte', 'Hogar', 'Compras', 'Ocio', 'Salud', 'Otros']

export default function App() {
  const transactions = useLiveQuery(() => db.transactions.toArray()) ?? []
  const [tab, setTab] = useState<Tab>('inicio')
  const [dark, setDark] = useState(false)
  const [modal, setModal] = useState<'income' | 'expense' | 'fixed' | null>(null)
  const [message, setMessage] = useState('')

  const now = new Date()
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const monthTransactions = transactions.filter(t => t.date.startsWith(month))
  const income = monthTransactions.filter(t => t.type === 'income').reduce((sum, t) => sum + t.amountCents, 0)
  const variable = monthTransactions.filter(t => t.type === 'expense' && !t.recurring).reduce((sum, t) => sum + t.amountCents, 0)
  const fixed = monthTransactions.filter(t => t.type === 'expense' && t.recurring).reduce((sum, t) => sum + monthlyEquivalent(t.amountCents, t.frequency ?? 'monthly'), 0)
  const available = calculateAvailable({ incomeCents: income, fixedCents: fixed, variableCents: variable })
  const limits = safeLimits(available)

  const categoryTotals = useMemo(() => categories.map(category => ({
    category,
    amountCents: monthTransactions.filter(t => t.type === 'expense' && t.category === category).reduce((sum, t) => sum + t.amountCents, 0)
  })).filter(item => item.amountCents > 0), [transactions, month])

  return <div className={dark ? 'app dark' : 'app'}>
    <header>
      <div><span className="eyebrow">CASA</span><h1>{tab === 'inicio' ? 'Resumen familiar' : tab === 'movimientos' ? 'Movimientos' : tab === 'presupuesto' ? 'Presupuesto' : 'Ajustes'}</h1></div>
      <button className="icon-button" aria-label="Cambiar tema" onClick={() => setDark(v => !v)}>{dark ? <Sun size={20}/> : <Moon size={20}/>}</button>
    </header>

    <main>
      {tab === 'inicio' && <>
        <section className="safe-card">
          <div className="safe-label"><Wallet size={18}/> Dinero seguro disponible hoy</div>
          <strong>{money(limits.dailyCents)}</strong>
          <p>{available >= 0 ? 'Tienes margen para gastar con prudencia.' : 'Los compromisos registrados exceden los ingresos.'}</p>
          <div className="safe-meta"><span><b>{money(limits.weeklyCents)}</b> / semana</span><span><b>{money(available)}</b> disponible</span></div>
        </section>

        <section className="quick-actions">
          <button onClick={() => setModal('expense')}><span className="action-icon expense"><Plus size={20}/></span><b>Gasto</b></button>
          <button onClick={() => setModal('income')}><span className="action-icon income"><Euro size={20}/></span><b>Ingreso</b></button>
          <button onClick={() => setModal('fixed')}><span className="action-icon fixed"><ReceiptText size={20}/></span><b>Recibo fijo</b></button>
        </section>

        <section className="section-head"><h2>Este mes</h2><span>{month}</span></section>
        <div className="metrics">
          <article><span>Ingresos</span><strong className="positive">{money(income)}</strong></article>
          <article><span>Gastos fijos</span><strong>{money(fixed)}</strong></article>
          <article><span>Variables</span><strong>{money(variable)}</strong></article>
          <article><span>Ahorro disponible</span><strong>{money(available)}</strong></article>
        </div>

        <section className="insight-card">
          <div className="insight-icon"><TrendingUp size={20}/></div>
          <div><b>Primer análisis inteligente</b><p>{transactions.length < 3 ? 'Aún hay pocos datos para comparar hábitos. Sigue registrando movimientos para obtener recomendaciones reales.' : 'CASA está calculando recomendaciones basadas únicamente en tus movimientos registrados.'}</p></div>
        </section>

        {categoryTotals.length > 0 && <section className="category-card"><h2>Gastos por categoría</h2>{categoryTotals.map(item => {
          const width = variable ? Math.max(5, Math.round(item.amountCents / variable * 100)) : 0
          return <div className="category-row" key={item.category}><div><span>{item.category}</span><b>{money(item.amountCents)}</b></div><div className="bar"><i style={{width: `${width}%`}} /></div></div>
        })}</section>}
      </>}

      {tab === 'movimientos' && <>
        <button className="primary full" onClick={() => setModal('expense')}><Plus size={18}/> Registrar gasto</button>
        <section className="transaction-list">
          {[...monthTransactions].reverse().map(t => <article key={t.id}><span className={t.type === 'income' ? 'tx-icon income' : 'tx-icon expense'}>{t.type === 'income' ? <TrendingUp size={18}/> : <ReceiptText size={18}/>}</span><div><b>{t.description}</b><small>{t.category} · {t.date}</small></div><strong className={t.type === 'income' ? 'positive' : ''}>{t.type === 'income' ? '+' : '-'}{money(t.amountCents)}</strong></article>)}
          {monthTransactions.length === 0 && <div className="empty">Todavía no hay movimientos este mes.</div>}
        </section>
      </>}

      {tab === 'presupuesto' && <>
        <section className="budget-hero"><span>Presupuesto disponible</span><strong>{money(available)}</strong></section>
        {categories.map(category => {
          const spent = categoryTotals.find(x => x.category === category)?.amountCents ?? 0
          return <article className="budget-row" key={category}><div><b>{category}</b><span>{money(spent)} gastado</span></div><i><b style={{width: `${spent ? Math.min(100, spent / Math.max(available, 1) * 100) : 0}%`}} /></i></article>
        })}
      </>}

      {tab === 'ajustes' && <>
        <section className="settings-card"><h2>Datos privados</h2><p>Los registros se guardan únicamente en este dispositivo mediante IndexedDB.</p><button className="secondary full" onClick={async () => {
          const data = await db.transactions.toArray()
          const blob = new Blob([JSON.stringify({ app: 'CASA', version: 1, exportedAt: new Date().toISOString(), data }, null, 2)], {type: 'application/json'})
          const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `CASA-backup-${month}.json`; a.click(); URL.revokeObjectURL(url)
        }}>Exportar copia de seguridad</button></section>
        <section className="settings-card"><h2>Privacidad</h2><p>Sin cuentas externas, publicidad o envío automático de datos financieros.</p></section>
      </>}
    </main>

    <nav>
      <button className={tab === 'inicio' ? 'active' : ''} onClick={() => setTab('inicio')}><Home size={21}/><span>Inicio</span></button>
      <button className={tab === 'movimientos' ? 'active' : ''} onClick={() => setTab('movimientos')}><ReceiptText size={21}/><span>Movimientos</span></button>
      <button className={tab === 'presupuesto' ? 'active' : ''} onClick={() => setTab('presupuesto')}><TrendingUp size={21}/><span>Presupuesto</span></button>
      <button className={tab === 'ajustes' ? 'active' : ''} onClick={() => setTab('ajustes')}><Settings size={21}/><span>Ajustes</span></button>
    </nav>

    {modal && <TransactionModal type={modal} onClose={() => setModal(null)} onSaved={(text) => {setMessage(text); setTimeout(() => setMessage(''), 2500)}} />}
    {message && <div className="toast">{message}</div>}
  </div>
}

function TransactionModal({ type, onClose, onSaved }: { type: 'income' | 'expense' | 'fixed', onClose: () => void, onSaved: (text: string) => void }) {
  const [description, setDescription] = useState(type === 'income' ? 'Nómina' : '')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState(type === 'income' ? 'Salario' : type === 'fixed' ? 'Hogar' : 'Alimentación')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [frequency, setFrequency] = useState<Frequency>('monthly')

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const cents = toCents(Number(amount.replace(',', '.')))
    if (!Number.isFinite(cents) || cents <= 0) return
    const transaction: Transaction = { type: type === 'income' ? 'income' : 'expense', amountCents: cents, description: description.trim() || (type === 'income' ? 'Ingreso' : 'Gasto'), category, date, recurring: type === 'fixed', frequency: type === 'fixed' ? frequency : undefined, createdAt: Date.now() }
    await db.transactions.add(transaction)
    onSaved(type === 'income' ? 'Ingreso registrado' : type === 'fixed' ? 'Recibo fijo registrado' : 'Gasto registrado')
    onClose()
  }

  return <div className="overlay" role="dialog" aria-modal="true"><form className="modal" onSubmit={submit}>
    <div className="modal-head"><h2>{type === 'income' ? 'Añadir ingreso' : type === 'fixed' ? 'Añadir gasto fijo' : 'Añadir gasto'}</h2><button type="button" onClick={onClose}>×</button></div>
    <label>Importe<div className="amount-input"><Euro size={19}/><input value={amount} onChange={e => setAmount(e.target.value)} inputMode="decimal" placeholder="0,00" required /></div></label>
    <label>Concepto<input value={description} onChange={e => setDescription(e.target.value)} placeholder="Ej. Compra semanal" /></label>
    <label>Categoría<select value={category} onChange={e => setCategory(e.target.value)}>{(type === 'income' ? ['Salario', 'Otros ingresos'] : type === 'fixed' ? ['Hogar', 'Electricidad', 'Gas', 'Agua', 'Internet', 'Seguros', 'Suscripciones', 'Préstamos', 'Otros'] : categories).map(c => <option key={c}>{c}</option>)}</select></label>
    <label>Fecha<input type="date" value={date} onChange={e => setDate(e.target.value)} required /></label>
    {type === 'fixed' && <label>Frecuencia<select value={frequency} onChange={e => setFrequency(e.target.value as Frequency)}><option value="monthly">Mensual</option><option value="quarterly">Trimestral</option><option value="yearly">Anual</option></select></label>}
    <button className="primary full" type="submit">Guardar</button>
  </form></div>
}
