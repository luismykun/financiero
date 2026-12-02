import { db, DEFAULT_CONFIG, type CasaDB } from '../db/database'
import type { BackupPayload, Transaction } from '../types/models'
import { getPreviousYearMonth, toYearMonth } from './financeEngine'

export async function exportFullBackup(database: CasaDB = db): Promise<BackupPayload> {
  const [
    config,
    transactions,
    fixedExpenses,
    budgetSettings,
    utilities,
    pelletPurchases,
    pelletUsages,
    inventory,
    maintenanceItems,
    maintenanceLogs,
    documents
  ] = await Promise.all([
    database.config.toArray(),
    database.transactions.toArray(),
    database.fixedExpenses.toArray(),
    database.budgetSettings.toArray(),
    database.utilities.toArray(),
    database.pelletPurchases.toArray(),
    database.pelletUsages.toArray(),
    database.inventory.toArray(),
    database.maintenanceItems.toArray(),
    database.maintenanceLogs.toArray(),
    database.documents.toArray()
  ])

  const data = {
    config,
    transactions,
    fixedExpenses,
    budgetSettings,
    utilities,
    pelletPurchases,
    pelletUsages,
    inventory,
    maintenanceItems,
    maintenanceLogs,
    documents
  }

  return {
    app: 'CASA',
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    counts: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length])),
    data
  }
}

export interface BackupValidationResult {
  valid: boolean
  error?: string
  payload?: BackupPayload
}

/**
 * Validates either CASA v2 full backups or legacy v1 transaction-only backups.
 */
export function validateBackupPayload(raw: unknown): BackupValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'El archivo JSON no contiene un objeto válido.' }
  }
  const obj = raw as Record<string, unknown>
  if (obj.app !== 'CASA') {
    return { valid: false, error: 'El archivo no pertenece a CASA (falta app: "CASA").' }
  }

  // Legacy v1 compatibility
  if (obj.version === 1 && Array.isArray(obj.data)) {
    const transactions: Transaction[] = (obj.data as Record<string, unknown>[]).map(item => ({
      type: item.type === 'income' ? 'income' : 'expense',
      amountCents: Math.round(Number(item.amountCents) || 0),
      description: String(item.description || ''),
      category: String(item.category || 'unexpected'),
      date: String(item.date || new Date().toISOString().slice(0, 10)),
      status: 'completed',
      recurring: Boolean(item.recurring),
      createdAt: Number(item.createdAt) || Date.now()
    }))
    return {
      valid: true,
      payload: {
        app: 'CASA',
        schemaVersion: 2,
        exportedAt: String(obj.exportedAt || new Date().toISOString()),
        counts: { transactions: transactions.length },
        data: {
          config: [DEFAULT_CONFIG],
          transactions,
          fixedExpenses: [],
          budgetSettings: [],
          utilities: [],
          pelletPurchases: [],
          pelletUsages: [],
          inventory: [],
          maintenanceItems: [],
          maintenanceLogs: [],
          documents: []
        }
      }
    }
  }

  if (obj.schemaVersion !== 2 || !obj.data || typeof obj.data !== 'object') {
    return { valid: false, error: 'Versión de copia de seguridad no soportada.' }
  }

  const d = obj.data as Record<string, unknown>
  const requiredArrays = [
    'transactions',
    'fixedExpenses',
    'budgetSettings',
    'utilities',
    'pelletPurchases',
    'pelletUsages',
    'inventory',
    'maintenanceItems',
    'maintenanceLogs',
    'documents'
  ]
  for (const key of requiredArrays) {
    if (!Array.isArray(d[key])) {
      return { valid: false, error: `Falta la colección "${key}" en el respaldo.` }
    }
  }

  // Integrity check: verify transaction amounts are integer numbers
  for (const tx of d.transactions as Record<string, unknown>[]) {
    if (typeof tx.amountCents !== 'number' || !Number.isInteger(tx.amountCents) || tx.amountCents < 0) {
      return { valid: false, error: 'Se detectó un importe inválido (no entero en céntimos) en las transacciones.' }
    }
  }

  return { valid: true, payload: obj as unknown as BackupPayload }
}

export async function restoreFullBackup(
  payload: BackupPayload,
  mode: 'replace' | 'merge' = 'replace',
  database: CasaDB = db
): Promise<{ restoredRecords: number }> {
  let count = 0
  await database.transaction(
    'rw',
    [
      database.config,
      database.transactions,
      database.fixedExpenses,
      database.budgetSettings,
      database.utilities,
      database.pelletPurchases,
      database.pelletUsages,
      database.inventory,
      database.maintenanceItems,
      database.maintenanceLogs,
      database.documents
    ],
    async () => {
      if (mode === 'replace') {
        await Promise.all([
          database.config.clear(),
          database.transactions.clear(),
          database.fixedExpenses.clear(),
          database.budgetSettings.clear(),
          database.utilities.clear(),
          database.pelletPurchases.clear(),
          database.pelletUsages.clear(),
          database.inventory.clear(),
          database.maintenanceItems.clear(),
          database.maintenanceLogs.clear(),
          database.documents.clear()
        ])
      }

      const d = payload.data
      if (d.config?.length) {
        await database.config.bulkPut(d.config)
        count += d.config.length
      } else if (mode === 'replace') {
        await database.config.put(DEFAULT_CONFIG)
      }

      if (d.budgetSettings.length) {
        await database.budgetSettings.bulkPut(d.budgetSettings)
        count += d.budgetSettings.length
      }

      if (mode === 'replace') {
        if (d.fixedExpenses.length) await database.fixedExpenses.bulkPut(d.fixedExpenses)
        if (d.transactions.length) await database.transactions.bulkPut(d.transactions)
        if (d.utilities.length) await database.utilities.bulkPut(d.utilities)
        if (d.pelletPurchases.length) await database.pelletPurchases.bulkPut(d.pelletPurchases)
        if (d.pelletUsages.length) await database.pelletUsages.bulkPut(d.pelletUsages)
        if (d.inventory.length) await database.inventory.bulkPut(d.inventory)
        if (d.maintenanceItems.length) await database.maintenanceItems.bulkPut(d.maintenanceItems)
        if (d.maintenanceLogs.length) await database.maintenanceLogs.bulkPut(d.maintenanceLogs)
        if (d.documents.length) await database.documents.bulkPut(d.documents)
      } else {
        // Merge mode strips IDs so existing records are never overwritten
        const stripId = <T extends { id?: number }>(arr: T[]) => arr.map(({ id: _id, ...rest }) => rest)
        if (d.fixedExpenses.length) await database.fixedExpenses.bulkAdd(stripId(d.fixedExpenses))
        if (d.transactions.length) await database.transactions.bulkAdd(stripId(d.transactions))
        if (d.utilities.length) await database.utilities.bulkAdd(stripId(d.utilities))
        if (d.pelletPurchases.length) await database.pelletPurchases.bulkAdd(stripId(d.pelletPurchases))
        if (d.pelletUsages.length) await database.pelletUsages.bulkAdd(stripId(d.pelletUsages))
        if (d.inventory.length) await database.inventory.bulkAdd(stripId(d.inventory))
        if (d.maintenanceItems.length) await database.maintenanceItems.bulkAdd(stripId(d.maintenanceItems))
        if (d.maintenanceLogs.length) await database.maintenanceLogs.bulkAdd(stripId(d.maintenanceLogs))
        if (d.documents.length) await database.documents.bulkAdd(stripId(d.documents))
      }

      count +=
        d.fixedExpenses.length +
        d.transactions.length +
        d.utilities.length +
        d.pelletPurchases.length +
        d.pelletUsages.length +
        d.inventory.length +
        d.maintenanceItems.length +
        d.maintenanceLogs.length +
        d.documents.length
    }
  )

  return { restoredRecords: count }
}

export async function clearAllData(database: CasaDB = db): Promise<void> {
  await database.transaction(
    'rw',
    [
      database.config,
      database.transactions,
      database.fixedExpenses,
      database.budgetSettings,
      database.utilities,
      database.pelletPurchases,
      database.pelletUsages,
      database.inventory,
      database.maintenanceItems,
      database.maintenanceLogs,
      database.documents
    ],
    async () => {
      await Promise.all([
        database.transactions.clear(),
        database.fixedExpenses.clear(),
        database.budgetSettings.clear(),
        database.utilities.clear(),
        database.pelletPurchases.clear(),
        database.pelletUsages.clear(),
        database.inventory.clear(),
        database.maintenanceItems.clear(),
        database.maintenanceLogs.clear(),
        database.documents.clear()
      ])
      const existing = await database.config.get('default')
      await database.config.put({
        ...(existing ?? DEFAULT_CONFIG),
        isDemoMode: false
      })
    }
  )
}

/**
 * Loads isolated realistic household demo data ONLY when explicitly requested by the user.
 * Sets `config.isDemoMode = true` so the UI displays a clear banner and allows one-tap wipe.
 */
export async function loadDemoHouseholdData(
  database: CasaDB = db,
  referenceDate = new Date()
): Promise<void> {
  await clearAllData(database)
  const currYM = toYearMonth(referenceDate)
  const prevYM = getPreviousYearMonth(currYM)
  const now = Date.now()
  const season = `${referenceDate.getFullYear()}-${referenceDate.getFullYear() + 1}`

  const existingCfg = (await database.config.get('default')) ?? DEFAULT_CONFIG
  await database.config.put({
    ...existingCfg,
    emergencyReserveCents: 300000, // €3,000
    monthlyReserveContributionCents: 12000, // €120
    monthlySavingsTargetCents: 30000, // €300
    nextIncomeDay: 1,
    rolloverDefault: true,
    isDemoMode: true
  })

  const rentId = await database.fixedExpenses.add({
    name: 'Hipoteca vivienda',
    category: 'rent_mortgage',
    amountCents: 72000,
    frequency: 'monthly',
    paymentDay: 1,
    active: true,
    startDate: `${prevYM}-01`,
    createdAt: now
  })
  const internetId = await database.fixedExpenses.add({
    name: 'Fibra + móvil',
    category: 'internet',
    amountCents: 4900,
    frequency: 'monthly',
    paymentDay: 5,
    active: true,
    startDate: `${prevYM}-01`,
    createdAt: now
  })
  await database.fixedExpenses.add({
    name: 'Electricidad hogar',
    category: 'electricity',
    amountCents: 8200,
    frequency: 'monthly',
    paymentDay: 14,
    active: true,
    startDate: `${prevYM}-01`,
    createdAt: now
  })
  await database.fixedExpenses.add({
    name: 'Agua municipal',
    category: 'water',
    amountCents: 7800,
    frequency: 'quarterly',
    paymentDay: 20,
    dueMonth: Number(currYM.slice(5, 7)),
    active: true,
    startDate: `${prevYM}-01`,
    createdAt: now
  })
  await database.fixedExpenses.add({
    name: 'Seguro del hogar',
    category: 'insurance',
    amountCents: 36000,
    frequency: 'yearly',
    paymentDay: 10,
    dueMonth: ((Number(currYM.slice(5, 7)) + 3) % 12) + 1,
    active: true,
    startDate: `${prevYM}-01`,
    createdAt: now
  })

  await database.transactions.bulkAdd([
    // Previous month
    { type: 'income', amountCents: 245000, description: 'Nómina mensual', category: 'salary', incomeType: 'salary', date: `${prevYM}-01`, status: 'completed', createdAt: now },
    { type: 'expense', amountCents: 72000, description: 'Hipoteca vivienda', category: 'rent_mortgage', date: `${prevYM}-01`, status: 'completed', fixedExpenseId: rentId, createdAt: now },
    { type: 'expense', amountCents: 4900, description: 'Fibra + móvil', category: 'internet', date: `${prevYM}-05`, status: 'completed', fixedExpenseId: internetId, createdAt: now },
    { type: 'expense', amountCents: 31000, description: 'Supermercado mensual', category: 'supermarket', date: `${prevYM}-12`, status: 'completed', createdAt: now },
    { type: 'expense', amountCents: 8500, description: 'Cenas y cafés', category: 'restaurants', date: `${prevYM}-18`, status: 'completed', createdAt: now },
    { type: 'expense', amountCents: 7500, description: 'Gasolina', category: 'transport', date: `${prevYM}-20`, status: 'completed', createdAt: now },

    // Current month
    { type: 'income', amountCents: 245000, description: 'Nómina mensual', category: 'salary', incomeType: 'salary', date: `${currYM}-01`, status: 'completed', createdAt: now },
    { type: 'income', amountCents: 22000, description: 'Trabajo freelance', category: 'additional', incomeType: 'occasional', date: `${currYM}-22`, status: 'expected', createdAt: now },
    { type: 'expense', amountCents: 72000, description: 'Hipoteca vivienda', category: 'rent_mortgage', date: `${currYM}-01`, status: 'completed', fixedExpenseId: rentId, createdAt: now },
    { type: 'expense', amountCents: 14200, description: 'Compra semanal supermercado', category: 'supermarket', date: `${currYM}-02`, status: 'completed', createdAt: now },
    { type: 'expense', amountCents: 13800, description: 'Frutería y mercado', category: 'supermarket', date: `${currYM}-03`, status: 'completed', createdAt: now },
    { type: 'expense', amountCents: 12900, description: 'Reposición despensa', category: 'supermarket', date: `${currYM}-04`, status: 'completed', createdAt: now },
    { type: 'expense', amountCents: 6800, description: 'Cena fin de semana', category: 'restaurants', date: `${currYM}-02`, status: 'completed', createdAt: now },
    { type: 'expense', amountCents: 5400, description: 'Comida para llevar', category: 'restaurants', date: `${currYM}-03`, status: 'completed', createdAt: now },
    { type: 'expense', amountCents: 6200, description: 'Combustible coche', category: 'transport', date: `${currYM}-02`, status: 'completed', createdAt: now }
  ])

  await database.utilities.bulkAdd([
    {
      utilityType: 'electricity',
      periodStart: `${prevYM}-01`,
      periodEnd: `${prevYM}-28`,
      meterPrev: 14120,
      meterCurr: 14410,
      consumption: 290,
      unit: 'kWh',
      unitPriceCents: 18,
      fixedChargeCents: 1900,
      totalCents: 7120,
      provider: 'Iberdrola',
      createdAt: now
    },
    {
      utilityType: 'electricity',
      periodStart: `${currYM}-01`,
      periodEnd: `${currYM}-28`,
      meterPrev: 14410,
      meterCurr: 14765,
      consumption: 355,
      unit: 'kWh',
      unitPriceCents: 19,
      fixedChargeCents: 1950,
      totalCents: 8695,
      provider: 'Iberdrola',
      createdAt: now
    },
    {
      utilityType: 'gas',
      periodStart: `${prevYM}-01`,
      periodEnd: `${prevYM}-28`,
      meterPrev: 4200,
      meterCurr: 4282,
      consumption: 82,
      unit: 'm3',
      unitPriceCents: 68,
      fixedChargeCents: 1100,
      totalCents: 6676,
      provider: 'Naturgy',
      createdAt: now
    },
    {
      utilityType: 'water',
      periodStart: `${prevYM}-01`,
      periodEnd: `${currYM}-01`,
      meterPrev: 610,
      meterCurr: 634,
      consumption: 24,
      unit: 'm3',
      unitPriceCents: 185,
      fixedChargeCents: 1650,
      totalCents: 6090,
      provider: 'Canal Municipal',
      createdAt: now
    }
  ])

  await database.pelletPurchases.bulkAdd([
    {
      date: `${prevYM}-10`,
      bags: 30,
      bagWeightKg: 15,
      totalKg: 450,
      pricePerBagCents: 495,
      totalCents: 14850,
      brand: 'ENplus A1 Pino',
      supplier: 'Almacén Local',
      season,
      createdAt: now
    },
    {
      date: `${currYM}-01`,
      bags: 20,
      bagWeightKg: 15,
      totalKg: 300,
      pricePerBagCents: 520,
      totalCents: 10400,
      brand: 'ENplus A1 Pino',
      supplier: 'Almacén Local',
      season,
      createdAt: now
    }
  ])

  await database.pelletUsages.bulkAdd([
    { date: `${prevYM}-15`, bagsUsed: 12, kgUsed: 180, season, notes: 'Quincena fría', createdAt: now },
    { date: `${currYM}-01`, bagsUsed: 14, kgUsed: 210, season, notes: 'Uso diario estufa Ravelli', createdAt: now }
  ])

  await database.inventory.bulkAdd([
    {
      name: 'Detergente lavadora',
      quantity: 1,
      unit: 'botella',
      purchasePriceCents: 890,
      location: 'Lavadero',
      minStock: 2,
      lastPurchasedDate: `${prevYM}-15`,
      history: [{ date: `${prevYM}-15`, quantity: 2, unitPriceCents: 890 }],
      createdAt: now
    },
    {
      name: 'Aceite de oliva virgen extra',
      quantity: 2,
      unit: 'L',
      purchasePriceCents: 950,
      location: 'Despensa',
      minStock: 2,
      lastPurchasedDate: `${prevYM}-20`,
      history: [{ date: `${prevYM}-20`, quantity: 3, unitPriceCents: 950 }],
      createdAt: now
    },
    {
      name: 'Papel higiénico (pack 12)',
      quantity: 3,
      unit: 'pack',
      purchasePriceCents: 540,
      location: 'Baño / Armario',
      minStock: 1,
      lastPurchasedDate: `${currYM}-01`,
      history: [{ date: `${currYM}-01`, quantity: 3, unitPriceCents: 540 }],
      createdAt: now
    }
  ])

  const ravelliId = await database.maintenanceItems.add({
    name: 'Estufa de pellets Ravelli',
    brandModel: 'Ravelli RV 100',
    deviceType: 'ravelli_stove',
    purchaseDate: '2024-10-12',
    warrantyUntil: `${referenceDate.getFullYear() + 1}-10-12`,
    lastServiceDate: `${prevYM}-05`,
    nextServiceDate: `${referenceDate.getFullYear() + 1}-10-01`,
    notes: 'Limpieza de tiro y crisol cada temporada',
    createdAt: now
  })

  const ferroliId = await database.maintenanceItems.add({
    name: 'Caldera Ferroli',
    brandModel: 'Ferroli Bluehelix Pro',
    deviceType: 'ferroli_boiler',
    purchaseDate: '2023-03-18',
    warrantyUntil: `${currYM}-28`,
    lastServiceDate: `${prevYM}-01`,
    nextServiceDate: `${currYM}-20`,
    notes: 'Revisión anual obligatoria de combustión',
    createdAt: now
  })

  await database.maintenanceLogs.bulkAdd([
    {
      itemId: ravelliId!,
      date: `${prevYM}-05`,
      operationType: 'cleaning',
      description: 'Deshollinado anual y cambio de junta',
      costCents: 9500,
      technician: 'SAT Ravelli',
      nextRecommendedDate: `${referenceDate.getFullYear() + 1}-10-01`,
      createdAt: now
    },
    {
      itemId: ferroliId!,
      date: `${prevYM}-01`,
      operationType: 'inspection',
      description: 'Control presión y análisis de gases',
      costCents: 8500,
      technician: 'Servicio Técnico Ferroli',
      nextRecommendedDate: `${currYM}-20`,
      createdAt: now
    }
  ])
}
