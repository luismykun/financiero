import type {
  InventoryItem,
  MaintenanceItem,
  MaintenanceLog,
  PelletPurchase,
  PelletUsage,
  UtilityRecord,
  UtilityType
} from '../types/models'

export interface UtilityStats {
  utilityType: UtilityType
  count: number
  latest?: UtilityRecord
  previous?: UtilityRecord
  totalSpentCents: number
  totalConsumption: number
  avgUnitCostCents: number
  estimatedMonthlyCents: number
  estimatedAnnualCents: number
  changePercentVsPrev: number | null
}

function periodDays(start: string, end: string): number {
  const s = new Date(start + 'T00:00:00').getTime()
  const e = new Date(end + 'T00:00:00').getTime()
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return 30
  return Math.max(1, Math.round((e - s) / (24 * 60 * 60 * 1000)))
}

export function analyzeUtilities(records: UtilityRecord[]): Record<UtilityType, UtilityStats> {
  const types: UtilityType[] = ['electricity', 'gas', 'water', 'internet', 'other']
  const result = {} as Record<UtilityType, UtilityStats>

  for (const utilityType of types) {
    const items = records
      .filter(r => r.utilityType === utilityType)
      .sort((a, b) => b.periodEnd.localeCompare(a.periodEnd))

    const totalSpentCents = items.reduce((sum, r) => sum + r.totalCents, 0)
    const totalConsumption = items.reduce((sum, r) => sum + r.consumption, 0)
    const totalDays = items.reduce((sum, r) => sum + periodDays(r.periodStart, r.periodEnd), 0)

    const avgUnitCostCents =
      totalConsumption > 0 ? Math.round(totalSpentCents / totalConsumption) : 0

    const estimatedDailyCents = totalDays > 0 ? totalSpentCents / totalDays : 0
    const estimatedMonthlyCents = Math.round(estimatedDailyCents * 30.4375)
    const estimatedAnnualCents = Math.round(estimatedDailyCents * 365)

    const latest = items[0]
    const previous = items[1]
    const changePercentVsPrev =
      latest && previous && previous.totalCents > 0
        ? Math.round(((latest.totalCents - previous.totalCents) / previous.totalCents) * 100)
        : null

    result[utilityType] = {
      utilityType,
      count: items.length,
      latest,
      previous,
      totalSpentCents,
      totalConsumption,
      avgUnitCostCents,
      estimatedMonthlyCents,
      estimatedAnnualCents,
      changePercentVsPrev
    }
  }

  return result
}

export interface PelletSeasonSummary {
  season: string
  purchasedKg: number
  purchasedBags: number
  totalSpentCents: number
  usedKg: number
  costPerKgCents: number
}

export interface PelletAnalysis {
  totalPurchasedKg: number
  totalPurchasedBags: number
  totalSpentCents: number
  totalUsedKg: number
  remainingStockKg: number
  costPerKgCents: number // integer cents per kg
  avgDailyKg: number
  avgMonthlyKg: number
  estimatedDaysOfStock: number | null
  bySeason: PelletSeasonSummary[]
}

export function analyzePellets(
  purchases: PelletPurchase[],
  usages: PelletUsage[]
): PelletAnalysis {
  const totalPurchasedKg = purchases.reduce((sum, p) => sum + p.totalKg, 0)
  const totalPurchasedBags = purchases.reduce((sum, p) => sum + p.bags, 0)
  const totalSpentCents = purchases.reduce((sum, p) => sum + p.totalCents, 0)
  const totalUsedKg = usages.reduce((sum, u) => sum + u.kgUsed, 0)
  const remainingStockKg = Math.max(0, Math.round((totalPurchasedKg - totalUsedKg) * 10) / 10)
  const costPerKgCents = totalPurchasedKg > 0 ? Math.round(totalSpentCents / totalPurchasedKg) : 0

  // Average daily/monthly usage based on distinct span of logged usage dates
  let avgDailyKg = 0
  if (usages.length > 0) {
    const sorted = [...usages].sort((a, b) => a.date.localeCompare(b.date))
    const first = new Date(sorted[0].date + 'T00:00:00').getTime()
    const last = new Date(sorted[sorted.length - 1].date + 'T00:00:00').getTime()
    const spanDays = Math.max(1, Math.round((last - first) / (24 * 60 * 60 * 1000)) + 1)
    avgDailyKg = Math.round((totalUsedKg / spanDays) * 10) / 10
  }
  const avgMonthlyKg = Math.round(avgDailyKg * 30 * 10) / 10
  const estimatedDaysOfStock =
    avgDailyKg > 0 ? Math.floor(remainingStockKg / avgDailyKg) : null

  const seasons = Array.from(
    new Set([...purchases.map(p => p.season), ...usages.map(u => u.season)])
  ).sort((a, b) => b.localeCompare(a))

  const bySeason: PelletSeasonSummary[] = seasons.map(season => {
    const sp = purchases.filter(p => p.season === season)
    const su = usages.filter(u => u.season === season)
    const purchasedKg = sp.reduce((s, x) => s + x.totalKg, 0)
    const purchasedBags = sp.reduce((s, x) => s + x.bags, 0)
    const spent = sp.reduce((s, x) => s + x.totalCents, 0)
    const usedKg = su.reduce((s, x) => s + x.kgUsed, 0)
    return {
      season,
      purchasedKg,
      purchasedBags,
      totalSpentCents: spent,
      usedKg,
      costPerKgCents: purchasedKg > 0 ? Math.round(spent / purchasedKg) : 0
    }
  })

  return {
    totalPurchasedKg,
    totalPurchasedBags,
    totalSpentCents,
    totalUsedKg,
    remainingStockKg,
    costPerKgCents,
    avgDailyKg,
    avgMonthlyKg,
    estimatedDaysOfStock,
    bySeason
  }
}

export interface InventoryAnalysis {
  totalItems: number
  lowStockItems: InventoryItem[]
  estimatedReplenishmentCents: number
  totalStockValueCents: number
}

export function analyzeInventory(items: InventoryItem[]): InventoryAnalysis {
  const lowStockItems = items.filter(i => i.quantity <= i.minStock)
  const estimatedReplenishmentCents = lowStockItems.reduce((sum, i) => {
    // Replenish up to at least max(minStock * 2, minStock + 1)
    const target = Math.max(i.minStock * 2, i.minStock + 1)
    const needed = Math.max(0, target - i.quantity)
    return sum + Math.round(needed * i.purchasePriceCents)
  }, 0)
  const totalStockValueCents = items.reduce(
    (sum, i) => sum + Math.round(i.quantity * i.purchasePriceCents),
    0
  )

  return {
    totalItems: items.length,
    lowStockItems,
    estimatedReplenishmentCents,
    totalStockValueCents
  }
}

export interface MaintenanceAnalysis {
  totalCostCents: number
  heatingMaintenanceCostCents: number
  upcomingServices: MaintenanceItem[]
  expiringWarranties: MaintenanceItem[]
}

export function analyzeMaintenance(
  items: MaintenanceItem[],
  logs: MaintenanceLog[],
  referenceDate = new Date()
): MaintenanceAnalysis {
  const todayStr = referenceDate.toISOString().slice(0, 10)
  const in60Days = new Date(referenceDate.getTime() + 60 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10)

  const heatingItemIds = new Set(
    items
      .filter(i => i.deviceType === 'ravelli_stove' || i.deviceType === 'ferroli_boiler')
      .map(i => i.id)
      .filter((id): id is number => id != null)
  )

  const totalCostCents = logs.reduce((sum, l) => sum + l.costCents, 0)
  const heatingMaintenanceCostCents = logs
    .filter(l => heatingItemIds.has(l.itemId))
    .reduce((sum, l) => sum + l.costCents, 0)

  const upcomingServices = items
    .filter(i => i.nextServiceDate && i.nextServiceDate <= in60Days)
    .sort((a, b) => (a.nextServiceDate ?? '').localeCompare(b.nextServiceDate ?? ''))

  const expiringWarranties = items
    .filter(i => i.warrantyUntil && i.warrantyUntil >= todayStr && i.warrantyUntil <= in60Days)
    .sort((a, b) => (a.warrantyUntil ?? '').localeCompare(b.warrantyUntil ?? ''))

  return {
    totalCostCents,
    heatingMaintenanceCostCents,
    upcomingServices,
    expiringWarranties
  }
}
