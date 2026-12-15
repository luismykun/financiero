import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  Download,
  Droplets,
  FileText,
  Flame,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  Upload,
  Wrench,
  Zap
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts'
import { db } from '../db/database'
import {
  analyzeInventory,
  analyzeMaintenance,
  analyzePellets,
  analyzeUtilities
} from '../engine/householdEngine'
import { formatMoney, fromCents, parseAmountToCents } from '../engine/money'
import {
  getDeviceLabel,
  getOperationLabel,
  getUtilityLabel
} from '../i18n/translations'
import type {
  DeviceType,
  DocumentRecord,
  DocumentRelationType,
  InventoryItem,
  Language,
  MaintenanceItem,
  MaintenanceLog,
  MaintenanceOperationType,
  PelletPurchase,
  PelletUsage,
  ShoppingItem,
  UtilityRecord,
  UtilityType
} from '../types/models'
import { ShoppingKitchenSection } from './ShoppingKitchenSection'
import { BillForecastCard } from './BillForecastCard'
import { cleanBillTextForAi, extractPdfText, parseBillText, type ParsedBill } from '../engine/billPdf'
import { extractBillWithAi, loadAiConfig } from '../services/aiCategorizer'

export type HouseSection =
  | 'shopping'
  | 'utilities'
  | 'pellets'
  | 'inventory'
  | 'maintenance'
  | 'documents'

interface HouseTabProps {
  lang: Language
  initialSection?: HouseSection
  foodBudgetRemainingCents: number
  foodBudgetTotalCents: number
  shoppingList: ShoppingItem[]
  utilities: UtilityRecord[]
  pelletPurchases: PelletPurchase[]
  pelletUsages: PelletUsage[]
  inventory: InventoryItem[]
  maintenanceItems: MaintenanceItem[]
  maintenanceLogs: MaintenanceLog[]
  documents: DocumentRecord[]
  onToast: (msg: string) => void
}

export function HouseTab({
  lang,
  initialSection = 'shopping',
  foodBudgetRemainingCents,
  foodBudgetTotalCents,
  shoppingList,
  utilities,
  pelletPurchases,
  pelletUsages,
  inventory,
  maintenanceItems,
  maintenanceLogs,
  documents,
  onToast
}: HouseTabProps) {
  const isIt = lang === 'it'
  const [section, setSection] = useState<HouseSection>(initialSection)
  const today = new Date().toISOString().slice(0, 10)
  const currentSeason = `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`

  // ---- F. Utilities state ----
  const [uType, setUType] = useState<UtilityType>('electricity')
  const [uStart, setUStart] = useState(today.slice(0, 8) + '01')
  const [uEnd, setUEnd] = useState(today)
  const [uPrev, setUPrev] = useState('')
  const [uCurr, setUCurr] = useState('')
  const [uCons, setUCons] = useState('')
  const [uUnitPrice, setUUnitPrice] = useState('')
  const [uFixed, setUFixed] = useState('')
  const [uTotal, setUTotal] = useState('')
  const [uProvider, setUProvider] = useState('')
  const [uDue, setUDue] = useState('')
  const [uOneOff, setUOneOff] = useState('')
  const [uEstimated, setUEstimated] = useState(false)

  const utilityStats = useMemo(() => analyzeUtilities(utilities), [utilities])

  const [billPdfBusy, setBillPdfBusy] = useState(false)
  const [billPdfMsg, setBillPdfMsg] = useState('')

  function applyParsedBill(b: ParsedBill) {
    if (b.utilityType !== 'other') setUType(b.utilityType)
    if (b.provider) setUProvider(b.provider)
    if (b.periodStart) setUStart(b.periodStart)
    if (b.periodEnd) setUEnd(b.periodEnd)
    if (b.dueDate) setUDue(b.dueDate)
    if (b.consumption != null) setUCons(String(b.consumption).replace('.', ','))
    if (b.totalCents != null) setUTotal((b.totalCents / 100).toFixed(2).replace('.', ','))
    if (b.oneOffCents != null) setUOneOff((b.oneOffCents / 100).toFixed(2).replace('.', ','))
    setUEstimated(Boolean(b.estimated))
  }

  async function onBillPdf(file: File) {
    setBillPdfBusy(true)
    setBillPdfMsg('')
    try {
      const text = await extractPdfText(file)
      let parsed = parseBillText(text)
      if (parsed.confidence < 3 || parsed.totalCents == null) {
        const config = loadAiConfig()
        if (config.apiKey) {
          const ai = await extractBillWithAi(config, cleanBillTextForAi(text))
          parsed = {
            utilityType: (['electricity','gas','water','internet','other'].includes(ai.utilityType ?? '')
              ? ai.utilityType : parsed.utilityType) as UtilityType,
            provider: ai.provider ?? parsed.provider,
            periodStart: ai.periodStart ?? parsed.periodStart,
            periodEnd: ai.periodEnd ?? parsed.periodEnd,
            dueDate: ai.dueDate ?? parsed.dueDate,
            consumption: ai.consumption ?? parsed.consumption,
            totalCents: ai.totalEuros != null ? Math.round(ai.totalEuros * 100) : parsed.totalCents,
            oneOffCents: ai.oneOffEuros != null ? Math.round(ai.oneOffEuros * 100) : parsed.oneOffCents,
            estimated: ai.estimated ?? parsed.estimated,
            confidence: 4
          }
        }
      }
      if (parsed.totalCents == null) {
        setBillPdfMsg(isIt
          ? 'Non ho riconosciuto questa bolletta. Compila i campi a mano qui sotto.'
          : 'No reconocí esta factura. Completa los campos a mano aquí abajo.')
        return
      }
      applyParsedBill(parsed)
      setBillPdfMsg(isIt
        ? 'Bolletta letta: controlla i campi e premi Salva. Il PDF resta sul tuo telefono.'
        : 'Factura leída: revisa los campos y pulsa Guardar. El PDF se queda en tu teléfono.')
    } catch {
      setBillPdfMsg(isIt
        ? 'Non sono riuscito a leggere il PDF. Compila i campi a mano.'
        : 'No pude leer el PDF. Completa los campos a mano.')
    } finally {
      setBillPdfBusy(false)
    }
  }


  async function addUtility(e: React.FormEvent) {
    e.preventDefault()
    const prevNum = uPrev ? Number(uPrev.replace(',', '.')) : undefined
    const currNum = uCurr ? Number(uCurr.replace(',', '.')) : undefined
    const consumption = uCons
      ? Number(uCons.replace(',', '.'))
      : prevNum != null && currNum != null && currNum >= prevNum
        ? Math.round((currNum - prevNum) * 100) / 100
        : 0
    const unitPriceCents = parseAmountToCents(uUnitPrice)
    const fixedChargeCents = parseAmountToCents(uFixed)
    const computedTotal = Math.round(consumption * unitPriceCents) + fixedChargeCents
    const totalCents = uTotal ? parseAmountToCents(uTotal) : computedTotal
    if (totalCents <= 0 && consumption <= 0) return

    await db.utilities.add({
      utilityType: uType,
      periodStart: uStart,
      periodEnd: uEnd,
      meterPrev: prevNum,
      meterCurr: currNum,
      consumption,
      unit: uType === 'electricity' ? 'kWh' : 'm3',
      unitPriceCents,
      fixedChargeCents,
      totalCents,
      oneOffCents: uOneOff ? parseAmountToCents(uOneOff) : undefined,
      dueDate: uDue || undefined,
      estimated: uEstimated || undefined,
      provider: uProvider.trim() || undefined,
      createdAt: Date.now()
    })
    setUPrev('')
    setUCurr('')
    setUCons('')
    setUTotal('')
    setUDue('')
    setUOneOff('')
    setUEstimated(false)
    onToast(isIt ? 'Lettura/bolletta registrata' : 'Lectura/factura registrada')
  }

  // ---- G. Heating & Pellets state ----
  const [pDate, setPDate] = useState(today)
  const [pBags, setPBags] = useState('20')
  const [pWeight, setPWeight] = useState('15')
  const [pPriceBag, setPPriceBag] = useState('5,00')
  const [pBrand, setPBrand] = useState('')
  const [pSeason, setPSeason] = useState(currentSeason)

  const [usageDate, setUsageDate] = useState(today)
  const [usageBags, setUsageBags] = useState('1')
  const [usageNotes, setUsageNotes] = useState('')

  const pelletAnalysis = useMemo(
    () => analyzePellets(pelletPurchases, pelletUsages),
    [pelletPurchases, pelletUsages]
  )

  async function addPelletPurchase(e: React.FormEvent) {
    e.preventDefault()
    const bags = Math.max(1, Number(pBags) || 0)
    const bagWeightKg = Math.max(1, Number(pWeight.replace(',', '.')) || 15)
    const pricePerBagCents = parseAmountToCents(pPriceBag)
    if (bags <= 0 || pricePerBagCents <= 0) return
    await db.pelletPurchases.add({
      date: pDate,
      bags,
      bagWeightKg,
      totalKg: Math.round(bags * bagWeightKg * 10) / 10,
      pricePerBagCents,
      totalCents: bags * pricePerBagCents,
      brand: pBrand.trim() || undefined,
      season: pSeason.trim() || currentSeason,
      createdAt: Date.now()
    })
    onToast(isIt ? 'Acquisto pellet registrato' : 'Compra de pellets registrada')
  }

  async function addPelletUsage(e: React.FormEvent) {
    e.preventDefault()
    const bagsUsed = Math.max(0.25, Number(usageBags.replace(',', '.')) || 0)
    if (bagsUsed <= 0) return
    const avgBagWeight = pelletPurchases[0]?.bagWeightKg || 15
    await db.pelletUsages.add({
      date: usageDate,
      bagsUsed,
      kgUsed: Math.round(bagsUsed * avgBagWeight * 10) / 10,
      season: pSeason.trim() || currentSeason,
      notes: usageNotes.trim() || undefined,
      createdAt: Date.now()
    })
    setUsageNotes('')
    onToast(isIt ? 'Consumo pellet registrato' : 'Consumo de pellets registrado')
  }

  // ---- H. Inventory state ----
  const [invName, setInvName] = useState('')
  const [invQty, setInvQty] = useState('1')
  const [invUnit, setInvUnit] = useState('uds')
  const [invPrice, setInvPrice] = useState('')
  const [invLoc, setInvLoc] = useState('Despensa')
  const [invMin, setInvMin] = useState('1')

  const invAnalysis = useMemo(() => analyzeInventory(inventory), [inventory])

  async function addInventoryItem(e: React.FormEvent) {
    e.preventDefault()
    if (!invName.trim()) return
    const qty = Math.max(0, Number(invQty.replace(',', '.')) || 0)
    const priceCents = parseAmountToCents(invPrice)
    const minStock = Math.max(0, Number(invMin.replace(',', '.')) || 0)
    await db.inventory.add({
      name: invName.trim(),
      quantity: qty,
      unit: invUnit.trim() || 'uds',
      purchasePriceCents: priceCents,
      location: invLoc.trim() || 'Hogar',
      minStock,
      lastPurchasedDate: today,
      history: [{ date: today, quantity: qty, unitPriceCents: priceCents }],
      createdAt: Date.now()
    })
    setInvName('')
    setInvPrice('')
    onToast(isIt ? 'Prodotto aggiunto in dispensa' : 'Producto añadido a despensa')
  }

  async function adjustInventory(item: InventoryItem, delta: number) {
    if (item.id == null) return
    const next = Math.max(0, Math.round((item.quantity + delta) * 10) / 10)
    const nextHistory =
      delta > 0
        ? [
            ...item.history,
            { date: today, quantity: delta, unitPriceCents: item.purchasePriceCents }
          ]
        : item.history
    await db.inventory.update(item.id, {
      quantity: next,
      lastPurchasedDate: delta > 0 ? today : item.lastPurchasedDate,
      history: nextHistory
    })
  }

  // ---- I. Maintenance state ----
  const [mName, setMName] = useState('')
  const [mBrand, setMBrand] = useState('')
  const [mDeviceType, setMDeviceType] = useState<DeviceType>('ravelli_stove')
  const [mPurchase, setMPurchase] = useState('')
  const [mWarranty, setMWarranty] = useState('')
  const [mNextService, setMNextService] = useState('')

  const [logItemId, setLogItemId] = useState<string>('')
  const [logOpType, setLogOpType] = useState<MaintenanceOperationType>('maintenance')
  const [logDesc, setLogDesc] = useState('')
  const [logCost, setLogCost] = useState('')
  const [logDate, setLogDate] = useState(today)

  const maintAnalysis = useMemo(
    () => analyzeMaintenance(maintenanceItems, maintenanceLogs),
    [maintenanceItems, maintenanceLogs]
  )

  async function addMaintenanceItem(e: React.FormEvent) {
    e.preventDefault()
    if (!mName.trim()) return
    await db.maintenanceItems.add({
      name: mName.trim(),
      brandModel: mBrand.trim() || getDeviceLabel(mDeviceType, lang),
      deviceType: mDeviceType,
      purchaseDate: mPurchase || undefined,
      warrantyUntil: mWarranty || undefined,
      nextServiceDate: mNextService || undefined,
      createdAt: Date.now()
    })
    setMName('')
    setMBrand('')
    onToast(isIt ? 'Apparecchio registrato' : 'Equipo registrado')
  }

  async function addMaintenanceLog(e: React.FormEvent) {
    e.preventDefault()
    const itemId = Number(logItemId || maintenanceItems[0]?.id)
    if (!itemId || !logDesc.trim()) return
    const costCents = parseAmountToCents(logCost)
    await db.maintenanceLogs.add({
      itemId,
      date: logDate,
      operationType: logOpType,
      description: logDesc.trim(),
      costCents,
      createdAt: Date.now()
    })
    await db.maintenanceItems.update(itemId, { lastServiceDate: logDate })
    setLogDesc('')
    setLogCost('')
    onToast(isIt ? 'Intervento registrato' : 'Operación registrada')
  }

  // ---- J. Documents state ----
  const [docTitle, setDocTitle] = useState('')
  const [docRelType, setDocRelType] = useState<DocumentRelationType>('utility')
  const [docTags, setDocTags] = useState('')
  const [docSearch, setDocSearch] = useState('')
  const [docFilterType, setDocFilterType] = useState<'all' | DocumentRelationType>('all')

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 8 * 1024 * 1024) {
      onToast(isIt ? 'File troppo grande (max 8 MB)' : 'Archivo demasiado grande (máx. 8 MB)')
      return
    }
    const reader = new FileReader()
    reader.onload = async () => {
      const dataBase64 = String(reader.result || '')
      await db.documents.add({
        title: docTitle.trim() || file.name,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        dataBase64,
        relatedType: docRelType,
        tags: docTags
          .split(',')
          .map(s => s.trim())
          .filter(Boolean),
        uploadedAt: Date.now()
      })
      setDocTitle('')
      setDocTags('')
      onToast(isIt ? 'Documento salvato localmente' : 'Documento guardado localmente')
    }
    reader.readAsDataURL(file)
    e.target.value = ''
  }

  const filteredDocs = documents.filter(d => {
    if (docFilterType !== 'all' && d.relatedType !== docFilterType) return false
    if (!docSearch.trim()) return true
    const q = docSearch.toLowerCase()
    return (
      d.title.toLowerCase().includes(q) ||
      d.fileName.toLowerCase().includes(q) ||
      d.tags.some(t => t.toLowerCase().includes(q))
    )
  })

  const utilityChartData = utilities
    .filter(u => u.utilityType === uType)
    .sort((a, b) => a.periodEnd.localeCompare(b.periodEnd))
    .map(u => ({
      period: u.periodEnd.slice(0, 7),
      total: fromCents(u.totalCents),
      consumption: u.consumption
    }))

  return (
    <div className="stack">
      <div className="pill-scroll">
        <button
          className={section === 'shopping' ? 'chip active' : 'chip'}
          onClick={() => setSection('shopping')}
        >
          <ShoppingBag size={14} /> {isIt ? 'Lista Spesa & Menù' : 'Compra & Menú'}
        </button>
        <button
          className={section === 'inventory' ? 'chip active' : 'chip'}
          onClick={() => setSection('inventory')}
        >
          <Package size={14} /> {isIt ? 'Dispensa' : 'Despensa'}
        </button>
        <button
          className={section === 'utilities' ? 'chip active' : 'chip'}
          onClick={() => setSection('utilities')}
        >
          <Zap size={14} /> {isIt ? 'Utenze' : 'Suministros'}
        </button>
        <button
          className={section === 'pellets' ? 'chip active' : 'chip'}
          onClick={() => setSection('pellets')}
        >
          <Flame size={14} /> {isIt ? 'Pellet & Ravelli' : 'Pellets & Calef.'}
        </button>
        <button
          className={section === 'maintenance' ? 'chip active' : 'chip'}
          onClick={() => setSection('maintenance')}
        >
          <Wrench size={14} /> {isIt ? 'Manutenzione' : 'Mantenimiento'}
        </button>
        <button
          className={section === 'documents' ? 'chip active' : 'chip'}
          onClick={() => setSection('documents')}
        >
          <FileText size={14} /> {isIt ? 'Documenti' : 'Facturas'}
        </button>
      </div>

      {/* ================= SHOPPING & MEALS (AI-READY) ================= */}
      {section === 'shopping' && (
        <ShoppingKitchenSection
          lang={lang}
          foodBudgetRemainingCents={foodBudgetRemainingCents}
          foodBudgetTotalCents={foodBudgetTotalCents}
          inventory={inventory}
          shoppingList={shoppingList}
          onToast={onToast}
        />
      )}

      {/* ================= F. ELECTRICITY, GAS AND WATER ================= */}
      {section === 'utilities' && (
        <>
          <BillForecastCard lang={lang} utilities={utilities} />
          <div className="three-col">
            {(['electricity', 'gas', 'water'] as UtilityType[]).map(type => {
              const st = utilityStats[type]
              return (
                <article
                  key={type}
                  className={`mini-stat-card ${uType === type ? 'selected' : ''}`}
                  onClick={() => setUType(type)}
                >
                  <div className="mini-stat-head">
                    {type === 'electricity' && <Zap size={15} />}
                    {type === 'gas' && <Flame size={15} />}
                    {type === 'water' && <Droplets size={15} />}
                    <span>{getUtilityLabel(type, lang)}</span>
                  </div>
                  <strong>{formatMoney(st.estimatedMonthlyCents, lang)}/mes</strong>
                  <small>
                    ~{formatMoney(st.estimatedAnnualCents, lang)}/{isIt ? 'anno' : 'año'}
                  </small>
                  {st.changePercentVsPrev != null && (
                    <small className={st.changePercentVsPrev > 10 ? 'negative' : 'positive'}>
                      {st.changePercentVsPrev > 0 ? '+' : ''}
                      {st.changePercentVsPrev}% vs ant.
                    </small>
                  )}
                </article>
              )
            })}
          </div>

          {utilityChartData.length > 0 && (
            <section className="card">
              <div className="card-head">
                <h2>
                  {getUtilityLabel(uType, lang)} —{' '}
                  {isIt ? 'Andamento bollette (€)' : 'Evolución facturas (€)'}
                </h2>
              </div>
              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart
                    data={utilityChartData}
                    margin={{ top: 8, right: 8, left: -14, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="period" tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                    <Tooltip formatter={(v: unknown) => `€${Number(v).toFixed(2)}`} />
                    <Bar dataKey="total" fill="#10b981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          <section className="card">
            <h2>{isIt ? 'Registra lettura o bolletta' : 'Registrar lectura o factura'}</h2>
            <label className="primary full" style={{ textAlign: 'center', cursor: 'pointer' }}>
              <Upload size={16} />{' '}
              {billPdfBusy
                ? isIt ? 'Leggo la bolletta…' : 'Leyendo la factura…'
                : isIt ? 'Carica PDF bolletta' : 'Subir PDF de la factura'}
              <input
                type="file"
                accept="application/pdf"
                hidden
                disabled={billPdfBusy}
                onChange={e => {
                  const f = e.target.files?.[0]
                  if (f) void onBillPdf(f)
                  e.target.value = ''
                }}
              />
            </label>
            {billPdfMsg && <p className="muted">{billPdfMsg}</p>}
            <form className="stack-sm" onSubmit={addUtility}>
              <div className="two-col">
                <label>
                  {isIt ? 'Utenza' : 'Suministro'}
                  <select value={uType} onChange={e => setUType(e.target.value as UtilityType)}>
                    <option value="electricity">{getUtilityLabel('electricity', lang)}</option>
                    <option value="gas">{getUtilityLabel('gas', lang)}</option>
                    <option value="water">{getUtilityLabel('water', lang)}</option>
                    <option value="internet">{getUtilityLabel('internet', lang)}</option>
                    <option value="other">{getUtilityLabel('other', lang)}</option>
                  </select>
                </label>
                <label>
                  {isIt ? 'Fornitore' : 'Compañía'}
                  <input
                    value={uProvider}
                    onChange={e => setUProvider(e.target.value)}
                    placeholder="Enel / Iberdrola"
                  />
                </label>
              </div>
              <div className="two-col">
                <label>
                  {isIt ? 'Inizio periodo' : 'Inicio periodo'}
                  <input
                    type="date"
                    value={uStart}
                    onChange={e => setUStart(e.target.value)}
                    required
                  />
                </label>
                <label>
                  {isIt ? 'Fine periodo' : 'Fin periodo'}
                  <input
                    type="date"
                    value={uEnd}
                    onChange={e => setUEnd(e.target.value)}
                    required
                  />
                </label>
              </div>
              <div className="three-col">
                <label>
                  {isIt ? 'Contatore prec.' : 'Lectura ant.'}
                  <input
                    value={uPrev}
                    onChange={e => setUPrev(e.target.value)}
                    inputMode="decimal"
                    placeholder="0"
                  />
                </label>
                <label>
                  {isIt ? 'Contatore att.' : 'Lectura act.'}
                  <input
                    value={uCurr}
                    onChange={e => setUCurr(e.target.value)}
                    inputMode="decimal"
                    placeholder="0"
                  />
                </label>
                <label>
                  {isIt ? 'Consumo' : 'Consumo'} ({uType === 'electricity' ? 'kWh' : 'm³'})
                  <input
                    value={uCons}
                    onChange={e => setUCons(e.target.value)}
                    inputMode="decimal"
                    placeholder="auto"
                  />
                </label>
              </div>
              <div className="three-col">
                <label>
                  {isIt ? 'Prezzo/unità (€)' : 'Precio/ud (€)'}
                  <input
                    value={uUnitPrice}
                    onChange={e => setUUnitPrice(e.target.value)}
                    inputMode="decimal"
                    placeholder="0,18"
                  />
                </label>
                <label>
                  {isIt ? 'Quota fissa (€)' : 'Término fijo (€)'}
                  <input
                    value={uFixed}
                    onChange={e => setUFixed(e.target.value)}
                    inputMode="decimal"
                    placeholder="18,00"
                  />
                </label>
                <label>
                  {isIt ? 'Totale (€)' : 'Total (€)'}
                  <input
                    value={uTotal}
                    onChange={e => setUTotal(e.target.value)}
                    inputMode="decimal"
                    placeholder="auto"
                  />
                </label>
              </div>
              <div className="three-col">
                <label>
                  {isIt ? 'Scadenza/addebito' : 'Vencimiento/cargo'}
                  <input type="date" value={uDue} onChange={e => setUDue(e.target.value)} />
                </label>
                <label>
                  {isIt ? 'Costi una tantum (€)' : 'Costes únicos (€)'}
                  <input
                    value={uOneOff}
                    onChange={e => setUOneOff(e.target.value)}
                    inputMode="decimal"
                    placeholder="attivazione, deposito…"
                  />
                </label>
                <label>
                  {isIt ? 'Consumo stimato' : 'Consumo estimado'}
                  <input
                    type="checkbox"
                    checked={uEstimated}
                    onChange={e => setUEstimated(e.target.checked)}
                  />
                </label>
              </div>
              <button className="primary full" type="submit">
                <Plus size={16} /> {isIt ? 'Salva bolletta' : 'Guardar factura'}
              </button>
            </form>
          </section>

          <section className="list-stack">
            {utilities
              .slice()
              .sort((a, b) => b.periodEnd.localeCompare(a.periodEnd))
              .map(u => (
                <article className="tx-card" key={u.id}>
                  <span className="emoji-avatar">
                    {u.utilityType === 'electricity'
                      ? '💡'
                      : u.utilityType === 'gas'
                        ? '🔥'
                        : u.utilityType === 'water'
                          ? '💧'
                          : u.utilityType === 'internet'
                            ? '🌐'
                            : '🧾'}
                  </span>
                  <div className="tx-main">
                    <b>
                      {getUtilityLabel(u.utilityType, lang)} {u.provider ? `· ${u.provider}` : ''}
                    </b>
                    <small>
                      {u.periodStart} → {u.periodEnd} · {u.consumption} {u.unit}
                    </small>
                  </div>
                  <div className="tx-right">
                    <strong>{formatMoney(u.totalCents, lang)}</strong>
                    <button
                      className="mini-btn danger"
                      onClick={() => u.id != null && void db.utilities.delete(u.id)}
                      aria-label="Eliminar"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </article>
              ))}
          </section>
        </>
      )}

      {/* ================= G. HEATING AND PELLETS ================= */}
      {section === 'pellets' && (
        <>
          <div className="bento-grid">
            <article className="bento-tile">
              <span className="metric-title">{isIt ? 'Stock pellet' : 'Stock pellets'}</span>
              <strong>{pelletAnalysis.remainingStockKg} kg</strong>
              <small>
                {pelletAnalysis.estimatedDaysOfStock != null
                  ? `~${pelletAnalysis.estimatedDaysOfStock} ${isIt ? 'giorni rimasti' : 'días de autonomía'}`
                  : isIt
                    ? 'Registra consumi'
                    : 'Registra consumos'}
              </small>
            </article>
            <article className="bento-tile">
              <span className="metric-title">{isIt ? 'Costo medio / kg' : 'Coste medio / kg'}</span>
              <strong>{formatMoney(pelletAnalysis.costPerKgCents, lang)}/kg</strong>
              <small>
                {pelletAnalysis.totalPurchasedBags} {isIt ? 'sacchi' : 'sacos'}
              </small>
            </article>
            <article className="bento-tile">
              <span className="metric-title">{isIt ? 'Consumo medio' : 'Consumo medio'}</span>
              <strong>{pelletAnalysis.avgDailyKg} kg/día</strong>
              <small>~{pelletAnalysis.avgMonthlyKg} kg/mes</small>
            </article>
            <article className="bento-tile">
              <span className="metric-title">Ravelli / Ferroli</span>
              <strong>{formatMoney(maintAnalysis.heatingMaintenanceCostCents, lang)}</strong>
              <small>
                Pellet: {formatMoney(pelletAnalysis.totalSpentCents, lang)}
              </small>
            </article>
          </div>

          {pelletAnalysis.bySeason.length > 0 && (
            <section className="card">
              <h2>
                {isIt
                  ? 'Confronto stagioni riscaldamento'
                  : 'Comparativa por temporada de calefacción'}
              </h2>
              <div className="list-stack" style={{ marginTop: 10 }}>
                {pelletAnalysis.bySeason.map(s => (
                  <div className="season-row" key={s.season}>
                    <div>
                      <b>
                        {isIt ? 'Stagione' : 'Temporada'} {s.season}
                      </b>
                      <small>
                        {s.purchasedBags} {isIt ? 'sacchi' : 'sacos'} · {s.purchasedKg} kg (
                        {s.usedKg} kg {isIt ? 'usati' : 'usados'})
                      </small>
                    </div>
                    <div className="season-right">
                      <strong>{formatMoney(s.totalSpentCents, lang)}</strong>
                      <small>{formatMoney(s.costPerKgCents, lang)}/kg</small>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="card">
            <h2>{isIt ? 'Acquisto pellet' : 'Registrar compra de pellets'}</h2>
            <form className="stack-sm" onSubmit={addPelletPurchase}>
              <div className="three-col">
                <label>
                  {isIt ? 'Sacchi' : 'Sacos'}
                  <input
                    type="number"
                    min={1}
                    value={pBags}
                    onChange={e => setPBags(e.target.value)}
                    required
                  />
                </label>
                <label>
                  {isIt ? 'Peso (kg)' : 'Peso (kg)'}
                  <input
                    value={pWeight}
                    onChange={e => setPWeight(e.target.value)}
                    inputMode="decimal"
                    required
                  />
                </label>
                <label>
                  {isIt ? 'Prezzo/sacco €' : 'Precio/saco €'}
                  <input
                    value={pPriceBag}
                    onChange={e => setPPriceBag(e.target.value)}
                    inputMode="decimal"
                    required
                  />
                </label>
              </div>
              <div className="three-col">
                <label>
                  {isIt ? 'Data' : 'Fecha'}
                  <input
                    type="date"
                    value={pDate}
                    onChange={e => setPDate(e.target.value)}
                    required
                  />
                </label>
                <label>
                  {isIt ? 'Stagione' : 'Temporada'}
                  <input value={pSeason} onChange={e => setPSeason(e.target.value)} />
                </label>
                <label>
                  {isIt ? 'Marca' : 'Marca'}
                  <input
                    value={pBrand}
                    onChange={e => setPBrand(e.target.value)}
                    placeholder="ENplus A1"
                  />
                </label>
              </div>
              <button className="primary full" type="submit">
                <Plus size={16} /> {isIt ? 'Salva acquisto' : 'Guardar compra'}
              </button>
            </form>
          </section>

          <section className="card">
            <h2>{isIt ? 'Consumo pellet' : 'Registrar consumo de pellets'}</h2>
            <form className="stack-sm" onSubmit={addPelletUsage}>
              <div className="three-col">
                <label>
                  {isIt ? 'Data' : 'Fecha'}
                  <input
                    type="date"
                    value={usageDate}
                    onChange={e => setUsageDate(e.target.value)}
                    required
                  />
                </label>
                <label>
                  {isIt ? 'Sacchi usati' : 'Sacos usados'}
                  <input
                    value={usageBags}
                    onChange={e => setUsageBags(e.target.value)}
                    inputMode="decimal"
                    required
                  />
                </label>
                <label>
                  {isIt ? 'Note' : 'Notas'}
                  <input
                    value={usageNotes}
                    onChange={e => setUsageNotes(e.target.value)}
                    placeholder="Ravelli..."
                  />
                </label>
              </div>
              <button className="secondary full" type="submit">
                <Flame size={15} /> {isIt ? 'Registra consumo' : 'Registrar consumo'}
              </button>
            </form>
          </section>
        </>
      )}

      {/* ================= H. INVENTORY / PANTRY ================= */}
      {section === 'inventory' && (
        <>
          <div className="summary-strip">
            <div>
              <span>{isIt ? 'Prodotti' : 'Productos'}</span>
              <strong>{invAnalysis.totalItems}</strong>
            </div>
            <div>
              <span>{isIt ? 'Scorta bassa' : 'Stock bajo'}</span>
              <strong className={invAnalysis.lowStockItems.length > 0 ? 'negative' : 'positive'}>
                {invAnalysis.lowStockItems.length}
              </strong>
            </div>
            <div>
              <span>{isIt ? 'Riassortimento' : 'Reposición'}</span>
              <strong>{formatMoney(invAnalysis.estimatedReplenishmentCents, lang)}</strong>
            </div>
          </div>

          <section className="card">
            <h2>{isIt ? 'Aggiungi in dispensa' : 'Añadir a despensa / inventario'}</h2>
            <form className="stack-sm" onSubmit={addInventoryItem}>
              <div className="two-col">
                <label>
                  {isIt ? 'Prodotto' : 'Producto'}
                  <input
                    value={invName}
                    onChange={e => setInvName(e.target.value)}
                    placeholder="Ej. Aceite, Pasta, Detergente"
                    required
                  />
                </label>
                <label>
                  {isIt ? 'Posizione' : 'Ubicación'}
                  <input
                    value={invLoc}
                    onChange={e => setInvLoc(e.target.value)}
                    placeholder="Despensa / Lavadero"
                  />
                </label>
              </div>
              <div className="four-col">
                <label>
                  {isIt ? 'Quantità' : 'Cant.'}
                  <input value={invQty} onChange={e => setInvQty(e.target.value)} inputMode="decimal" />
                </label>
                <label>
                  {isIt ? 'Unità' : 'Unidad'}
                  <input value={invUnit} onChange={e => setInvUnit(e.target.value)} />
                </label>
                <label>
                  {isIt ? 'Minimo' : 'Mínimo'}
                  <input value={invMin} onChange={e => setInvMin(e.target.value)} inputMode="decimal" />
                </label>
                <label>
                  {isIt ? 'Prezzo (€)' : 'Precio (€)'}
                  <input
                    value={invPrice}
                    onChange={e => setInvPrice(e.target.value)}
                    inputMode="decimal"
                    placeholder="0,00"
                  />
                </label>
              </div>
              <button className="primary full" type="submit">
                <Plus size={16} /> {isIt ? 'Aggiungi' : 'Añadir producto'}
              </button>
            </form>
          </section>

          <section className="list-stack">
            {inventory.map(item => {
              const isLow = item.quantity <= item.minStock
              return (
                <article className={`tx-card ${isLow ? 'border-warn' : ''}`} key={item.id}>
                  <div className="tx-main">
                    <b>
                      {item.name}
                      {isLow && (
                        <span className="status-tag warn">
                          <AlertTriangle size={11} /> {isIt ? 'Basso' : 'Stock bajo'}
                        </span>
                      )}
                    </b>
                    <small>
                      {item.location} · {formatMoney(item.purchasePriceCents, lang)}/{item.unit} ·
                      Min: {item.minStock}
                    </small>
                  </div>
                  <div className="qty-controls">
                    <button
                      className="mini-btn"
                      onClick={() => void adjustInventory(item, -1)}
                      aria-label="Restar"
                    >
                      <Minus size={14} />
                    </button>
                    <strong>
                      {item.quantity} {item.unit}
                    </strong>
                    <button
                      className="mini-btn success"
                      onClick={() => void adjustInventory(item, 1)}
                      aria-label="Sumar"
                    >
                      <Plus size={14} />
                    </button>
                    <button
                      className="mini-btn danger"
                      onClick={() => item.id != null && void db.inventory.delete(item.id)}
                      aria-label="Eliminar"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </article>
              )
            })}
          </section>
        </>
      )}

      {/* ================= I. MAINTENANCE ================= */}
      {section === 'maintenance' && (
        <>
          <div className="summary-strip">
            <div>
              <span>{isIt ? 'Costo totale' : 'Coste total'}</span>
              <strong>{formatMoney(maintAnalysis.totalCostCents, lang)}</strong>
            </div>
            <div>
              <span>{isIt ? 'Prossime rev.' : 'Revisiones próx.'}</span>
              <strong>{maintAnalysis.upcomingServices.length}</strong>
            </div>
            <div>
              <span>{isIt ? 'Garanzie scad.' : 'Garantías'}</span>
              <strong>{maintAnalysis.expiringWarranties.length}</strong>
            </div>
          </div>

          <section className="card">
            <h2>{isIt ? 'Aggiungi impianto / elettrodomestico' : 'Añadir equipo (Ravelli, Ferroli...)'}</h2>
            <form className="stack-sm" onSubmit={addMaintenanceItem}>
              <div className="two-col">
                <label>
                  {isIt ? 'Tipo' : 'Tipo'}
                  <select
                    value={mDeviceType}
                    onChange={e => setMDeviceType(e.target.value as DeviceType)}
                  >
                    <option value="ravelli_stove">{getDeviceLabel('ravelli_stove', lang)}</option>
                    <option value="ferroli_boiler">{getDeviceLabel('ferroli_boiler', lang)}</option>
                    <option value="appliance">{getDeviceLabel('appliance', lang)}</option>
                    <option value="home">{getDeviceLabel('home', lang)}</option>
                  </select>
                </label>
                <label>
                  {isIt ? 'Nome' : 'Nombre'}
                  <input
                    value={mName}
                    onChange={e => setMName(e.target.value)}
                    placeholder="Estufa Ravelli RV100"
                    required
                  />
                </label>
              </div>
              <div className="two-col">
                <label>
                  {isIt ? 'Modello' : 'Modelo'}
                  <input value={mBrand} onChange={e => setMBrand(e.target.value)} />
                </label>
                <label>
                  {isIt ? 'Data acquisto' : 'Fecha compra'}
                  <input type="date" value={mPurchase} onChange={e => setMPurchase(e.target.value)} />
                </label>
              </div>
              <div className="two-col">
                <label>
                  {isIt ? 'Garanzia fino' : 'Garantía hasta'}
                  <input type="date" value={mWarranty} onChange={e => setMWarranty(e.target.value)} />
                </label>
                <label>
                  {isIt ? 'Prossima rev.' : 'Próxima revisión'}
                  <input
                    type="date"
                    value={mNextService}
                    onChange={e => setMNextService(e.target.value)}
                  />
                </label>
              </div>
              <button className="primary full" type="submit">
                <Plus size={16} /> {isIt ? 'Salva apparecchio' : 'Guardar equipo'}
              </button>
            </form>
          </section>

          {maintenanceItems.length > 0 && (
            <section className="card">
              <h2>{isIt ? 'Registra intervento' : 'Registrar revisión o reparación'}</h2>
              <form className="stack-sm" onSubmit={addMaintenanceLog}>
                <div className="two-col">
                  <label>
                    {isIt ? 'Apparecchio' : 'Equipo'}
                    <select
                      value={logItemId || String(maintenanceItems[0]?.id ?? '')}
                      onChange={e => setLogItemId(e.target.value)}
                    >
                      {maintenanceItems.map(m => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {isIt ? 'Operazione' : 'Operación'}
                    <select
                      value={logOpType}
                      onChange={e => setLogOpType(e.target.value as MaintenanceOperationType)}
                    >
                      <option value="maintenance">{getOperationLabel('maintenance', lang)}</option>
                      <option value="repair">{getOperationLabel('repair', lang)}</option>
                      <option value="cleaning">{getOperationLabel('cleaning', lang)}</option>
                      <option value="inspection">{getOperationLabel('inspection', lang)}</option>
                    </select>
                  </label>
                </div>
                <label>
                  {isIt ? 'Descrizione' : 'Descripción'}
                  <input
                    value={logDesc}
                    onChange={e => setLogDesc(e.target.value)}
                    placeholder="Limpieza anual..."
                    required
                  />
                </label>
                <div className="two-col">
                  <label>
                    {isIt ? 'Data' : 'Fecha'}
                    <input
                      type="date"
                      value={logDate}
                      onChange={e => setLogDate(e.target.value)}
                      required
                    />
                  </label>
                  <label>
                    {isIt ? 'Costo (€)' : 'Coste (€)'}
                    <input
                      value={logCost}
                      onChange={e => setLogCost(e.target.value)}
                      inputMode="decimal"
                      placeholder="0,00"
                    />
                  </label>
                </div>
                <button className="secondary full" type="submit">
                  <Wrench size={15} /> {isIt ? 'Registra' : 'Guardar operación'}
                </button>
              </form>
            </section>
          )}

          <section className="list-stack">
            {maintenanceItems.map(item => {
              const logs = maintenanceLogs.filter(l => l.itemId === item.id)
              const spent = logs.reduce((s, l) => s + l.costCents, 0)
              return (
                <article className="card" key={item.id}>
                  <div className="card-head">
                    <div>
                      <b>{item.name}</b>
                      <small style={{ display: 'block', color: 'var(--muted)' }}>
                        {getDeviceLabel(item.deviceType, lang)} · {item.brandModel}
                      </small>
                    </div>
                    <button
                      className="mini-btn danger"
                      onClick={() => item.id != null && void db.maintenanceItems.delete(item.id)}
                      aria-label="Eliminar"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div className="meta-line">
                    {item.warrantyUntil && (
                      <span>
                        {isIt ? 'Garanzia:' : 'Garantía:'} {item.warrantyUntil}
                      </span>
                    )}
                    {item.nextServiceDate && (
                      <span>
                        {isIt ? 'Prossima:' : 'Próx.:'} {item.nextServiceDate}
                      </span>
                    )}
                    <span>
                      <b>{formatMoney(spent, lang)}</b>
                    </span>
                  </div>
                  {logs.length > 0 && (
                    <div className="sub-logs">
                      {logs.map(l => (
                        <div key={l.id} className="sub-log-row">
                          <span>
                            {l.date} · {l.description}
                          </span>
                          <b>{formatMoney(l.costCents, lang)}</b>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              )
            })}
          </section>
        </>
      )}

      {/* ================= J. DOCUMENTS ================= */}
      {section === 'documents' && (
        <>
          <section className="card">
            <h2>{isIt ? 'Allega fattura o ricevuta' : 'Guardar factura, PDF o ticket'}</h2>
            <div className="stack-sm">
              <div className="two-col">
                <label>
                  {isIt ? 'Titolo' : 'Título'}
                  <input
                    value={docTitle}
                    onChange={e => setDocTitle(e.target.value)}
                    placeholder="Factura luz..."
                  />
                </label>
                <label>
                  {isIt ? 'Tipo' : 'Asociado a'}
                  <select
                    value={docRelType}
                    onChange={e => setDocRelType(e.target.value as DocumentRelationType)}
                  >
                    <option value="utility">{isIt ? 'Bolletta' : 'Suministro'}</option>
                    <option value="transaction">{isIt ? 'Spesa' : 'Ticket compra'}</option>
                    <option value="fixed_expense">{isIt ? 'Mutuo / Fisso' : 'Mutuo / Recibo'}</option>
                    <option value="maintenance">{isIt ? 'Garanzia' : 'Garantía / Mant.'}</option>
                    <option value="pellet">Pellet</option>
                    <option value="general">{isIt ? 'Altro' : 'General'}</option>
                  </select>
                </label>
              </div>
              <label>
                {isIt ? 'Tag' : 'Etiquetas'}
                <input
                  value={docTags}
                  onChange={e => setDocTags(e.target.value)}
                  placeholder="ravelli, luz, 2026"
                />
              </label>
              <label className="upload-btn">
                <Upload size={16} />
                <span>{isIt ? 'Carica PDF o foto' : 'Subir PDF o foto'}</span>
                <input
                  type="file"
                  accept="application/pdf,image/*"
                  onChange={handleFileUpload}
                  hidden
                />
              </label>
            </div>
          </section>

          <div className="filter-bar">
            <div className="search-box">
              <Search size={16} />
              <input
                value={docSearch}
                onChange={e => setDocSearch(e.target.value)}
                placeholder={isIt ? 'Cerca...' : 'Buscar documento...'}
              />
            </div>
            <div className="chip-row">
              {(['all', 'utility', 'transaction', 'maintenance', 'pellet', 'general'] as const).map(
                f => (
                  <button
                    key={f}
                    className={docFilterType === f ? 'chip active' : 'chip'}
                    onClick={() => setDocFilterType(f)}
                  >
                    {f === 'all' ? (isIt ? 'Tutti' : 'Todos') : f}
                  </button>
                )
              )}
            </div>
          </div>

          <section className="list-stack">
            {filteredDocs.map(doc => (
              <article className="tx-card" key={doc.id}>
                <span className="emoji-avatar">📄</span>
                <div className="tx-main">
                  <b>{doc.title}</b>
                  <small>
                    {doc.fileName} · {Math.round(doc.sizeBytes / 1024)} KB
                  </small>
                  {doc.mimeType.startsWith('image/') && (
                    <img src={doc.dataBase64} alt={doc.title} className="doc-thumb" />
                  )}
                </div>
                <div className="row-actions">
                  <a className="mini-btn success" href={doc.dataBase64} download={doc.fileName}>
                    <Download size={14} />
                  </a>
                  <button
                    className="mini-btn danger"
                    onClick={() => doc.id != null && void db.documents.delete(doc.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </article>
            ))}
          </section>
        </>
      )}
    </div>
  )
}
