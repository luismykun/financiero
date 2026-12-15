import type { UtilityRecord, UtilityType } from '../types/models'

/**
 * Simple, deterministic bill forecast. It learns from the bills the user
 * registers: one-off costs (activation, deposits, technical work) are
 * excluded from the normal monthly cost, so the "set aside per month"
 * figure reflects real consumption, not first-bill surprises.
 */

const DAYS_PER_MONTH = 30.4375

export interface ServiceForecast {
  utilityType: UtilityType
  bills: number
  /** Normal monthly cost, one-off costs excluded. */
  monthlyCents: number
  /** Estimated amount of the next bill for this service. */
  nextBillCents: number
  /** Known upcoming charge (registered bill not yet due), if any. */
  upcoming?: { dueDate: string; totalCents: number; daysUntil: number }
  /** Latest bill vs what previous bills predicted, in percent. */
  lastVsForecastPercent: number | null
  estimatedReading: boolean
}

export interface BillForecast {
  services: ServiceForecast[]
  /** Total to set aside every month for all services. */
  setAsideMonthlyCents: number
  /** Soonest known upcoming charge across services. */
  nextCharge?: { utilityType: UtilityType; dueDate: string; totalCents: number; daysUntil: number }
}

export function normalCents(bill: UtilityRecord): number {
  return Math.max(0, bill.totalCents - (bill.oneOffCents ?? 0))
}

function periodDays(bill: UtilityRecord): number {
  const s = Date.parse(bill.periodStart + 'T00:00:00')
  const e = Date.parse(bill.periodEnd + 'T00:00:00')
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return 30
  return Math.max(1, Math.round((e - s) / 86400000))
}

function monthlyFrom(bills: UtilityRecord[]): number {
  const cents = bills.reduce((sum, b) => sum + normalCents(b), 0)
  const days = bills.reduce((sum, b) => sum + periodDays(b), 0)
  return days > 0 ? Math.round((cents / days) * DAYS_PER_MONTH) : 0
}

export function forecastBills(records: UtilityRecord[], today: string): BillForecast {
  const byType = new Map<UtilityType, UtilityRecord[]>()
  for (const record of records) {
    const list = byType.get(record.utilityType) ?? []
    list.push(record)
    byType.set(record.utilityType, list)
  }

  const services: ServiceForecast[] = []
  for (const [utilityType, bills] of byType) {
    const sorted = [...bills].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd))
    const latest = sorted[sorted.length - 1]
    const monthlyCents = monthlyFrom(sorted)
    // Next bill estimate: monthly cost scaled to the latest period length.
    const nextBillCents = Math.round((monthlyCents / DAYS_PER_MONTH) * periodDays(latest))

    const upcomingBill = sorted
      .filter(b => b.dueDate && b.dueDate >= today)
      .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))[0]
    const upcoming = upcomingBill?.dueDate
      ? {
          dueDate: upcomingBill.dueDate,
          totalCents: upcomingBill.totalCents,
          daysUntil: Math.round(
            (Date.parse(upcomingBill.dueDate + 'T00:00:00') - Date.parse(today + 'T00:00:00')) /
              86400000
          )
        }
      : undefined

    // Learning check: what would previous bills have predicted for the latest?
    let lastVsForecastPercent: number | null = null
    if (sorted.length >= 2) {
      const predictedMonthly = monthlyFrom(sorted.slice(0, -1))
      const predicted = (predictedMonthly / DAYS_PER_MONTH) * periodDays(latest)
      if (predicted > 0) {
        lastVsForecastPercent = Math.round(((normalCents(latest) - predicted) / predicted) * 100)
      }
    }

    services.push({
      utilityType,
      bills: sorted.length,
      monthlyCents,
      nextBillCents,
      upcoming,
      lastVsForecastPercent,
      estimatedReading: Boolean(latest.estimated)
    })
  }

  services.sort((a, b) => b.monthlyCents - a.monthlyCents)
  const nextCharge = services
    .filter(s => s.upcoming)
    .map(s => ({ utilityType: s.utilityType, ...s.upcoming! }))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0]

  return {
    services,
    setAsideMonthlyCents: services.reduce((sum, s) => sum + s.monthlyCents, 0),
    nextCharge
  }
}
