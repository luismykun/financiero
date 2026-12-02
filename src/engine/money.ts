import type { Language } from '../types/models'

/**
 * Converts a decimal currency amount into integer cents using rounding safe against IEEE-754 drift.
 */
export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) return 0
  return Math.round((amount + Math.sign(amount) * Number.EPSILON) * 100)
}

/**
 * Parses a localized user string (e.g. "1.234,50" or "19.99") into integer cents.
 */
export function parseAmountToCents(raw: string): number {
  const cleaned = raw.trim().replace(/\s+/g, '').replace(/€/g, '')
  if (!cleaned) return 0
  // Handle European format like 1.250,50 vs US format 1250.50
  const hasComma = cleaned.includes(',')
  const hasDot = cleaned.includes('.')
  let normalized = cleaned
  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.')
    } else {
      normalized = cleaned.replace(/,/g, '')
    }
  } else if (hasComma) {
    normalized = cleaned.replace(',', '.')
  }
  const num = Number(normalized)
  if (!Number.isFinite(num)) return 0
  return toCents(num)
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100
}

export function formatMoney(cents: number, lang: Language = 'es'): string {
  const locale = lang === 'it' ? 'it-IT' : 'es-ES'
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(fromCents(cents))
}

export function formatMoneyCompact(cents: number, lang: Language = 'es'): string {
  const locale = lang === 'it' ? 'it-IT' : 'es-ES'
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0
  }).format(fromCents(cents))
}

export function centsToInput(cents: number): string {
  return (Math.round(cents) / 100).toFixed(2).replace('.', ',')
}

export function percentChange(current: number, previous: number): number | null {
  if (previous <= 0) return null
  return Math.round(((current - previous) / previous) * 100)
}
