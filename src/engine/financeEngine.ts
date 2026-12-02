import type {
  BudgetSetting,
  FinancialConfig,
  FixedExpense,
  Frequency,
  Transaction,
  VariableCategory
} from '../types/models'
import { VARIABLE_CATEGORIES } from '../types/models'

export function toYearMonth(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function getPreviousYearMonth(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number)
  const d = new Date(y, m - 2, 1)
  return toYearMonth(d)
}

export function getDaysInMonth(yearMonth: string): number {
  const [y, m] = yearMonth.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}

export function shiftYearMonth(yearMonth: string, deltaMonths: number): string {
  const [y, m] = yearMonth.split('-').map(Number)
  const d = new Date(y, m - 1 + deltaMonths, 1)
  return toYearMonth(d)
}

/**
 * Converts a monthly, quarterly, or yearly amount into its monthly equivalent in integer cents.
 */
export function monthlyEquivalent(amountCents: number, frequency: Frequency): number {
  if (frequency === 'quarterly') return Math.round(amountCents / 3)
  if (frequency === 'yearly') return Math.round(amountCents / 12)
  return Math.round(amountCents)
}

/**
 * Determines whether a quarterly or yearly fixed expense actually falls due in the given YYYY-MM month.
 */
export function isFixedDueInMonth(expense: FixedExpense, yearMonth: string): boolean {
  if (!expense.active) return false
  if (expense.startDate && expense.startDate.slice(0, 7) > yearMonth) return false
  const [, month] = yearMonth.split('-').map(Number)
  if (expense.frequency === 'monthly') return true
  const anchorMonth = expense.dueMonth ?? (Number(expense.startDate?.slice(5, 7)) || 1)
  if (expense.frequency === 'yearly') {
    return month === anchorMonth
  }
  // quarterly: every 3 months from anchorMonth
  return ((month - anchorMonth) % 3 + 3) % 3 === 0
}

export interface FixedObligationItem {
  expense: FixedExpense
  dueThisMonth: boolean
  dueAmountCents: number // actual cash bill due this month (0 if non-monthly sinking reserve only)
  monthlyEquivalentCents: number // monthly budget commitment
  isPaid: boolean
  paidTransactionId?: number
  paidAmountCents: number
  remainingDueCents: number // cash still owed this month
  reserveContributionCents: number // sinking fund reserved for non-monthly bills not due this month
  paymentDate: string // YYYY-MM-DD
}

export interface FixedObligationsSummary {
  items: FixedObligationItem[]
  paidFixedCents: number
  upcomingFixedCents: number
  nonMonthlyReserveCents: number
  totalMonthlyCommitmentCents: number
  totalDueThisMonthCents: number
}

/**
 * Computes fixed obligations for a given month while strictly preventing double-counting
 * with transactions already recorded as paid for a fixed expense.
 */
export function getFixedObligationsForMonth(
  fixedExpenses: FixedExpense[],
  transactions: Transaction[],
  yearMonth: string
): FixedObligationsSummary {
  const monthTx = transactions.filter(t => t.date.startsWith(yearMonth) && t.type === 'expense')
  const daysInMonth = getDaysInMonth(yearMonth)

  const items: FixedObligationItem[] = fixedExpenses
    .filter(e => e.active && (!e.startDate || e.startDate.slice(0, 7) <= yearMonth))
    .map(expense => {
      const dueThisMonth = isFixedDueInMonth(expense, yearMonth)
      const eq = monthlyEquivalent(expense.amountCents, expense.frequency)
      const dueAmountCents = dueThisMonth ? expense.amountCents : 0
      const clampedDay = Math.min(Math.max(1, expense.paymentDay || 1), daysInMonth)
      const paymentDate = `${yearMonth}-${String(clampedDay).padStart(2, '0')}`

      // Match by explicit fixedExpenseId first, otherwise avoid double-count if identical paid entry exists
      const linkedTx = monthTx.find(
        t =>
          t.status === 'completed' &&
          (t.fixedExpenseId === expense.id ||
            (t.fixedExpenseId == null &&
              t.description.trim().toLowerCase() === expense.name.trim().toLowerCase() &&
              t.amountCents === expense.amountCents))
      )

      const isPaid = Boolean(linkedTx)
      const paidAmountCents = linkedTx ? linkedTx.amountCents : 0
      const remainingDueCents = dueThisMonth ? Math.max(0, dueAmountCents - paidAmountCents) : 0
      const reserveContributionCents = dueThisMonth ? 0 : eq

      return {
        expense,
        dueThisMonth,
        dueAmountCents,
        monthlyEquivalentCents: eq,
        isPaid,
        paidTransactionId: linkedTx?.id,
        paidAmountCents,
        remainingDueCents,
        reserveContributionCents,
        paymentDate
      }
    })
    .sort((a, b) => a.expense.paymentDay - b.expense.paymentDay)

  const paidFixedCents = items.reduce((sum, i) => sum + i.paidAmountCents, 0)
  const upcomingFixedCents = items.reduce((sum, i) => sum + i.remainingDueCents, 0)
  const nonMonthlyReserveCents = items.reduce((sum, i) => sum + i.reserveContributionCents, 0)
  const totalDueThisMonthCents = items.reduce((sum, i) => sum + i.dueAmountCents, 0)

  // Monthly commitment uses actual paid + upcoming for monthly bills, and monthly equivalent for non-monthly bills
  // (or full due if due this month and no prior sinking fund was accumulated — we track both clearly).
  const totalMonthlyCommitmentCents = paidFixedCents + upcomingFixedCents + nonMonthlyReserveCents

  return {
    items,
    paidFixedCents,
    upcomingFixedCents,
    nonMonthlyReserveCents,
    totalMonthlyCommitmentCents,
    totalDueThisMonthCents
  }
}

/**
 * Returns variable expenses for a month, strictly excluding transactions already linked to a fixed expense.
 */
export function getVariableTransactionsForMonth(
  transactions: Transaction[],
  fixedObligations: FixedObligationsSummary,
  yearMonth: string
): Transaction[] {
  const paidFixedTxIds = new Set(
    fixedObligations.items.map(i => i.paidTransactionId).filter((id): id is number => id != null)
  )
  return transactions.filter(
    t =>
      t.type === 'expense' &&
      t.date.startsWith(yearMonth) &&
      t.fixedExpenseId == null &&
      !t.recurring &&
      (t.id == null || !paidFixedTxIds.has(t.id))
  )
}

export interface MonthlySummary {
  yearMonth: string
  receivedIncomeCents: number
  expectedIncomeCents: number
  totalIncomeCents: number
  paidFixedCents: number
  upcomingFixedCents: number
  nonMonthlyReserveCents: number
  totalFixedCommitmentCents: number
  variableSpentCents: number
  plannedReserveCents: number
  plannedSavingsCents: number
  emergencyReserveCents: number
  /**
   * Monthly available money = Total expected+received income - Fixed commitments - Variable already spent - Planned reserves - Savings allocations
   */
  monthlyAvailableCents: number
  /**
   * Remaining discretionary budget before variable expenses (Total income - Fixed - Reserves - Savings)
   */
  discretionaryPoolCents: number
  /**
   * Cash genuinely available right now based ONLY on received income (never counts expected income or committed upcoming bills as spendable).
   */
  cashAvailableNowCents: number
  fixedObligations: FixedObligationsSummary
  dataConfidence: 'complete' | 'partial' | 'insufficient'
  uncertaintyNotes: string[]
}

export function calculateMonthlySummary(params: {
  yearMonth: string
  transactions: Transaction[]
  fixedExpenses: FixedExpense[]
  config: FinancialConfig
}): MonthlySummary {
  const { yearMonth, transactions, fixedExpenses, config } = params
  const monthTx = transactions.filter(t => t.date.startsWith(yearMonth))

  const receivedIncomeCents = monthTx
    .filter(t => t.type === 'income' && t.status === 'completed')
    .reduce((sum, t) => sum + t.amountCents, 0)

  const expectedIncomeCents = monthTx
    .filter(t => t.type === 'income' && t.status === 'expected')
    .reduce((sum, t) => sum + t.amountCents, 0)

  const totalIncomeCents = receivedIncomeCents + expectedIncomeCents

  const fixedObligations = getFixedObligationsForMonth(fixedExpenses, transactions, yearMonth)
  const variableTxs = getVariableTransactionsForMonth(transactions, fixedObligations, yearMonth)
  const variableSpentCents = variableTxs.reduce((sum, t) => sum + t.amountCents, 0)

  const plannedReserveCents = Math.max(0, config.monthlyReserveContributionCents || 0)
  const plannedSavingsCents = Math.max(0, config.monthlySavingsTargetCents || 0)
  const emergencyReserveCents = Math.max(0, config.emergencyReserveCents || 0)

  const discretionaryPoolCents =
    totalIncomeCents -
    fixedObligations.totalMonthlyCommitmentCents -
    plannedReserveCents -
    plannedSavingsCents

  const monthlyAvailableCents = discretionaryPoolCents - variableSpentCents

  const cashAvailableNowCents =
    receivedIncomeCents -
    fixedObligations.paidFixedCents -
    fixedObligations.upcomingFixedCents -
    fixedObligations.nonMonthlyReserveCents -
    variableSpentCents -
    plannedReserveCents -
    plannedSavingsCents

  const uncertaintyNotes: string[] = []
  if (totalIncomeCents === 0) {
    uncertaintyNotes.push('no_income_recorded')
  } else if (receivedIncomeCents === 0 && expectedIncomeCents > 0) {
    uncertaintyNotes.push('only_expected_income')
  }
  if (fixedExpenses.filter(f => f.active).length === 0) {
    uncertaintyNotes.push('no_fixed_expenses')
  }
  if (variableTxs.length === 0) {
    uncertaintyNotes.push('no_variable_expenses')
  }

  let dataConfidence: 'complete' | 'partial' | 'insufficient' = 'complete'
  if (totalIncomeCents === 0) {
    dataConfidence = 'insufficient'
  } else if (uncertaintyNotes.length > 0) {
    dataConfidence = 'partial'
  }

  return {
    yearMonth,
    receivedIncomeCents,
    expectedIncomeCents,
    totalIncomeCents,
    paidFixedCents: fixedObligations.paidFixedCents,
    upcomingFixedCents: fixedObligations.upcomingFixedCents,
    nonMonthlyReserveCents: fixedObligations.nonMonthlyReserveCents,
    totalFixedCommitmentCents: fixedObligations.totalMonthlyCommitmentCents,
    variableSpentCents,
    plannedReserveCents,
    plannedSavingsCents,
    emergencyReserveCents,
    monthlyAvailableCents,
    discretionaryPoolCents,
    cashAvailableNowCents,
    fixedObligations,
    dataConfidence,
    uncertaintyNotes
  }
}

export interface SafeSpendingLimits {
  dailySafeCents: number
  weeklySafeCents: number
  spendableUntilNextIncomeCents: number
  projectedMonthlySafeDailyCents: number
  deficitCents: number
  daysRemainingInMonth: number
  daysUntilNextIncome: number
  upcomingBillsBeforeNextIncomeCents: number
  usedConservativeCashBasis: boolean
  explanationCode: 'cash_on_hand' | 'projected_income' | 'deficit' | 'no_income'
}

/**
 * Intelligent safe spending calculator.
 * Does NOT naively divide remaining balance by days:
 * - Protects upcoming unpaid bills due before the next income date.
 * - Protects non-monthly sinking reserves, planned monthly reserve, and savings targets.
 * - Handles irregular or unreceived expected income conservatively while showing projected numbers transparently.
 * - Never returns negative daily/weekly spending limits; instead exposes `deficitCents`.
 */
export function calculateSafeSpendingLimits(params: {
  summary: MonthlySummary
  transactions: Transaction[]
  config: FinancialConfig
  referenceDate?: Date
}): SafeSpendingLimits {
  const { summary, transactions, config, referenceDate = new Date() } = params
  const [year, month] = summary.yearMonth.split('-').map(Number)
  const daysInMonth = getDaysInMonth(summary.yearMonth)

  const refYearMonth = toYearMonth(referenceDate)
  const currentDay =
    refYearMonth === summary.yearMonth
      ? referenceDate.getDate()
      : refYearMonth < summary.yearMonth
        ? 1
        : daysInMonth

  const daysRemainingInMonth = Math.max(1, daysInMonth - currentDay + 1)

  // Determine next expected income date
  const expectedIncomes = transactions
    .filter(t => t.type === 'income' && t.status === 'expected' && t.date.startsWith(summary.yearMonth))
    .map(t => Number(t.date.slice(8, 10)))
    .filter(day => day >= currentDay)
    .sort((a, b) => a - b)

  let daysUntilNextIncome: number
  let nextIncomeDayInMonth: number | null = null

  if (expectedIncomes.length > 0) {
    nextIncomeDayInMonth = expectedIncomes[0]
    daysUntilNextIncome = Math.max(1, nextIncomeDayInMonth - currentDay)
  } else {
    // Next income is on config.nextIncomeDay of next month (or remaining days of current month if later)
    const payDay = Math.min(Math.max(1, config.nextIncomeDay || 1), 28)
    if (payDay > currentDay && summary.receivedIncomeCents === 0) {
      nextIncomeDayInMonth = payDay
      daysUntilNextIncome = Math.max(1, payDay - currentDay)
    } else {
      daysUntilNextIncome = daysRemainingInMonth + payDay - 1
    }
  }

  // Bills due between today and the next income date (or end of month if no expected income later this month)
  const upcomingBillsBeforeNextIncomeCents = summary.fixedObligations.items
    .filter(item => {
      if (item.remainingDueCents <= 0) return false
      if (nextIncomeDayInMonth !== null) {
        return item.expense.paymentDay <= nextIncomeDayInMonth
      }
      return true
    })
    .reduce((sum, item) => sum + item.remainingDueCents, 0)

  if (summary.totalIncomeCents <= 0) {
    return {
      dailySafeCents: 0,
      weeklySafeCents: 0,
      spendableUntilNextIncomeCents: 0,
      projectedMonthlySafeDailyCents: 0,
      deficitCents: Math.max(0, -summary.monthlyAvailableCents),
      daysRemainingInMonth,
      daysUntilNextIncome,
      upcomingBillsBeforeNextIncomeCents,
      usedConservativeCashBasis: true,
      explanationCode: 'no_income'
    }
  }

  // Conservative spendable pool until next income based on RECEIVED cash minus bills due before next income
  const hasReceivedIncome = summary.receivedIncomeCents > 0
  const cashUntilNextIncome =
    summary.receivedIncomeCents -
    summary.paidFixedCents -
    summary.variableSpentCents -
    upcomingBillsBeforeNextIncomeCents -
    summary.nonMonthlyReserveCents -
    summary.plannedReserveCents -
    summary.plannedSavingsCents

  // If user has received cash, anchor today's safe spend to the minimum of:
  // 1) cash available until next income (so you don't spend tomorrow's rent!)
  // 2) monthlyAvailableCents (so you don't overspend the whole month's plan!)
  // If user only has expected income (e.g., start of month before payday), show conservative projection with flag.
  const usedConservativeCashBasis = hasReceivedIncome
  const effectivePool = hasReceivedIncome
    ? Math.min(cashUntilNextIncome, summary.monthlyAvailableCents)
    : summary.monthlyAvailableCents

  const projectedMonthlySafeDailyCents =
    summary.monthlyAvailableCents > 0
      ? Math.floor(summary.monthlyAvailableCents / daysRemainingInMonth)
      : 0

  if (effectivePool <= 0) {
    return {
      dailySafeCents: 0,
      weeklySafeCents: 0,
      spendableUntilNextIncomeCents: Math.max(0, cashUntilNextIncome),
      projectedMonthlySafeDailyCents,
      deficitCents: Math.abs(effectivePool),
      daysRemainingInMonth,
      daysUntilNextIncome,
      upcomingBillsBeforeNextIncomeCents,
      usedConservativeCashBasis,
      explanationCode: 'deficit'
    }
  }

  const horizonDays =
    nextIncomeDayInMonth !== null && hasReceivedIncome
      ? Math.max(1, Math.min(daysUntilNextIncome, daysRemainingInMonth))
      : daysRemainingInMonth

  const dailySafeCents = Math.floor(effectivePool / horizonDays)
  const weeklySafeCents = Math.min(effectivePool, dailySafeCents * Math.min(7, horizonDays))

  return {
    dailySafeCents,
    weeklySafeCents,
    spendableUntilNextIncomeCents: Math.max(0, effectivePool),
    projectedMonthlySafeDailyCents,
    deficitCents: 0,
    daysRemainingInMonth,
    daysUntilNextIncome,
    upcomingBillsBeforeNextIncomeCents,
    usedConservativeCashBasis,
    explanationCode: usedConservativeCashBasis ? 'cash_on_hand' : 'projected_income'
  }
}

/**
 * Default intelligent allocation weights across the 9 variable budget categories.
 * Sum = 100.
 */
export const DEFAULT_CATEGORY_WEIGHTS: Record<VariableCategory, number> = {
  supermarket: 32,
  restaurants: 10,
  transport: 12,
  household: 10,
  shopping: 9,
  entertainment: 8,
  health: 7,
  unexpected: 7,
  savings: 5
}

export interface CategoryBudgetStatus {
  category: VariableCategory
  recommendedMonthlyCents: number
  rolloverCents: number
  effectiveMonthlyCents: number
  recommendedWeeklyCents: number
  recommendedDailyCents: number
  actualSpentCents: number
  remainingCents: number
  endOfMonthForecastCents: number
  percentUsed: number
  status: 'ok' | 'warning' | 'overrun'
  isCustom: boolean
}

export function calculateCategoryBudgets(params: {
  summary: MonthlySummary
  transactions: Transaction[]
  fixedExpenses: FixedExpense[]
  budgetSettings: BudgetSetting[]
  config: FinancialConfig
  referenceDate?: Date
}): CategoryBudgetStatus[] {
  const { summary, transactions, fixedExpenses, budgetSettings, config, referenceDate = new Date() } = params
  const settingsMap = new Map(budgetSettings.map(s => [s.category, s]))
  const daysInMonth = getDaysInMonth(summary.yearMonth)
  const refYM = toYearMonth(referenceDate)
  const elapsedDays =
    refYM === summary.yearMonth
      ? Math.max(1, referenceDate.getDate())
      : refYM > summary.yearMonth
        ? daysInMonth
        : 1

  const variableTxs = getVariableTransactionsForMonth(
    transactions,
    summary.fixedObligations,
    summary.yearMonth
  )

  // Previous month spending for rollover calculations
  const prevYM = getPreviousYearMonth(summary.yearMonth)
  const prevSummary = calculateMonthlySummary({
    yearMonth: prevYM,
    transactions,
    fixedExpenses,
    config
  })
  const prevVariableTxs = getVariableTransactionsForMonth(
    transactions,
    prevSummary.fixedObligations,
    prevYM
  )

  const allocatablePool = Math.max(0, summary.discretionaryPoolCents)
  const prevAllocatablePool = Math.max(0, prevSummary.discretionaryPoolCents)

  return VARIABLE_CATEGORIES.map(category => {
    const setting = settingsMap.get(category)
    const weight = DEFAULT_CATEGORY_WEIGHTS[category]

    const defaultRecommended =
      category === 'savings' && config.monthlySavingsTargetCents > 0
        ? config.monthlySavingsTargetCents
        : Math.round((allocatablePool * weight) / 100)

    const isCustom = setting?.customMonthlyCents != null
    const recommendedMonthlyCents = isCustom
      ? Math.max(0, setting!.customMonthlyCents!)
      : defaultRecommended

    // Rollover rule: if enabled and previous month had income data, carry over unused positive balance (capped at 50% of monthly budget to keep realism)
    let rolloverCents = 0
    const rolloverOn = setting ? setting.rolloverEnabled : config.rolloverDefault
    if (rolloverOn && prevSummary.totalIncomeCents > 0) {
      const prevBudget = isCustom
        ? Math.max(0, setting!.customMonthlyCents!)
        : Math.round((prevAllocatablePool * weight) / 100)
      const prevSpent = prevVariableTxs
        .filter(t => t.category === category)
        .reduce((sum, t) => sum + t.amountCents, 0)
      const unused = prevBudget - prevSpent
      if (unused > 0) {
        rolloverCents = Math.min(unused, Math.round(recommendedMonthlyCents * 0.5))
      }
    }

    const effectiveMonthlyCents = recommendedMonthlyCents + rolloverCents
    const actualSpentCents = variableTxs
      .filter(t => t.category === category)
      .reduce((sum, t) => sum + t.amountCents, 0)

    const remainingCents = effectiveMonthlyCents - actualSpentCents
    const recommendedDailyCents = Math.floor(effectiveMonthlyCents / daysInMonth)
    const recommendedWeeklyCents = Math.round((effectiveMonthlyCents * 7) / daysInMonth)

    // Forecast at end of month: smooth early-month extrapolation (days 1-3 blend with budget pace to prevent 30x spikes on day 1)
    let endOfMonthForecastCents = actualSpentCents
    if (refYM === summary.yearMonth) {
      if (elapsedDays >= 4) {
        endOfMonthForecastCents = Math.round((actualSpentCents / elapsedDays) * daysInMonth)
      } else {
        const remainingDays = daysInMonth - elapsedDays
        const expectedRemaining = Math.round((effectiveMonthlyCents / daysInMonth) * remainingDays)
        endOfMonthForecastCents = actualSpentCents + expectedRemaining
      }
    }

    const percentUsed =
      effectiveMonthlyCents > 0
        ? Math.round((actualSpentCents / effectiveMonthlyCents) * 100)
        : actualSpentCents > 0
          ? 100
          : 0

    let status: 'ok' | 'warning' | 'overrun' = 'ok'
    if (actualSpentCents > effectiveMonthlyCents && effectiveMonthlyCents > 0) {
      status = 'overrun'
    } else if (actualSpentCents > 0 && effectiveMonthlyCents === 0) {
      status = 'overrun'
    } else if (percentUsed >= 80) {
      status = 'warning'
    }

    return {
      category,
      recommendedMonthlyCents,
      rolloverCents,
      effectiveMonthlyCents,
      recommendedWeeklyCents,
      recommendedDailyCents,
      actualSpentCents,
      remainingCents,
      endOfMonthForecastCents,
      percentUsed,
      status,
      isCustom
    }
  })
}

export interface AffordabilitySimulation {
  purchaseCents: number
  verdict: 'affordable' | 'tight' | 'not_recommended'
  remainingMonthlyAfterCents: number
  newDailySafeCents: number
  dailyDropCents: number
  touchesReserve: boolean
  reasonCode: 'within_margin' | 'reduces_daily_tight' | 'exceeds_available' | 'touches_emergency'
}

/**
 * Answers: "Can I afford an unexpected purchase of X?"
 */
export function simulateAffordability(
  purchaseCents: number,
  summary: MonthlySummary,
  limits: SafeSpendingLimits
): AffordabilitySimulation {
  const remainingMonthlyAfterCents = summary.monthlyAvailableCents - purchaseCents
  const newPool = Math.max(0, limits.spendableUntilNextIncomeCents - purchaseCents)
  const newDailySafeCents =
    limits.daysRemainingInMonth > 0 ? Math.floor(newPool / limits.daysRemainingInMonth) : 0
  const dailyDropCents = Math.max(0, limits.dailySafeCents - newDailySafeCents)
  const touchesReserve = remainingMonthlyAfterCents < 0

  if (remainingMonthlyAfterCents < 0) {
    const coveredByEmergency =
      summary.emergencyReserveCents > 0 &&
      Math.abs(remainingMonthlyAfterCents) <= summary.emergencyReserveCents
    return {
      purchaseCents,
      verdict: 'not_recommended',
      remainingMonthlyAfterCents,
      newDailySafeCents: 0,
      dailyDropCents,
      touchesReserve: true,
      reasonCode: coveredByEmergency ? 'touches_emergency' : 'exceeds_available'
    }
  }

  // If purchase uses more than 60% of remaining spendable pool, mark as 'tight'
  const shareOfPool =
    limits.spendableUntilNextIncomeCents > 0
      ? purchaseCents / limits.spendableUntilNextIncomeCents
      : 1

  if (shareOfPool > 0.6 || newDailySafeCents < 500) {
    return {
      purchaseCents,
      verdict: 'tight',
      remainingMonthlyAfterCents,
      newDailySafeCents,
      dailyDropCents,
      touchesReserve,
      reasonCode: 'reduces_daily_tight'
    }
  }

  return {
    purchaseCents,
    verdict: 'affordable',
    remainingMonthlyAfterCents,
    newDailySafeCents,
    dailyDropCents,
    touchesReserve: false,
    reasonCode: 'within_margin'
  }
}

/**
 * Detects potential duplicate transactions (same type, identical amount, within ±2 days, same category or matching text).
 */
export function detectDuplicateTransaction(
  candidate: Pick<Transaction, 'type' | 'amountCents' | 'date' | 'category' | 'description'>,
  existing: Transaction[]
): Transaction | null {
  const candTime = new Date(candidate.date + 'T12:00:00').getTime()
  const twoDaysMs = 2 * 24 * 60 * 60 * 1000
  const candDesc = candidate.description.trim().toLowerCase()

  for (const tx of existing) {
    if (tx.type !== candidate.type) continue
    if (tx.amountCents !== candidate.amountCents) continue
    const txTime = new Date(tx.date + 'T12:00:00').getTime()
    if (Math.abs(candTime - txTime) > twoDaysMs) continue
    const sameCategory = tx.category === candidate.category
    const sameDesc = tx.description.trim().toLowerCase() === candDesc && candDesc.length > 0
    if (sameCategory || sameDesc) {
      return tx
    }
  }
  return null
}

export interface CashFlowDayPoint {
  day: number
  date: string
  balanceCents: number
  incomeCents: number
  expenseCents: number
  reserveFloorCents: number
}

/**
 * Builds a day-by-day cash-flow projection for the month, incorporating recorded income/expenses
 * AND upcoming scheduled fixed bills on their payment day.
 */
export function calculateCashFlowForecast(params: {
  yearMonth: string
  transactions: Transaction[]
  fixedExpenses: FixedExpense[]
  config: FinancialConfig
}): CashFlowDayPoint[] {
  const { yearMonth, transactions, fixedExpenses, config } = params
  const daysInMonth = getDaysInMonth(yearMonth)
  const fixedObligations = getFixedObligationsForMonth(fixedExpenses, transactions, yearMonth)
  const monthTx = transactions.filter(t => t.date.startsWith(yearMonth))

  let runningBalance = 0
  const reserveFloorCents =
    (config.monthlyReserveContributionCents || 0) + (config.monthlySavingsTargetCents || 0)

  const points: CashFlowDayPoint[] = []
  for (let day = 1; day <= daysInMonth; day++) {
    const date = `${yearMonth}-${String(day).padStart(2, '0')}`
    const dayIncome = monthTx
      .filter(t => t.type === 'income' && t.date === date)
      .reduce((sum, t) => sum + t.amountCents, 0)

    const dayRecordedExpense = monthTx
      .filter(t => t.type === 'expense' && t.date === date)
      .reduce((sum, t) => sum + t.amountCents, 0)

    const dayUpcomingFixed = fixedObligations.items
      .filter(i => i.paymentDate === date && i.remainingDueCents > 0)
      .reduce((sum, i) => sum + i.remainingDueCents, 0)

    const dayExpense = dayRecordedExpense + dayUpcomingFixed
    runningBalance += dayIncome - dayExpense

    points.push({
      day,
      date,
      balanceCents: runningBalance,
      incomeCents: dayIncome,
      expenseCents: dayExpense,
      reserveFloorCents
    })
  }
  return points
}
