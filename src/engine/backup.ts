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
    documents,
    shoppingList,
    importBatches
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
    database.documents.toArray(),
    database.shoppingList.toArray(),
    database.importBatches.toArray()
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
    documents,
    shoppingList,
    importBatches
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

export function validateBackupPayload(raw: unknown): BackupValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'El archivo JSON no contiene un objeto válido.' }
  }
  const obj = raw as Record<string, unknown>
  if (obj.app !== 'CASA') {
    return { valid: false, error: 'El archivo no pertenece a CASA (falta app: "CASA").' }
  }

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
          documents: [],
          shoppingList: [],
          importBatches: []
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
      database.documents,
      database.shoppingList,
      database.importBatches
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
          database.documents.clear(),
          database.shoppingList.clear(),
          database.importBatches.clear()
        ])
      }

      const d = payload.data
      const shopping = d.shoppingList ?? []
      const batches = d.importBatches ?? []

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
        if (shopping.length) await database.shoppingList.bulkPut(shopping)
        if (batches.length) await database.importBatches.bulkPut(batches)
      } else {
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
        if (shopping.length) await database.shoppingList.bulkAdd(stripId(shopping))
        if (batches.length) await database.importBatches.bulkPut(batches)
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
        d.documents.length +
        shopping.length +
        batches.length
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
      database.documents,
      database.shoppingList,
      database.importBatches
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
        database.documents.clear(),
        database.shoppingList.clear(),
        database.importBatches.clear()
      ])
      const existing = await database.config.get('default')
      await database.config.put({
        ...(existing ?? DEFAULT_CONFIG),
        isDemoMode: false
      })
    }
  )
}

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
    emergencyReserveCents: 300000,
    monthlyReserveContributionCents: 12000,
    monthlySavingsTargetCents: 30000,
    nextIncomeDay: 1,
    rolloverDefault: true,
    isDemoMode: true
  })

  // Recurring income & fixed expenses (Mutuo, Fibra, Luz, Agua, Seguro) — set ONCE, automatic every month!
  await database.fixedExpenses.bulkAdd([
    {
      kind: 'income',
      name: 'Stipendio / Nómina mensual',
      category: 'salary',
      amountCents: 245000,
      frequency: 'monthly',
      paymentDay: 1,
      autoPost: true,
      active: true,
      startDate: '2026-01-01',
      createdAt: now
    },
    {
      kind: 'expense',
      name: 'Mutuo casa',
      category: 'rent_mortgage',
      amountCents: 72000,
      frequency: 'monthly',
      paymentDay: 1,
      autoPost: true,
      active: true,
      startDate: '2026-01-01',
      createdAt: now
    },
    {
      kind: 'expense',
      name: 'Fibra + móvil',
      category: 'internet',
      amountCents: 3990,
      frequency: 'monthly',
      paymentDay: 5,
      autoPost: true,
      active: true,
      startDate: '2026-01-01',
      createdAt: now
    },
    {
      kind: 'expense',
      name: 'Electricidad (estimación mensual)',
      category: 'electricity',
      amountCents: 8200,
      frequency: 'monthly',
      paymentDay: 15,
      autoPost: true,
      active: true,
      startDate: '2026-01-01',
      createdAt: now
    },
    {
      kind: 'expense',
      name: 'Agua trimestral',
      category: 'water',
      amountCents: 7800,
      frequency: 'quarterly',
      paymentDay: 20,
      dueMonth: Number(currYM.slice(5, 7)),
      autoPost: true,
      active: true,
      startDate: '2026-01-01',
      createdAt: now
    },
    {
      kind: 'expense',
      name: 'Seguro del hogar',
      category: 'insurance',
      amountCents: 36000,
      frequency: 'yearly',
      paymentDay: 10,
      dueMonth: ((Number(currYM.slice(5, 7)) + 3) % 12) + 1,
      autoPost: true,
      active: true,
      startDate: '2026-01-01',
      createdAt: now
    }
  ])

  await database.transactions.bulkAdd([
    // Previous month variable expenses
    { type: 'expense', amountCents: 31000, description: 'Compra mensual supermercado', category: 'supermarket', date: `${prevYM}-12`, status: 'completed', createdAt: now },
    { type: 'expense', amountCents: 8500, description: 'Pizzería y cafés', category: 'restaurants', date: `${prevYM}-18`, status: 'completed', createdAt: now },
    { type: 'expense', amountCents: 7500, description: 'Gasolina coche', category: 'transport', date: `${prevYM}-20`, status: 'completed', createdAt: now },

    // Current month variable movements + extra expected income
    { type: 'income', amountCents: 22000, description: 'Extra / Bonus diciembre', category: 'additional', incomeType: 'occasional', date: `${currYM}-22`, status: 'expected', createdAt: now },
    { type: 'expense', amountCents: 14200, description: 'Penny / Supermercado semanal', category: 'supermarket', date: `${currYM}-01`, status: 'completed', createdAt: now - 3000 },
    { type: 'expense', amountCents: 6800, description: 'Cena fin de semana', category: 'restaurants', date: `${currYM}-01`, status: 'completed', createdAt: now - 2000 },
    { type: 'expense', amountCents: 6200, description: 'Gasolina', category: 'transport', date: `${currYM}-02`, status: 'completed', createdAt: now - 1000 },
    { type: 'expense', amountCents: 4850, description: 'Fruta, carne y frescos', category: 'supermarket', date: `${currYM}-02`, status: 'completed', createdAt: now }
  ])

  await database.shoppingList.bulkAdd([
    {
      name: 'Pechuga de pollo',
      quantity: 1,
      unit: 'kg',
      estimatedUnitCents: 790,
      section: 'fresh',
      checked: false,
      marketSource: 'Precio medio mercado',
      suggestedForMeal: 'Pollo al horno con patatas',
      createdAt: now
    },
    {
      name: 'Leche entera (pack 6)',
      quantity: 1,
      unit: 'pack',
      estimatedUnitCents: 690,
      section: 'pantry',
      checked: false,
      marketSource: 'Supermercado habitual',
      createdAt: now
    },
    {
      name: 'Detergente lavadora',
      quantity: 2,
      unit: 'botella',
      estimatedUnitCents: 890,
      section: 'household',
      checked: false,
      marketSource: 'Reposición stock bajo',
      createdAt: now
    }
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
      provider: 'Enel / Iberdrola',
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
      provider: 'Enel / Iberdrola',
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
      season,
      createdAt: now
    }
  ])

  await database.pelletUsages.bulkAdd([
    { date: `${prevYM}-15`, bagsUsed: 12, kgUsed: 180, season, notes: 'Quincena fría', createdAt: now },
    { date: `${currYM}-01`, bagsUsed: 14, kgUsed: 210, season, notes: 'Estufa Ravelli', createdAt: now }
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
      quantity: 1,
      unit: 'L',
      purchasePriceCents: 950,
      location: 'Despensa',
      minStock: 2,
      lastPurchasedDate: `${prevYM}-20`,
      history: [{ date: `${prevYM}-20`, quantity: 3, unitPriceCents: 950 }],
      createdAt: now
    },
    {
      name: 'Pasta italiana',
      quantity: 4,
      unit: 'paq',
      purchasePriceCents: 135,
      location: 'Despensa',
      minStock: 2,
      lastPurchasedDate: `${currYM}-01`,
      history: [{ date: `${currYM}-01`, quantity: 4, unitPriceCents: 135 }],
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
    createdAt: now
  })

  await database.maintenanceLogs.bulkAdd([
    {
      itemId: ravelliId!,
      date: `${prevYM}-05`,
      operationType: 'cleaning',
      description: 'Deshollinado anual y junta',
      costCents: 9500,
      createdAt: now
    },
    {
      itemId: ferroliId!,
      date: `${prevYM}-01`,
      operationType: 'inspection',
      description: 'Análisis de combustión anual',
      costCents: 8500,
      createdAt: now
    }
  ])
}
