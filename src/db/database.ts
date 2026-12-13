import Dexie, { type EntityTable } from 'dexie'
import type {
  BudgetSetting,
  DocumentRecord,
  FinancialConfig,
  FixedExpense,
  ImportBatch,
  InventoryItem,
  MaintenanceItem,
  MaintenanceLog,
  PelletPurchase,
  PelletUsage,
  ShoppingItem,
  Transaction,
  UtilityRecord
} from '../types/models'

export const DEFAULT_CONFIG: FinancialConfig = {
  id: 'default',
  language: 'es',
  theme: 'dark', // Default obsidian dark mode (Copilot Money / Revolut standard)
  emergencyReserveCents: 0,
  monthlyReserveContributionCents: 0,
  monthlySavingsTargetCents: 0,
  nextIncomeDay: 1,
  rolloverDefault: false,
  isDemoMode: false,
  hideBalances: false,
  aiKitchenEnabled: false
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
  shoppingList!: EntityTable<ShoppingItem, 'id'>
  importBatches!: EntityTable<ImportBatch, 'id'>

  constructor(name = 'CasaDatabase') {
    super(name)

    this.version(1).stores({
      transactions: '++id,type,date,category,recurring'
    })

    this.version(2).stores({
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

    // Version 3: Smart shopping list & auto-recurring incomes/expenses
    this.version(3)
      .stores({
        config: 'id',
        transactions: '++id,type,date,category,status,fixedExpenseId',
        fixedExpenses: '++id,kind,category,frequency,active,paymentDay',
        budgetSettings: 'category',
        utilities: '++id,utilityType,periodStart,periodEnd',
        pelletPurchases: '++id,date,season',
        pelletUsages: '++id,date,season',
        inventory: '++id,name,location',
        maintenanceItems: '++id,deviceType,nextServiceDate,warrantyUntil',
        maintenanceLogs: '++id,itemId,date,operationType',
        documents: '++id,relatedType,relatedId,uploadedAt',
        shoppingList: '++id,section,checked,fromLowStockInventoryId'
      })
      .upgrade(async tx => {
        const fixed = await tx.table('fixedExpenses').toArray()
        for (const item of fixed) {
          if (!item.kind) {
            await tx.table('fixedExpenses').update(item.id, {
              kind: 'expense',
              autoPost: item.autoPost ?? true
            })
          }
        }
      })

    // Version 4: Fineco import batches and transaction source indexes
    this.version(4).stores({
      config: 'id',
      transactions: '++id,type,date,category,status,fixedExpenseId,source,externalHash,importBatchId',
      fixedExpenses: '++id,kind,category,frequency,active,paymentDay',
      budgetSettings: 'category',
      utilities: '++id,utilityType,periodStart,periodEnd',
      pelletPurchases: '++id,date,season',
      pelletUsages: '++id,date,season',
      inventory: '++id,name,location',
      maintenanceItems: '++id,deviceType,nextServiceDate,warrantyUntil',
      maintenanceLogs: '++id,itemId,date,operationType',
      documents: '++id,relatedType,relatedId,uploadedAt',
      shoppingList: '++id,section,checked,fromLowStockInventoryId',
      importBatches: 'id,source,importedAt'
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

