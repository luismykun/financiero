import type {
  BudgetSetting,
  FinancialConfig,
  FixedExpense,
  Language,
  Transaction,
  UtilityRecord,
  VariableCategory
} from '../types/models'
import {
  calculateCategoryBudgets,
  calculateMonthlySummary,
  calculateSafeSpendingLimits,
  getPreviousYearMonth,
  getVariableTransactionsForMonth,
  type CategoryBudgetStatus,
  type MonthlySummary,
  type SafeSpendingLimits
} from './financeEngine'
import { formatMoney, percentChange } from './money'
import { getCategoryLabel } from '../i18n/translations'

export type InsightClassification =
  | 'real_problem'
  | 'temporary_variation'
  | 'insufficient_data'
  | 'positive'

export type InsightSeverity = 'high' | 'medium' | 'info' | 'positive'

export interface FinancialInsight {
  id: string
  severity: InsightSeverity
  classification: InsightClassification
  title: string
  whatHappened: string
  whyItMatters: string
  amountCents: number
  action: string
  estimatedImpact: string
  category?: VariableCategory
}

/**
 * Generates grounded, transparent, explainable financial recommendations derived strictly
 * from recorded data. Never invents insights and explicitly declares insufficient history.
 */
export function generateFinancialInsights(params: {
  yearMonth: string
  transactions: Transaction[]
  fixedExpenses: FixedExpense[]
  budgetSettings: BudgetSetting[]
  utilities: UtilityRecord[]
  config: FinancialConfig
  lang?: Language
  referenceDate?: Date
  summary?: MonthlySummary
  limits?: SafeSpendingLimits
  categoryBudgets?: CategoryBudgetStatus[]
}): FinancialInsight[] {
  const {
    yearMonth,
    transactions,
    fixedExpenses,
    budgetSettings,
    utilities,
    config,
    lang = 'es',
    referenceDate = new Date()
  } = params

  const isIt = lang === 'it'
  const summary =
    params.summary ??
    calculateMonthlySummary({ yearMonth, transactions, fixedExpenses, config })
  const limits =
    params.limits ??
    calculateSafeSpendingLimits({ summary, transactions, config, referenceDate })
  const budgets =
    params.categoryBudgets ??
    calculateCategoryBudgets({
      summary,
      transactions,
      fixedExpenses,
      budgetSettings,
      config,
      referenceDate
    })

  const insights: FinancialInsight[] = []

  // 1. Check data sufficiency first — never fabricate insights when data is missing
  const distinctMonths = new Set(transactions.map(t => t.date.slice(0, 7)))
  if (summary.totalIncomeCents === 0) {
    insights.push({
      id: 'insufficient-no-income',
      severity: 'info',
      classification: 'insufficient_data',
      title: isIt
        ? 'Dati insufficienti: nessun reddito registrato questo mese'
        : 'Datos insuficientes: sin ingresos registrados este mes',
      whatHappened: isIt
        ? 'Non risultano entrate ricevute o previste per questo mese.'
        : 'No hay ingresos recibidos ni esperados registrados para este mes.',
      whyItMatters: isIt
        ? 'Senza conoscere il reddito mensile, CASA non può stimare un limite giornaliero sicuro né budget realistici.'
        : 'Sin conocer los ingresos del mes, CASA no puede calcular un límite diario seguro ni presupuestos realistas.',
      amountCents: 0,
      action: isIt
        ? 'Registra il tuo stipendio o le entrate previste dalla schermata iniziale.'
        : 'Registra tu nómina o ingresos esperados desde el botón rápido de Ingreso.',
      estimatedImpact: isIt
        ? 'Attiva limiti giornalieri/settimanali precisi e previsioni di cassa.'
        : 'Activa los límites diarios/semanales seguros y la previsión de flujo de caja.'
    })
  }

  // 2. Deficit / commitments exceed income (Real problem)
  if (limits.deficitCents > 0 && summary.totalIncomeCents > 0) {
    insights.push({
      id: 'real-deficit',
      severity: 'high',
      classification: 'real_problem',
      title: isIt
        ? 'I tuoi impegni superano il margine disponibile'
        : 'Tus compromisos superan el margen disponible',
      whatHappened: isIt
        ? `Tra spese fisse, variabili, riserve e risparmio c'è uno scoperto di ${formatMoney(limits.deficitCents, lang)}.`
        : `Entre gastos fijos, variables, reservas y ahorro hay un déficit de ${formatMoney(limits.deficitCents, lang)}.`,
      whyItMatters: isIt
        ? 'Continuare a spendere eroderà la riserva di emergenza o lascerà scoperte bollette imminenti.'
        : 'Seguir gastando reducirá tu reserva de emergencia o dejará recibos próximos sin cubrir.',
      amountCents: limits.deficitCents,
      action: isIt
        ? 'Sospendi le spese discrezionali e rivedi le categorie con sforamento o l’obiettivo di risparmio temporaneo.'
        : 'Frena compras discrecionales esta semana y revisa las categorías excedidas o el ahorro planificado.',
      estimatedImpact: isIt
        ? `Evita un disavanzo di ${formatMoney(limits.deficitCents, lang)} questo mese.`
        : `Evita un descubierto de ${formatMoney(limits.deficitCents, lang)} este mes.`
    })
  } else if (summary.totalIncomeCents > 0) {
    // 3. Safe discretionary available until next income
    insights.push({
      id: 'safe-until-income',
      severity: 'positive',
      classification: 'positive',
      title: isIt
        ? `Hai ${formatMoney(limits.spendableUntilNextIncomeCents, lang)} disponibili fino al prossimo reddito`
        : `Tienes ${formatMoney(limits.spendableUntilNextIncomeCents, lang)} disponibles hasta tu próximo ingreso`,
      whatHappened: isIt
        ? `Dopo aver accantonato ${formatMoney(limits.upcomingBillsBeforeNextIncomeCents, lang)} per bollette imminenti e le tue riserve, il margine reale è ${formatMoney(limits.spendableUntilNextIncomeCents, lang)}.`
        : `Tras reservar ${formatMoney(limits.upcomingBillsBeforeNextIncomeCents, lang)} para recibos pendientes y tus reservas, tu margen real es ${formatMoney(limits.spendableUntilNextIncomeCents, lang)}.`,
      whyItMatters: isIt
        ? `Corrisponde a ${formatMoney(limits.dailySafeCents, lang)} al giorno per i prossimi ${limits.daysUntilNextIncome} giorni.`
        : `Equivale a ${formatMoney(limits.dailySafeCents, lang)} al día durante los próximos ${limits.daysUntilNextIncome} días.`,
      amountCents: limits.spendableUntilNextIncomeCents,
      action: isIt
        ? `Mantieni la spesa settimanale sotto ${formatMoney(limits.weeklySafeCents, lang)}.`
        : `Mantén tu gasto semanal por debajo de ${formatMoney(limits.weeklySafeCents, lang)}.`,
      estimatedImpact: isIt
        ? 'Arrivi a fine mese senza intaccare le riserve.'
        : 'Llegas a fin de mes sin tocar tus reservas ni descuadrar recibos.'
    })
  }

  // 4. Category budget warnings & overruns
  for (const b of budgets) {
    if (b.category === 'savings') continue
    const catName = getCategoryLabel(b.category, lang)
    if (b.status === 'overrun' && b.actualSpentCents > 0) {
      const overBy = b.actualSpentCents - b.effectiveMonthlyCents
      const suggestedTrim = Math.max(1000, Math.round(overBy / 2))
      insights.push({
        id: `overrun-${b.category}`,
        severity: 'high',
        classification: 'real_problem',
        title: isIt
          ? `Budget superato in ${catName}`
          : `Has superado tu presupuesto en ${catName}`,
        whatHappened: isIt
          ? `Hai speso ${formatMoney(b.actualSpentCents, lang)} su un budget consigliato di ${formatMoney(b.effectiveMonthlyCents, lang)} (+${formatMoney(overBy, lang)}).`
          : `Has gastado ${formatMoney(b.actualSpentCents, lang)} frente a un presupuesto de ${formatMoney(b.effectiveMonthlyCents, lang)} (+${formatMoney(overBy, lang)}).`,
        whyItMatters: isIt
          ? 'Questo eccesso riduce direttamente il margine delle altre categorie o del risparmio.'
          : 'Este exceso reduce directamente el margen del resto de categorías o de tu ahorro.',
        amountCents: overBy,
        action: isIt
          ? `Riduci ${catName} di ${formatMoney(suggestedTrim, lang)} al mese a partire da subito.`
          : `Reduce ${catName} en ${formatMoney(suggestedTrim, lang)} al mes desde hoy.`,
        estimatedImpact: isIt
          ? `Aumenterebbe il tuo risparmio annuale di ${formatMoney(suggestedTrim * 12, lang)}.`
          : `Aumentaría tu ahorro anual en ${formatMoney(suggestedTrim * 12, lang)}.`,
        category: b.category
      })
    } else if (b.status === 'warning' && b.effectiveMonthlyCents > 0) {
      insights.push({
        id: `warning-${b.category}`,
        severity: 'medium',
        classification: 'temporary_variation',
        title: isIt
          ? `Ti stai avvicinando al limite di ${catName}`
          : `Te estás acercando al límite mensual de ${catName}`,
        whatHappened: isIt
          ? `Hai già utilizzato il ${b.percentUsed}% del budget di ${catName} (${formatMoney(b.actualSpentCents, lang)} di ${formatMoney(b.effectiveMonthlyCents, lang)}).`
          : `Ya has consumido el ${b.percentUsed}% del presupuesto de ${catName} (${formatMoney(b.actualSpentCents, lang)} de ${formatMoney(b.effectiveMonthlyCents, lang)}).`,
        whyItMatters: isIt
          ? `Al ritmo attuale finirai il mese intorno a ${formatMoney(b.endOfMonthForecastCents, lang)}.`
          : `Al ritmo actual cerrarías el mes cerca de ${formatMoney(b.endOfMonthForecastCents, lang)}.`,
        amountCents: b.remainingCents,
        action: isIt
          ? `Limita i prossimi acquisti in ${catName} ai ${formatMoney(b.remainingCents, lang)} rimanenti.`
          : `Ajusta las compras restantes en ${catName} a los ${formatMoney(b.remainingCents, lang)} disponibles.`,
        estimatedImpact: isIt
          ? 'Eviti di sforare il budget mensile della categoria.'
          : 'Evitas desbordar el presupuesto mensual de esta categoría.',
        category: b.category
      })
    }
  }

  // 5. Discretionary share check (e.g., restaurants or shopping eating > 22% of discretionary pool)
  const discretionaryTargets: VariableCategory[] = ['restaurants', 'shopping', 'entertainment']
  if (summary.discretionaryPoolCents > 0) {
    for (const cat of discretionaryTargets) {
      const item = budgets.find(b => b.category === cat)
      if (!item || item.actualSpentCents < 3000) continue
      const sharePct = Math.round((item.actualSpentCents / summary.discretionaryPoolCents) * 100)
      if (sharePct >= 22) {
        const catName = getCategoryLabel(cat, lang)
        const trimMonthly = Math.max(2000, Math.round(item.actualSpentCents * 0.25))
        insights.push({
          id: `share-${cat}`,
          severity: 'medium',
          classification: 'real_problem',
          title: isIt
            ? `${catName} consuma il ${sharePct}% del tuo budget discrezionale`
            : `${catName} consume el ${sharePct}% de tu presupuesto discrecional`,
          whatHappened: isIt
            ? `Hai destinato ${formatMoney(item.actualSpentCents, lang)} a ${catName}, una quota elevata rispetto al margine libero mensile.`
            : `Has destinado ${formatMoney(item.actualSpentCents, lang)} a ${catName}, una proporción alta de tu presupuesto libre.`,
          whyItMatters: isIt
            ? 'Sottrae risorse a spese essenziali, imprevisti e risparmio di lungo periodo.'
            : 'Resta margen a alimentación, imprevistos y capacidad de ahorro.',
          amountCents: item.actualSpentCents,
          action: isIt
            ? `Taglia questa categoria di ${formatMoney(trimMonthly, lang)} al mese pianificando meglio le uscite.`
            : `Reducir esta categoría en ${formatMoney(trimMonthly, lang)} al mes equilibraría tu presupuesto.`,
          estimatedImpact: isIt
            ? `Risparmio annuo stimato: ${formatMoney(trimMonthly * 12, lang)}.`
            : `Ahorro anual estimado: ${formatMoney(trimMonthly * 12, lang)}.`,
          category: cat
        })
      }
    }
  }

  // 6. Month-over-month comparison (requires at least previous month data!)
  const prevYM = getPreviousYearMonth(yearMonth)
  const prevSummary = calculateMonthlySummary({
    yearMonth: prevYM,
    transactions,
    fixedExpenses,
    config
  })
  const prevVars = getVariableTransactionsForMonth(transactions, prevSummary.fixedObligations, prevYM)
  const currVars = getVariableTransactionsForMonth(transactions, summary.fixedObligations, yearMonth)

  if (prevVars.length === 0 || distinctMonths.size < 2) {
    insights.push({
      id: 'insufficient-history',
      severity: 'info',
      classification: 'insufficient_data',
      title: isIt
        ? 'Storico mensile ancora limitato'
        : 'Historial mensual aún insuficiente para comparar tendencias',
      whatHappened: isIt
        ? 'Non ci sono ancora almeno due mesi completi di movimenti per confronti affidabili.'
        : 'Todavía no hay al menos dos meses de movimientos para comparar hábitos con fiabilidad.',
      whyItMatters: isIt
        ? 'CASA non inventa mai statistiche: attende dati reali prima di segnalare variazioni di abitudine.'
        : 'CASA nunca inventa tendencias: necesita datos reales de varios meses antes de detectar cambios de hábito.',
      amountCents: 0,
      action: isIt
        ? 'Continua a registrare spese e bollette durante questo e il prossimo mese.'
        : 'Sigue registrando gastos y recibos durante este mes y el siguiente.',
      estimatedImpact: isIt
        ? 'Sbloccherà confronti mese su mese e avvisi automatici sulle variazioni.'
        : 'Desbloqueará comparativas mes a mes y alertas automáticas de variación.'
    })
  } else {
    // Compare each variable category vs previous month
    const catsToCompare: VariableCategory[] = ['supermarket', 'restaurants', 'transport', 'shopping', 'household']
    for (const cat of catsToCompare) {
      const currTotal = currVars
        .filter(t => t.category === cat)
        .reduce((sum, t) => sum + t.amountCents, 0)
      const prevTotal = prevVars
        .filter(t => t.category === cat)
        .reduce((sum, t) => sum + t.amountCents, 0)
      const deltaPct = percentChange(currTotal, prevTotal)
      const diffCents = currTotal - prevTotal
      if (deltaPct != null && deltaPct >= 20 && diffCents >= 2000) {
        const catName = getCategoryLabel(cat, lang)
        const currCount = currVars.filter(t => t.category === cat).length
        // Distinguish one-off purchase (temporary_variation) from repeated higher spending (real_problem)
        const isRecurringPattern = currCount >= 3 || diffCents >= 8000
        insights.push({
          id: `mom-${cat}`,
          severity: isRecurringPattern ? 'high' : 'medium',
          classification: isRecurringPattern ? 'real_problem' : 'temporary_variation',
          title: isIt
            ? `Hai speso il ${deltaPct}% in più in ${catName} rispetto al mese scorso`
            : `Has gastado un ${deltaPct}% más en ${catName} que el mes pasado`,
          whatHappened: isIt
            ? `${formatMoney(currTotal, lang)} questo mese contro ${formatMoney(prevTotal, lang)} il mese scorso (+${formatMoney(diffCents, lang)}).`
            : `${formatMoney(currTotal, lang)} este mes frente a ${formatMoney(prevTotal, lang)} el mes pasado (+${formatMoney(diffCents, lang)}).`,
          whyItMatters: isRecurringPattern
            ? isIt
              ? 'Si tratta di più acquisti ricorrenti: indica una deriva reale di spesa.'
              : 'Se repite en varias compras: apunta a un incremento real del hábito de gasto.'
            : isIt
              ? 'Potrebbe essere una variazione temporanea dovuta a un acquisto puntuale.'
              : 'Con pocos tickets podría ser una variación puntual, conviene vigilarlo.',
          amountCents: diffCents,
          action: isIt
            ? `Ridurre ${catName} di ${formatMoney(Math.round(diffCents / 2), lang)} al mese riporterebbe la spesa in linea.`
            : `Reducir ${catName} en ${formatMoney(Math.round(diffCents / 2), lang)} al mes estabilizaría tu presupuesto.`,
          estimatedImpact: isIt
            ? `Impatto annuale stimato: ${formatMoney(Math.round(diffCents / 2) * 12, lang)}.`
            : `Ahorro anual estimado: ${formatMoney(Math.round(diffCents / 2) * 12, lang)}.`,
          category: cat
        })
      }
    }
  }

  // 7. Utility bill anomaly comparison (Electricity, Gas, Water)
  for (const utilityType of ['electricity', 'gas', 'water'] as const) {
    const sorted = utilities
      .filter(u => u.utilityType === utilityType)
      .sort((a, b) => b.periodEnd.localeCompare(a.periodEnd))
    if (sorted.length >= 2) {
      const latest = sorted[0]
      const previous = sorted[1]
      const pct = percentChange(latest.totalCents, previous.totalCents)
      const diff = latest.totalCents - previous.totalCents
      if (pct != null && pct >= 15 && diff >= 1000) {
        const uLabel =
          utilityType === 'electricity'
            ? isIt ? 'elettricità' : 'electricidad'
            : utilityType === 'gas'
              ? 'gas'
              : isIt ? 'acqua' : 'agua'
        insights.push({
          id: `utility-spike-${utilityType}`,
          severity: 'medium',
          classification: pct >= 30 ? 'real_problem' : 'temporary_variation',
          title: isIt
            ? `La bolletta di ${uLabel} è salita del ${pct}%`
            : `Tu factura de ${uLabel} es un ${pct}% más alta que el periodo anterior`,
          whatHappened: isIt
            ? `Ultimo periodo: ${formatMoney(latest.totalCents, lang)} (${latest.consumption} ${latest.unit}) vs precedente ${formatMoney(previous.totalCents, lang)} (${previous.consumption} ${previous.unit}).`
            : `Último periodo: ${formatMoney(latest.totalCents, lang)} (${latest.consumption} ${latest.unit}) frente a ${formatMoney(previous.totalCents, lang)} (${previous.consumption} ${previous.unit}).`,
          whyItMatters: isIt
            ? 'Un aumento sostenuto delle utenze incide direttamente sui costi fissi annuali della casa.'
            : 'Un repunte sostenido en suministros eleva el coste estructural anual del hogar.',
          amountCents: diff,
          action: isIt
            ? `Verifica se l'aumento dipende dal consumo (${latest.consumption} ${latest.unit}) o dal prezzo unitario/tariffa.`
            : `Revisa si la subida viene del consumo (${latest.consumption} ${latest.unit}) o de un cambio en el precio unitario.`,
          estimatedImpact: isIt
            ? `Riportarlo al livello precedente risparmierebbe ~${formatMoney(diff * 6, lang)}/anno.`
            : `Volver al nivel anterior ahorraría aprox. ${formatMoney(diff * 6, lang)}/año.`
        })
      }
    }
  }

  return insights
}
