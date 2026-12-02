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
  fixedExpenseId?: number // links a paid fixed bill to prevent double-counting
  recurring?: boolean // legacy v1 compatibility
  frequency?: Frequency
  notes?: string
  createdAt: number
}

export interface FixedExpense {
  id?: number
  name: string
  category: FixedCategory
  amountCents: number
  frequency: Frequency
  paymentDay: number // 1..31
  dueMonth?: number // 1..12 for yearly, or anchor month for quarterly
  active: boolean
  startDate: string // YYYY-MM-DD
  notes?: string
  createdAt: number
}

export interface BudgetSetting {
  category: VariableCategory
  customMonthlyCents?: number // undefined = use intelligent recommendation
  rolloverEnabled: boolean
}

export interface FinancialConfig {
  id: 'default'
  language: Language
  theme: ThemeMode
  emergencyReserveCents: number // minimum cash buffer kept untouched
  monthlyReserveContributionCents: number // planned monthly reserve allocation
  monthlySavingsTargetCents: number // planned monthly savings allocation
  nextIncomeDay: number // typical payday 1..31
  rolloverDefault: boolean
  isDemoMode: boolean
}

export type UtilityType = 'electricity' | 'gas' | 'water'

export interface UtilityRecord {
  id?: number
  utilityType: UtilityType
  periodStart: string // YYYY-MM-DD
  periodEnd: string // YYYY-MM-DD
  meterPrev?: number
  meterCurr?: number
  consumption: number // kWh or m3
  unit: 'kWh' | 'm3'
  unitPriceCents: number // integer cents per unit (or hundredths -> we store cents per 100 units or cents per unit; let's store microCents or cents with 4-decimal precision: unitPriceMilliCents = price * 10000? Let's keep unitPriceCentsPer100 = integer)
  fixedChargeCents: number
  totalCents: number
  provider?: string
  notes?: string
  createdAt: number
}

export interface PelletPurchase {
  id?: number
  date: string // YYYY-MM-DD
  bags: number
  bagWeightKg: number
  totalKg: number
  pricePerBagCents: number
  totalCents: number
  brand?: string
  supplier?: string
  season: string // e.g. '2026-2027'
  notes?: string
  createdAt: number
}

export interface PelletUsage {
  id?: number
  date: string // YYYY-MM-DD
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
  purchasePriceCents: number // per unit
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
  }
}
