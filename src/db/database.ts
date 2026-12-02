import Dexie, { type EntityTable } from 'dexie'
import type {
  BudgetSetting,
  DocumentRecord,
  FinancialConfig,
  FixedExpense,
  InventoryItem,
  MaintenanceItem,
  MaintenanceLog,
  PelletPurchase,
  PelletUsage,
  Transaction,
  UtilityRecord
} from '../types/models'

export const DEFAULT_CONFIG: FinancialConfig = {
  id: 'default',
  language: 'es',
  theme: 'light',
  emergencyReserveCents: 0,
  monthlyReserveContributionCents: 0,
  monthlySavingsTargetCents: 0,
  nextIncomeDay: 1,
  rolloverDefault: false,
  isDemoMode: false
}

export class CasaDB extends Dexie {
  config!: EntityTable<FinancialConfig, 'id'>
  transactions!: EntityTable<Transaction, 'id'>
  fixedExpenses!: EntityTable<FixedExpense, 'id'>
  budgetSettings!: EntityTable<BudgetSetting, 'category'>
  utilities!: EntityTable<UtilityRecord, 'id'>
  pelletPurchases!: EntityTable<PelletPurchase, 'id'>
  pelletUsages!: EntityTable<PelletUsage, 'id'>
  inventory!: EntityTable<InventoryItem, 'id'>
  maintenanceItems!: EntityTable<MaintenanceItem, 'id'>
  maintenanceLogs!: EntityTable<MaintenanceLog, 'id'>
  documents!: EntityTable<DocumentRecord, 'id'>

  constructor(name = 'CasaDatabase') {
    super(name)

    // Keep version 1 for backward compatibility with early Phase 1 prototypes
    this.version(1).stores({
      transactions: '++id,type,date,category,recurring'
    })

    // Version 2: full local-first household & financial intelligence schema
    this.version(2)
      .stores({
        config: 'id',
        transactions: '++id,type,date,category,status,fixedExpenseId',
        fixedExpenses: '++id,category,frequency,active,paymentDay',
        budgetSettings: 'category',
        utilities: '++id,utilityType,periodStart,periodEnd',
        pelletPurchases: '++id,date,season',
        pelletUsages: '++id,date,season',
        inventory: '++id,name,location',
        maintenanceItems: '++id,deviceType,nextServiceDate,warrantyUntil',
        maintenanceLogs: '++id,itemId,date,operationType',
        documents: '++id,relatedType,relatedId,uploadedAt'
      })
      .upgrade(async tx => {
        // Migrate legacy v1 transactions: default missing status to 'completed'
        const legacyTx = await tx.table('transactions').toArray()
        for (const item of legacyTx) {
          if (!item.status) {
            await tx.table('transactions').update(item.id, { status: 'completed' })
          }
          // Migrate legacy recurring expense into fixedExpenses table so it doesn't vanish next month
          if (item.type === 'expense' && item.recurring) {
            const paymentDay = Number(String(item.date).slice(8, 10)) || 1
            const fixedId = await tx.table('fixedExpenses').add({
              name: item.description || item.category,
              category: 'other_fixed',
              amountCents: item.amountCents,
              frequency: item.frequency || 'monthly',
              paymentDay,
              active: true,
              startDate: item.date,
              createdAt: item.createdAt || Date.now()
            })
            await tx.table('transactions').update(item.id, { fixedExpenseId: fixedId })
          }
        }
      })
  }
}

export const db = new CasaDB()

export async function ensureDefaultConfig(database: CasaDB = db): Promise<FinancialConfig> {
  const existing = await database.config.get('default')
  if (existing) return existing
  await database.config.put(DEFAULT_CONFIG)
  return DEFAULT_CONFIG
}
