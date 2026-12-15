import { describe, expect, it } from 'vitest'
import { forecastBills, normalCents } from './billForecast'
import type { UtilityRecord } from '../types/models'

function bill(partial: Partial<UtilityRecord>): UtilityRecord {
  return {
    utilityType: 'electricity',
    periodStart: '2026-01-01',
    periodEnd: '2026-01-31',
    consumption: 100,
    unit: 'kWh',
    unitPriceCents: 20,
    fixedChargeCents: 1000,
    totalCents: 3000,
    createdAt: 0,
    ...partial
  }
}

describe('billForecast', () => {
  it('excludes one-off costs from the normal monthly cost', () => {
    const first = bill({ totalCents: 40000, oneOffCents: 30000 }) // activation etc.
    expect(normalCents(first)).toBe(10000)
    const forecast = forecastBills([first], '2026-02-01')
    // 100 EUR over 30 days -> about 101 EUR/month, not 400.
    expect(forecast.setAsideMonthlyCents).toBeGreaterThan(9000)
    expect(forecast.setAsideMonthlyCents).toBeLessThan(11000)
  })

  it('sums services and finds the next known charge', () => {
    const forecast = forecastBills(
      [
        bill({ utilityType: 'gas', totalCents: 12000, dueDate: '2026-02-10' }),
        bill({ utilityType: 'internet', totalCents: 2000, dueDate: '2026-02-05' }),
        bill({ utilityType: 'water', totalCents: 3000, dueDate: '2026-01-15' })
      ],
      '2026-02-01'
    )
    expect(forecast.services).toHaveLength(3)
    expect(forecast.nextCharge?.utilityType).toBe('internet')
    expect(forecast.nextCharge?.daysUntil).toBe(4)
    expect(forecast.setAsideMonthlyCents).toBe(
      forecast.services.reduce((s, x) => s + x.monthlyCents, 0)
    )
  })

  it('compares the latest bill with what previous bills predicted', () => {
    const forecast = forecastBills(
      [
        bill({ periodStart: '2026-01-01', periodEnd: '2026-01-31', totalCents: 3000 }),
        bill({ periodStart: '2026-02-01', periodEnd: '2026-03-03', totalCents: 4500 })
      ],
      '2026-03-10'
    )
    expect(forecast.services[0].lastVsForecastPercent).toBe(50)
  })

  it('handles no bills', () => {
    const forecast = forecastBills([], '2026-02-01')
    expect(forecast.setAsideMonthlyCents).toBe(0)
    expect(forecast.nextCharge).toBeUndefined()
  })
})
