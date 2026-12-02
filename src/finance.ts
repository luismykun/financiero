export const toCents = (amount: number) => Math.round((Number(amount) + Number.EPSILON) * 100)
export const fromCents = (cents: number) => cents / 100
export const money = (cents: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(fromCents(cents))
export const euroInput = (cents: number) => (cents / 100).toFixed(2)

export type FinanceInput = {
  incomeCents: number
  fixedCents: number
  variableCents: number
  reserveCents?: number
  savingsCents?: number
}

export type Frequency = 'monthly' | 'quarterly' | 'yearly'

export function calculateAvailable({ incomeCents, fixedCents, variableCents, reserveCents = 0, savingsCents = 0 }: FinanceInput) {
  return incomeCents - fixedCents - variableCents - reserveCents - savingsCents
}

export function monthlyEquivalent(amountCents: number, frequency: Frequency) {
  if (frequency === 'quarterly') return Math.round(amountCents / 3)
  if (frequency === 'yearly') return Math.round(amountCents / 12)
  return amountCents
}

export function safeLimits(availableCents: number, date = new Date()) {
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0)
  const daysRemaining = Math.max(1, end.getDate() - date.getDate() + 1)
  return { dailyCents: Math.floor(availableCents / daysRemaining), weeklyCents: Math.floor(availableCents / Math.max(1, daysRemaining / 7)) }
}
