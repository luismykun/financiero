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

export function toLocalDateStr(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`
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

export function monthlyEquivalent(amountCents: number, frequency: Frequency): number {
  if (frequency === 'quarterly') return Math.round(amountCents / 3)
  if (frequency === 'yearly') return Math.round(amountCents / 12)
  return Math.round(amountCents)
}

/**
 * Determines whether a monthly, quarterly, or yearly recurring rule falls due in `yearMonth`.
 */
export function isFixedDueInMonth(expense: FixedExpense, yearMonth: string): boolean {
  if (!expense.active) return false
  if (expense.startDate && expense.startDate.slice(0, 7) > yearMonth) return false
  if (expense.endDate && expense.endDate.slice(0, 7) < yearMonth) return false
  if (expense.skippedMonths?.includes(yearMonth)) return false

  const [, month] = yearMonth.split('-').map(Number)
  if (expense.frequency === 'monthly') return true
  const anchorMonth = expense.dueMonth ?? (Number(expense.startDate?.slice(5, 7)) || 1)
  if (expense.frequency === 'yearly') {
    return month === anchorMonth
  }
  return (((month - anchorMonth) % 3) + 3) % 3 === 0
}

export interface FixedObligationItem {
  expense: FixedExpense
  dueThisMonth: boolean
  dueAmountCents: number
  monthlyEquivalentCents: number
  isPaid: boolean
  isAutoSettled: boolean
  paidTransactionId?: number
  paidAmountCents: number
  remainingDueCents: number
  reserveContributionCents: number
  paymentDate: string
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
 * Computes fixed expense obligations for `yearMonth`.
 * - Never double-counts manual transactions linked to a recurring rule.
 * - Supports automatic monthly settlement (`autoPost === true` when `paymentDate <= todayStr`)
 *   so recurring commitments like Mutuo/Hipoteca apply every month without manual re-entry.
 */
export function getFixedObligationsForMonth(
  fixedExpenses: FixedExpense[],
  transactions: Transaction[],
  yearMonth: string,
  referenceDate?: Date
): FixedObligationsSummary {
  const monthTx = transactions.filter(t => t.date.startsWith(yearMonth) && t.type === 'expense')
  const daysInMonth = getDaysInMonth(yearMonth)
  const todayStr = referenceDate ? toLocalDateStr(referenceDate) : null

  const expenseRules = fixedExpenses.filter(
    e =>
      (e.kind ?? 'expense') === 'expense' &&
      e.active &&
      (!e.startDate || e.startDate.slice(0, 7) <= yearMonth) &&
      (!e.endDate || e.endDate.slice(0, 7) >= yearMonth) &&
      !e.skippedMonths?.includes(yearMonth)
  )

  const items: FixedObligationItem[] = expenseRules
    .map(expense => {
      const dueThisMonth = isFixedDueInMonth(expense, yearMonth)
      const eq = monthlyEquivalent(expense.amountCents, expense.frequency)
      const dueAmountCents = dueThisMonth ? expense.amountCents : 0
      const clampedDay = Math.min(Math.max(1, expense.paymentDay || 1), daysInMonth)
      const paymentDate = `${yearMonth}-${String(clampedDay).padStart(2, '0')}`

      const linkedTx = monthTx.find(
        t =>
          t.status === 'completed' &&
          (t.fixedExpenseId === expense.id ||
            (t.fixedExpenseId == null &&
              t.description.trim().toLowerCase() === expense.name.trim().toLowerCase() &&
              t.amountCents === expense.amountCents))
      )

      const autoSettled =
        !linkedTx &&
        dueThisMonth &&
        expense.autoPost === true &&
        todayStr !== null &&
        paymentDate <= todayStr

      const isPaid = Boolean(linkedTx) || autoSettled
      const paidAmountCents = linkedTx
        ? linkedTx.amountCents
        : autoSettled
          ? dueAmountCents
          : 0
      const remainingDueCents = dueThisMonth ? Math.max(0, dueAmountCents - paidAmountCents) : 0
      const reserveContributionCents = dueThisMonth ? 0 : eq

      return {
        expense,
        dueThisMonth,
        dueAmountCents,
        monthlyEquivalentCents: eq,
        isPaid,
        isAutoSettled: autoSettled,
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

export interface RecurringIncomeItem {
  rule: FixedExpense
  paymentDate: string
  amountCents: number
  isReceived: boolean
  isAutoSettled: boolean
  linkedTransactionId?: number
}

export function getRecurringIncomesForMonth(
  fixedExpenses: FixedExpense[],
  transactions: Transaction[],
  yearMonth: string,
  referenceDate = new Date()
): RecurringIncomeItem[] {
  const monthIncomes = transactions.filter(t => t.date.startsWith(yearMonth) && t.type === 'income')
  const daysInMonth = getDaysInMonth(yearMonth)
  const todayStr = toLocalDateStr(referenceDate)

  return fixedExpenses
    .filter(e => e.kind === 'income' && isFixedDueInMonth(e, yearMonth))
    .map(rule => {
      const clampedDay = Math.min(Math.max(1, rule.paymentDay || 1), daysInMonth)
      const paymentDate = `${yearMonth}-${String(clampedDay).padStart(2, '0')}`
      const linked = monthIncomes.find(
        t =>
          t.fixedExpenseId === rule.id ||
          (t.fixedExpenseId == null &&
            t.description.trim().toLowerCase() === rule.name.trim().toLowerCase() &&
            t.amountCents === rule.amountCents)
      )
      const autoSettled =
        !linked && (rule.autoPost ?? true) && paymentDate <= todayStr
      const isReceived = linked ? linked.status === 'completed' : autoSettled
      return {
        rule,
        paymentDate,
        amountCents: linked ? linked.amountCents : rule.amountCents,
        isReceived,
        isAutoSettled: autoSettled,
        linkedTransactionId: linked?.id
      }
    })
}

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
      !t.isInternalTransfer &&
      !t.recurring &&
      (t.id == null || !paidFixedTxIds.has(t.id))
  )
}

export interface UnifiedMovementItem {
  uid: string
  source: 'manual' | 'recurring'
  type: 'income' | 'expense'
  amountCents: number
  description: string
  category: string
  date: string
  state: 'completed' | 'auto_settled' | 'scheduled'
  frequency?: Frequency
  transaction?: Transaction
  recurringRule?: FixedExpense
}

/**
 * Builds the complete unified timeline of a month's movements:
 * combines manual transactions AND auto-projected recurring expenses/incomes (like Mutuo or Stipendio)
 * without duplicating any linked record.
 */
export function buildUnifiedMovementFeed(params: {
  yearMonth: string
  transactions: Transaction[]
  fixedExpenses: FixedExpense[]
  referenceDate?: Date
}): UnifiedMovementItem[] {
  const { yearMonth, transactions, fixedExpenses, referenceDate = new Date() } = params
  const fixedObs = getFixedObligationsForMonth(fixedExpenses, transactions, yearMonth, referenceDate)
  const recIncomes = getRecurringIncomesForMonth(fixedExpenses, transactions, yearMonth, referenceDate)

  const linkedRuleByTxId = new Map<number, FixedExpense>()
  for (const item of fixedObs.items) {
    if (item.paidTransactionId != null) linkedRuleByTxId.set(item.paidTransactionId, item.expense)
  }
  for (const inc of recIncomes) {
    if (inc.linkedTransactionId != null) linkedRuleByTxId.set(inc.linkedTransactionId, inc.rule)
  }

  const manualItems: UnifiedMovementItem[] = transactions
    .filter(t => t.date.startsWith(yearMonth))
    .map(tx => {
      const linkedRule = tx.id != null ? linkedRuleByTxId.get(tx.id) : undefined
      return {
        uid: `tx-${tx.id ?? tx.createdAt}`,
        source: linkedRule ? 'recurring' : 'manual',
        type: tx.type,
        amountCents: tx.amountCents,
        description: tx.description,
        category: tx.category,
        date: tx.date,
        state: tx.status === 'expected' ? 'scheduled' : 'completed',
        frequency: linkedRule?.frequency ?? tx.frequency,
        transaction: tx,
        recurringRule: linkedRule
      }
    })

  const virtualRecurringExpenses: UnifiedMovementItem[] = fixedObs.items
    .filter(item => item.dueThisMonth && item.paidTransactionId == null)
    .map(item => ({
      uid: `rec-exp-${item.expense.id}-${yearMonth}`,
      source: 'recurring',
      type: 'expense',
      amountCents: item.dueAmountCents,
      description: item.expense.name,
      category: item.expense.category,
      date: item.paymentDate,
      state: item.isAutoSettled ? 'auto_settled' : 'scheduled',
      frequency: item.expense.frequency,
      recurringRule: item.expense
    }))

  const virtualRecurringIncomes: UnifiedMovementItem[] = recIncomes
    .filter(inc => inc.linkedTransactionId == null)
    .map(inc => ({
      uid: `rec-inc-${inc.rule.id}-${yearMonth}`,
      source: 'recurring',
      type: 'income',
      amountCents: inc.amountCents,
      description: inc.rule.name,
      category: inc.rule.category,
      date: inc.paymentDate,
      state: inc.isAutoSettled ? 'auto_settled' : 'scheduled',
      frequency: inc.rule.frequency,
      recurringRule: inc.rule
    }))

  return [...manualItems, ...virtualRecurringExpenses, ...virtualRecurringIncomes].sort((a, b) => {
    // Sort by date descending, then manual newest first
    const cmp = b.date.localeCompare(a.date)
    if (cmp !== 0) return cmp
    return (b.transaction?.createdAt ?? 0) - (a.transaction?.createdAt ?? 0)
  })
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
  monthlyAvailableCents: number
  discretionaryPoolCents: number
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
  referenceDate?: Date
}): MonthlySummary {
  const { yearMonth, transactions, fixedExpenses, config, referenceDate } = params
  const monthTx = transactions.filter(t => t.date.startsWith(yearMonth))

  const recIncomes = getRecurringIncomesForMonth(
    fixedExpenses,
    transactions,
    yearMonth,
    referenceDate ?? new Date()
  )
  const linkedIncomeTxIds = new Set(
    recIncomes.map(r => r.linkedTransactionId).filter((id): id is number => id != null)
  )

  const manualReceivedIncome = monthTx
    .filter(t => t.type === 'income' && !t.isInternalTransfer && t.status === 'completed' && (t.id == null || !linkedIncomeTxIds.has(t.id)))
    .reduce((sum, t) => sum + t.amountCents, 0)

  const manualExpectedIncome = monthTx
    .filter(t => t.type === 'income' && !t.isInternalTransfer && t.status === 'expected' && (t.id == null || !linkedIncomeTxIds.has(t.id)))
    .reduce((sum, t) => sum + t.amountCents, 0)

  const recurringReceivedIncome = recIncomes
    .filter(r => r.isReceived)
    .reduce((sum, r) => sum + r.amountCents, 0)

  const recurringExpectedIncome = recIncomes
    .filter(r => !r.isReceived)
    .reduce((sum, r) => sum + r.amountCents, 0)

  const receivedIncomeCents = manualReceivedIncome + recurringReceivedIncome
  const expectedIncomeCents = manualExpectedIncome + recurringExpectedIncome
  const totalIncomeCents = receivedIncomeCents + expectedIncomeCents

  const fixedObligations = getFixedObligationsForMonth(
    fixedExpenses,
    transactions,
    yearMonth,
    referenceDate
  )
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
  if (fixedExpenses.filter(f => f.active && (f.kind ?? 'expense') === 'expense').length === 0) {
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

export function calculateSafeSpendingLimits(params: {
  summary: MonthlySummary
  transactions: Transaction[]
  config: FinancialConfig
  referenceDate?: Date
}): SafeSpendingLimits {
  const { summary, transactions, config, referenceDate = new Date() } = params
  const daysInMonth = getDaysInMonth(summary.yearMonth)

  const refYearMonth = toYearMonth(referenceDate)
  const currentDay =
    refYearMonth === summary.yearMonth
      ? referenceDate.getDate()
      : refYearMonth < summary.yearMonth
        ? 1
        : daysInMonth

  const daysRemainingInMonth = Math.max(1, daysInMonth - currentDay + 1)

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
    const payDay = Math.min(Math.max(1, config.nextIncomeDay || 1), 28)
    if (payDay > currentDay && summary.receivedIncomeCents === 0) {
      nextIncomeDayInMonth = payDay
      daysUntilNextIncome = Math.max(1, payDay - currentDay)
    } else {
      daysUntilNextIncome = daysRemainingInMonth + payDay - 1
    }
  }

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

  const hasReceivedIncome = summary.receivedIncomeCents > 0
  const cashUntilNextIncome =
    summary.receivedIncomeCents -
    summary.paidFixedCents -
    summary.variableSpentCents -
    upcomingBillsBeforeNextIncomeCents -
    summary.nonMonthlyReserveCents -
    summary.plannedReserveCents -
    summary.plannedSavingsCents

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

export const DEFAULT_CATEGORY_WEIGHTS: Record<VariableCategory, number> = {
  supermarket: 32,
  restaurants: 10,
  transport: 12,
  household: 10,
  shopping: 9,
  entertainment: 8,
  health: 7,
  unexpected: 5,
  pets: 5,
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

  const prevYM = getPreviousYearMonth(summary.yearMonth)
  const prevSummary = calculateMonthlySummary({
    yearMonth: prevYM,
    transactions,
    fixedExpenses,
    config,
    referenceDate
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

export function calculateCashFlowForecast(params: {
  yearMonth: string
  transactions: Transaction[]
  fixedExpenses: FixedExpense[]
  config: FinancialConfig
  referenceDate?: Date
}): CashFlowDayPoint[] {
  const { yearMonth, transactions, fixedExpenses, config, referenceDate } = params
  const daysInMonth = getDaysInMonth(yearMonth)
  const feed = buildUnifiedMovementFeed({ yearMonth, transactions, fixedExpenses, referenceDate })

  let runningBalance = 0
  const reserveFloorCents =
    (config.monthlyReserveContributionCents || 0) + (config.monthlySavingsTargetCents || 0)

  const points: CashFlowDayPoint[] = []
  for (let day = 1; day <= daysInMonth; day++) {
    const date = `${yearMonth}-${String(day).padStart(2, '0')}`
    const dayIncome = feed
      .filter(f => f.type === 'income' && f.date === date)
      .reduce((sum, f) => sum + f.amountCents, 0)

    const dayExpense = feed
      .filter(f => f.type === 'expense' && f.date === date)
      .reduce((sum, f) => sum + f.amountCents, 0)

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
