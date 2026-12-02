import { describe, it, expect } from 'vitest'
import { calculateAvailable, monthlyEquivalent, safeLimits, toCents } from './finance'

describe('cálculos financieros', () => {
  it('calcula disponible sin presentar reservas como gastables', () => {
    expect(calculateAvailable({ incomeCents: 250000, fixedCents: 90000, variableCents: 30000, reserveCents: 50000, savingsCents: 10000 })).toBe(70000)
  })
  it('convierte importes a céntimos sin errores decimales', () => expect(toCents(19.99)).toBe(1999))
  it('calcula equivalentes mensuales', () => {
    expect(monthlyEquivalent(120000, 'yearly')).toBe(10000)
    expect(monthlyEquivalent(30000, 'quarterly')).toBe(10000)
  })
  it('nunca ofrece límites negativos', () => {
    expect(safeLimits(-1000, new Date(2026, 11, 15)).dailyCents).toBeLessThanOrEqual(0)
  })
})
