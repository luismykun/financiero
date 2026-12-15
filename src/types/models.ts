export type Language = 'es' | 'it'
export type ThemeMode = 'light' | 'dark'
export type Frequency = 'monthly' | 'quarterly' | 'yearly'

export type IncomeType = 'salary' | 'additional' | 'recurring' | 'occasional' | 'other'
export type TransactionStatus = 'completed' | 'expected'

export type FixedCategory =
  | 'rent_mortgage'
  | 'electricity'
  | 'gas'
  | 'water'
  | 'internet'
  | 'phone'
  | 'insurance'
  | 'subscriptions'
  | 'loans'
  | 'other_fixed'

export type VariableCategory =
  | 'supermarket'
  | 'restaurants'
  | 'transport'
  | 'household'
  | 'shopping'
  | 'entertainment'
  | 'health'
  | 'unexpected'
  | 'pets'
  | 'savings'

export const FIXED_CATEGORIES: FixedCategory[] = [
  'rent_mortgage',
  'electricity',
  'gas',
  'water',
  'internet',
  'phone',
  'insurance',
  'subscriptions',
  'loans',
  'other_fixed'
]

export const VARIABLE_CATEGORIES: VariableCategory[] = [
  'supermarket',
  'restaurants',
  'transport',
  'household',
  'shopping',
  'entertainment',
  'health',
  'unexpected',
  'pets',
  'savings'
]

export interface Transaction {
  id?: number
  type: 'income' | 'expense'
  amountCents: number
  description: string
  category: string
  date: string // YYYY-MM-DD
  status: TransactionStatus // 'completed' (received/paid) or 'expected' (upcoming income)
  incomeType?: IncomeType
  fixedExpenseId?: number // links an explicit payment/override to a recurring rule
  recurring?: boolean // legacy v1 compatibility
  frequency?: Frequency
  notes?: string
  source?: 'manual' | 'fineco'
  externalHash?: string
  importBatchId?: string
  rawDescription?: string
  isInternalTransfer?: boolean
  createdAt: number
}

export interface ImportBatch {
  id: string
  source: 'fineco'
  importedAt: number
  periodLabel?: string
  accountLast4?: string
  finalBalanceCents?: number
  inserted: number
  updated: number
  duplicates: number
}

/**
 * Recurring rule (set ONCE, applies automatically every month/quarter/year).
 * Supports both fixed expenses (e.g., Mutuo/Hipoteca, Netflix, Luz) AND recurring incomes (e.g., Nómina/Stipendio).
 */
export interface FixedExpense {
  id?: number
  kind?: 'expense' | 'income' // defaults to 'expense' for backward compatibility
  name: string
  category: FixedCategory | IncomeType | VariableCategory
  amountCents: number
  frequency: Frequency
  paymentDay: number // 1..31
  dueMonth?: number // 1..12 for yearly, or anchor month for quarterly
  autoPost?: boolean // defaults to true: automatically settles on paymentDay each month without manual re-entry
  skippedMonths?: string[] // YYYY-MM list if user skips a single month
  active: boolean
  startDate: string // YYYY-MM-DD
  endDate?: string // optional YYYY-MM-DD (e.g., end of loan/mutuo)
  notes?: string
  createdAt: number
}

export interface BudgetSetting {
  category: VariableCategory
  customMonthlyCents?: number
  rolloverEnabled: boolean
}

export interface FinancialConfig {
  id: 'default'
  language: Language
  theme: ThemeMode
  emergencyReserveCents: number
  monthlyReserveContributionCents: number
  monthlySavingsTargetCents: number
  nextIncomeDay: number
  rolloverDefault: boolean
  isDemoMode: boolean
  hideBalances?: boolean
  aiKitchenEnabled?: boolean
  aiProviderEndpoint?: string
}

export type ShoppingSection = 'fresh' | 'pantry' | 'household' | 'other'

export interface ShoppingItem {
  id?: number
  name: string
  quantity: number
  unit: string
  estimatedUnitCents: number
  section: ShoppingSection
  checked: boolean
  fromLowStockInventoryId?: number
  marketSource?: string // prepared for future live market price / AI integration
  suggestedForMeal?: string // prepared for future daily meal suggestion link
  createdAt: number
}

export type UtilityType = 'electricity' | 'gas' | 'water' | 'internet' | 'other'

export interface UtilityRecord {
  id?: number
  utilityType: UtilityType
  periodStart: string
  periodEnd: string
  meterPrev?: number
  meterCurr?: number
  consumption: number
  unit: 'kWh' | 'm3'
  unitPriceCents: number
  fixedChargeCents: number
  totalCents: number
  /** One-off part of the bill (activation, deposit, technical work): excluded from forecasts. */
  oneOffCents?: number
  /** Charge/due date YYYY-MM-DD, for the upcoming-charge warning. */
  dueDate?: string
  /** True when consumption is estimated, not a real reading. */
  estimated?: boolean
  provider?: string
  notes?: string
  createdAt: number
}

export interface PelletPurchase {
  id?: number
  date: string
  bags: number
  bagWeightKg: number
  totalKg: number
  pricePerBagCents: number
  totalCents: number
  brand?: string
  supplier?: string
  season: string
  notes?: string
  createdAt: number
}

export interface PelletUsage {
  id?: number
  date: string
  bagsUsed: number
  kgUsed: number
  season: string
  notes?: string
  createdAt: number
}

export interface InventoryPurchaseHistory {
  date: string
  quantity: number
  unitPriceCents: number
}

export interface InventoryItem {
  id?: number
  name: string
  quantity: number
  unit: string
  purchasePriceCents: number
  location: string
  minStock: number
  lastPurchasedDate?: string
  history: InventoryPurchaseHistory[]
  createdAt: number
}

export type DeviceType = 'ravelli_stove' | 'ferroli_boiler' | 'appliance' | 'home'

export interface MaintenanceItem {
  id?: number
  name: string
  brandModel: string
  deviceType: DeviceType
  purchaseDate?: string
  warrantyUntil?: string
  lastServiceDate?: string
  nextServiceDate?: string
  notes?: string
  createdAt: number
}

export type MaintenanceOperationType = 'maintenance' | 'repair' | 'cleaning' | 'inspection'

export interface MaintenanceLog {
  id?: number
  itemId: number
  date: string
  operationType: MaintenanceOperationType
  description: string
  costCents: number
  technician?: string
  nextRecommendedDate?: string
  createdAt: number
}

export type DocumentRelationType =
  | 'transaction'
  | 'fixed_expense'
  | 'utility'
  | 'maintenance'
  | 'pellet'
  | 'general'

export interface DocumentRecord {
  id?: number
  title: string
  fileName: string
  mimeType: string
  sizeBytes: number
  dataBase64: string
  relatedType: DocumentRelationType
  relatedId?: number
  tags: string[]
  uploadedAt: number
}

export interface BackupPayload {
  app: 'CASA'
  schemaVersion: 2
  exportedAt: string
  counts: Record<string, number>
  data: {
    config: FinancialConfig[]
    transactions: Transaction[]
    fixedExpenses: FixedExpense[]
    budgetSettings: BudgetSetting[]
    utilities: UtilityRecord[]
    pelletPurchases: PelletPurchase[]
    pelletUsages: PelletUsage[]
    inventory: InventoryItem[]
    maintenanceItems: MaintenanceItem[]
    maintenanceLogs: MaintenanceLog[]
    documents: DocumentRecord[]
    shoppingList?: ShoppingItem[]
    importBatches?: ImportBatch[]
  }
}
