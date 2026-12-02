import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { CasaDB, DEFAULT_CONFIG } from '../db/database'
import {
  buildUnifiedMovementFeed,
  calculateCashFlowForecast,
  calculateCategoryBudgets,
  calculateMonthlySummary,
  calculateSafeSpendingLimits,
  detectDuplicateTransaction,
  getFixedObligationsForMonth,
  monthlyEquivalent,
  simulateAffordability
} from './financeEngine'
import { generateFinancialInsights } from './insightsEngine'
import {
  analyzeInventory,
  analyzeMaintenance,
  analyzePellets,
  analyzeUtilities
} from './householdEngine'
import {
  exportFullBackup,
  restoreFullBackup,
  validateBackupPayload
} from './backup'
import { parseAmountToCents, toCents } from './money'
import { buildLocalKitchenSnapshot } from '../services/aiKitchenAdvisor'
import type { FinancialConfig, FixedExpense, Transaction } from '../types/models'

const baseConfig: FinancialConfig = {
  ...DEFAULT_CONFIG,
  emergencyReserveCents: 200000,
  monthlyReserveContributionCents: 10000,
  monthlySavingsTargetCents: 30000,
  nextIncomeDay: 1,
  rolloverDefault: false
}

describe('1. Cálculos monetarios decimal-safe (céntimos enteros)', () => {
  it('convierte importes decimales sin errores de punto flotante', () => {
    expect(toCents(19.99)).toBe(1999)
    expect(toCents(0.1 + 0.2)).toBe(30)
    expect(parseAmountToCents('1.234,56')).toBe(123456)
    expect(parseAmountToCents('45,90 €')).toBe(4590)
    expect(parseAmountToCents('1250.50')).toBe(125050)
  })
})

describe('2. Gastos fijos recurrentes y prevención de doble contabilización', () => {
  const fixed: FixedExpense[] = [
    {
      id: 1,
      name: 'Hipoteca',
      category: 'rent_mortgage',
      amountCents: 80000,
      frequency: 'monthly',
      paymentDay: 1,
      active: true,
      startDate: '2026-01-01',
      createdAt: 1
    },
    {
      id: 2,
      name: 'Agua trimestral',
      category: 'water',
      amountCents: 9000,
      frequency: 'quarterly',
      paymentDay: 20,
      dueMonth: 3, // due Mar, Jun, Sep, Dec
      active: true,
      startDate: '2026-01-01',
      createdAt: 1
    },
    {
      id: 3,
      name: 'Seguro hogar',
      category: 'insurance',
      amountCents: 36000,
      frequency: 'yearly',
      paymentDay: 15,
      dueMonth: 6, // due June
      active: true,
      startDate: '2026-01-01',
      createdAt: 1
    }
  ]

  it('calcula equivalentes mensuales exactos para trimestral y anual', () => {
    expect(monthlyEquivalent(9000, 'quarterly')).toBe(3000)
    expect(monthlyEquivalent(36000, 'yearly')).toBe(3000)
    expect(monthlyEquivalent(80000, 'monthly')).toBe(80000)
  })

  it('evita doble conteo cuando un gasto fijo ya figura pagado en transacciones', () => {
    const txs: Transaction[] = [
      {
        id: 10,
        type: 'expense',
        amountCents: 80000,
        description: 'Hipoteca',
        category: 'rent_mortgage',
        date: '2026-12-01',
        status: 'completed',
        fixedExpenseId: 1,
        createdAt: 1
      },
      {
        id: 11,
        type: 'expense',
        amountCents: 15000,
        description: 'Supermercado',
        category: 'supermarket',
        date: '2026-12-05',
        status: 'completed',
        createdAt: 1
      }
    ]

    const obs = getFixedObligationsForMonth(fixed, txs, '2026-12')
    // Hipoteca paid (800€), Agua due in Dec (90€ upcoming), Seguro not due in Dec (30€ prorated reserve)
    expect(obs.paidFixedCents).toBe(80000)
    expect(obs.upcomingFixedCents).toBe(9000)
    expect(obs.nonMonthlyReserveCents).toBe(3000)
    expect(obs.totalMonthlyCommitmentCents).toBe(92000)

    const summary = calculateMonthlySummary({
      yearMonth: '2026-12',
      transactions: [
        {
          id: 9,
          type: 'income',
          amountCents: 250000,
          description: 'Nómina',
          category: 'salary',
          incomeType: 'salary',
          date: '2026-12-01',
          status: 'completed',
          createdAt: 1
        },
        ...txs
      ],
      fixedExpenses: fixed,
      config: baseConfig
    })

    // Variable expenses must ONLY count Supermercado (150€), NEVER Hipoteca (800€) again!
    expect(summary.variableSpentCents).toBe(15000)
    // Available = 2500 - 920 (fixed) - 150 (var) - 100 (reserve) - 300 (savings) = 1030€
    expect(summary.monthlyAvailableCents).toBe(103000)
  })
})

describe('3. Límites seguros diario/semanal, ingresos irregulares y próximos pagos', () => {
  it('protege recibos pendientes antes del próximo ingreso y separa ingresos esperados', () => {
    const fixed: FixedExpense[] = [
      {
        id: 1,
        name: 'Alquiler',
        category: 'rent_mortgage',
        amountCents: 70000,
        frequency: 'monthly',
        paymentDay: 12, // due BEFORE expected freelance income on day 20
        active: true,
        startDate: '2026-01-01',
        createdAt: 1
      }
    ]
    const txs: Transaction[] = [
      {
        id: 1,
        type: 'income',
        amountCents: 120000,
        description: 'Nómina base',
        category: 'salary',
        incomeType: 'salary',
        date: '2026-12-01',
        status: 'completed',
        createdAt: 1
      },
      {
        id: 2,
        type: 'income',
        amountCents: 80000,
        description: 'Proyecto freelance',
        category: 'additional',
        incomeType: 'occasional',
        date: '2026-12-20',
        status: 'expected',
        createdAt: 1
      }
    ]

    const cfg: FinancialConfig = {
      ...baseConfig,
      monthlyReserveContributionCents: 0,
      monthlySavingsTargetCents: 10000
    }
    const summary = calculateMonthlySummary({
      yearMonth: '2026-12',
      transactions: txs,
      fixedExpenses: fixed,
      config: cfg
    })

    // On Dec 10, Alquiler (700€ on day 12) must be reserved out of received 1200€ + 100€ savings = 400€ truly safe until day 20 (10 days)
    const limits = calculateSafeSpendingLimits({
      summary,
      transactions: txs,
      config: cfg,
      referenceDate: new Date(2026, 11, 10)
    })

    expect(summary.receivedIncomeCents).toBe(120000)
    expect(summary.expectedIncomeCents).toBe(80000)
    expect(limits.upcomingBillsBeforeNextIncomeCents).toBe(70000)
    expect(limits.spendableUntilNextIncomeCents).toBe(40000)
    expect(limits.daysUntilNextIncome).toBe(10)
    expect(limits.dailySafeCents).toBe(4000)
    expect(limits.weeklySafeCents).toBe(28000)
    expect(limits.deficitCents).toBe(0)
  })

  it('nunca devuelve límites diarios/semanales negativos y expone el déficit claramente', () => {
    const txs: Transaction[] = [
      {
        id: 1,
        type: 'income',
        amountCents: 100000,
        description: 'Nómina',
        category: 'salary',
        date: '2026-12-01',
        status: 'completed',
        createdAt: 1
      },
      {
        id: 2,
        type: 'expense',
        amountCents: 120000,
        description: 'Reparación urgente',
        category: 'unexpected',
        date: '2026-12-03',
        status: 'completed',
        createdAt: 1
      }
    ]
    const summary = calculateMonthlySummary({
      yearMonth: '2026-12',
      transactions: txs,
      fixedExpenses: [],
      config: { ...baseConfig, monthlyReserveContributionCents: 0, monthlySavingsTargetCents: 0 }
    })
    const limits = calculateSafeSpendingLimits({
      summary,
      transactions: txs,
      config: { ...baseConfig, monthlyReserveContributionCents: 0, monthlySavingsTargetCents: 0 },
      referenceDate: new Date(2026, 11, 10)
    })
    expect(limits.dailySafeCents).toBe(0)
    expect(limits.weeklySafeCents).toBe(0)
    expect(limits.deficitCents).toBe(20000)
    expect(limits.explanationCode).toBe('deficit')
  })
})

describe('4. Motor de presupuestos, desbordamiento, rollover y simulador de compras', () => {
  it('detecta desbordamientos de categoría y aplica rollover del mes anterior', () => {
    const txs: Transaction[] = [
      // Previous month: 2000€ income, 640€ spent on supermarket (no rollover), 0€ spent on restaurants (rollover capped at 50% = 100€)
      {
        id: 1,
        type: 'income',
        amountCents: 200000,
        description: 'Nómina Nov',
        category: 'salary',
        date: '2026-11-01',
        status: 'completed',
        createdAt: 1
      },
      {
        id: 101,
        type: 'expense',
        amountCents: 64000,
        description: 'Supermercado Nov',
        category: 'supermarket',
        date: '2026-11-15',
        status: 'completed',
        createdAt: 1
      },
      // Current month: 2000€ income, 900€ spent on supermarket (recommended 32% = 640€ -> overrun!)
      {
        id: 2,
        type: 'income',
        amountCents: 200000,
        description: 'Nómina Dic',
        category: 'salary',
        date: '2026-12-01',
        status: 'completed',
        createdAt: 1
      },
      {
        id: 3,
        type: 'expense',
        amountCents: 90000,
        description: 'Supermercado',
        category: 'supermarket',
        date: '2026-12-10',
        status: 'completed',
        createdAt: 1
      }
    ]

    const cfg: FinancialConfig = {
      ...baseConfig,
      monthlyReserveContributionCents: 0,
      monthlySavingsTargetCents: 0,
      rolloverDefault: true
    }
    const summary = calculateMonthlySummary({
      yearMonth: '2026-12',
      transactions: txs,
      fixedExpenses: [],
      config: cfg
    })
    const budgets = calculateCategoryBudgets({
      summary,
      transactions: txs,
      fixedExpenses: [],
      budgetSettings: [],
      config: cfg,
      referenceDate: new Date(2026, 11, 15)
    })

    const restaurants = budgets.find(b => b.category === 'restaurants')!
    expect(restaurants.rolloverCents).toBe(10000) // capped at 50% of 200€
    expect(restaurants.effectiveMonthlyCents).toBe(30000)

    const supermarket = budgets.find(b => b.category === 'supermarket')!
    expect(supermarket.status).toBe('overrun')
    expect(supermarket.remainingCents).toBeLessThan(0)

    // Affordability simulator check
    const limits = calculateSafeSpendingLimits({
      summary,
      transactions: txs,
      config: cfg,
      referenceDate: new Date(2026, 11, 15)
    })
    const smallSim = simulateAffordability(10000, summary, limits)
    expect(smallSim.verdict).toBe('affordable')
    const hugeSim = simulateAffordability(150000, summary, limits)
    expect(hugeSim.verdict).toBe('not_recommended')
    expect(hugeSim.touchesReserve).toBe(true)
  })
})

describe('5. Detección de duplicados, flujo de caja e inteligencia financiera', () => {
  it('detecta transacciones duplicadas en ±2 días con mismo importe y categoría', () => {
    const existing: Transaction[] = [
      {
        id: 1,
        type: 'expense',
        amountCents: 4520,
        description: 'Mercadona',
        category: 'supermarket',
        date: '2026-12-10',
        status: 'completed',
        createdAt: 1
      }
    ]
    const dup = detectDuplicateTransaction(
      {
        type: 'expense',
        amountCents: 4520,
        description: 'Mercadona compra',
        category: 'supermarket',
        date: '2026-12-11'
      },
      existing
    )
    expect(dup?.id).toBe(1)

    const notDup = detectDuplicateTransaction(
      {
        type: 'expense',
        amountCents: 4520,
        description: 'Mercadona',
        category: 'supermarket',
        date: '2026-12-20'
      },
      existing
    )
    expect(notDup).toBeNull()
  })

  it('declara explícitamente falta de historial y nunca inventa recomendaciones sin datos', () => {
    const insights = generateFinancialInsights({
      yearMonth: '2026-12',
      transactions: [],
      fixedExpenses: [],
      budgetSettings: [],
      utilities: [],
      config: baseConfig
    })
    expect(insights.some(i => i.classification === 'insufficient_data')).toBe(true)
    expect(insights.some(i => i.id === 'insufficient-no-income')).toBe(true)
  })

  it('genera alerta mes a mes con impacto anual estimado cuando sube el supermercado', () => {
    const txs: Transaction[] = [
      { id: 1, type: 'income', amountCents: 220000, description: 'Nómina Nov', category: 'salary', date: '2026-11-01', status: 'completed', createdAt: 1 },
      { id: 2, type: 'expense', amountCents: 20000, description: 'Compra Nov', category: 'supermarket', date: '2026-11-10', status: 'completed', createdAt: 1 },
      { id: 3, type: 'income', amountCents: 220000, description: 'Nómina Dic', category: 'salary', date: '2026-12-01', status: 'completed', createdAt: 1 },
      { id: 4, type: 'expense', amountCents: 10000, description: 'Super 1', category: 'supermarket', date: '2026-12-02', status: 'completed', createdAt: 1 },
      { id: 5, type: 'expense', amountCents: 10000, description: 'Super 2', category: 'supermarket', date: '2026-12-08', status: 'completed', createdAt: 1 },
      { id: 6, type: 'expense', amountCents: 10000, description: 'Super 3', category: 'supermarket', date: '2026-12-14', status: 'completed', createdAt: 1 }
    ]
    const insights = generateFinancialInsights({
      yearMonth: '2026-12',
      transactions: txs,
      fixedExpenses: [],
      budgetSettings: [],
      utilities: [],
      config: baseConfig,
      referenceDate: new Date(2026, 11, 15)
    })
    const mom = insights.find(i => i.id === 'mom-supermarket')
    expect(mom).toBeDefined()
    expect(mom?.classification).toBe('real_problem')
    expect(mom?.amountCents).toBe(10000) // +100€ (+50%)
  })

  it('calcula curva diaria de flujo de caja incluyendo recibos fijos futuros', () => {
    const flow = calculateCashFlowForecast({
      yearMonth: '2026-12',
      transactions: [
        { id: 1, type: 'income', amountCents: 200000, description: 'Nómina', category: 'salary', date: '2026-12-01', status: 'completed', createdAt: 1 }
      ],
      fixedExpenses: [
        { id: 1, name: 'Alquiler', category: 'rent_mortgage', amountCents: 70000, frequency: 'monthly', paymentDay: 5, active: true, startDate: '2026-01-01', createdAt: 1 }
      ],
      config: baseConfig
    })
    expect(flow).toHaveLength(31)
    expect(flow[0].balanceCents).toBe(200000)
    expect(flow[4].balanceCents).toBe(130000) // day 5 drop
  })
})

describe('6. Gestión del hogar: suministros, pellets, inventario y mantenimiento', () => {
  it('calcula coste/kg, stock restante y temporadas de pellets', () => {
    const analysis = analyzePellets(
      [
        {
          id: 1,
          date: '2026-11-01',
          bags: 20,
          bagWeightKg: 15,
          totalKg: 300,
          pricePerBagCents: 450,
          totalCents: 9000,
          season: '2026-2027',
          createdAt: 1
        }
      ],
      [
        { id: 1, date: '2026-11-01', bagsUsed: 2, kgUsed: 30, season: '2026-2027', createdAt: 1 },
        { id: 2, date: '2026-11-10', bagsUsed: 4, kgUsed: 60, season: '2026-2027', createdAt: 1 }
      ]
    )
    expect(analysis.totalPurchasedKg).toBe(300)
    expect(analysis.costPerKgCents).toBe(30) // 90€ / 300kg = 0.30€/kg
    expect(analysis.remainingStockKg).toBe(210)
    expect(analysis.avgDailyKg).toBe(9) // 90kg over 10 days
    expect(analysis.estimatedDaysOfStock).toBe(23)
  })

  it('analiza suministros, inventario con stock bajo y mantenimiento Ravelli/Ferroli', () => {
    const utils = analyzeUtilities([
      {
        id: 1,
        utilityType: 'electricity',
        periodStart: '2026-10-01',
        periodEnd: '2026-10-31',
        consumption: 300,
        unit: 'kWh',
        unitPriceCents: 20,
        fixedChargeCents: 1500,
        totalCents: 7500,
        createdAt: 1
      },
      {
        id: 2,
        utilityType: 'electricity',
        periodStart: '2026-11-01',
        periodEnd: '2026-11-30',
        consumption: 360,
        unit: 'kWh',
        unitPriceCents: 20,
        fixedChargeCents: 1500,
        totalCents: 9000,
        createdAt: 2
      }
    ])
    expect(utils.electricity.changePercentVsPrev).toBe(20)
    expect(utils.electricity.estimatedAnnualCents).toBeGreaterThan(90000)

    const inv = analyzeInventory([
      {
        id: 1,
        name: 'Detergente',
        quantity: 1,
        unit: 'botella',
        purchasePriceCents: 800,
        location: 'Lavadero',
        minStock: 2,
        history: [],
        createdAt: 1
      }
    ])
    expect(inv.lowStockItems).toHaveLength(1)
    expect(inv.estimatedReplenishmentCents).toBe(2400) // replenish from 1 to 4 = 3 * 8€

    const maint = analyzeMaintenance(
      [
        {
          id: 1,
          name: 'Estufa Ravelli',
          brandModel: 'RV 100',
          deviceType: 'ravelli_stove',
          warrantyUntil: '2026-12-20',
          nextServiceDate: '2026-12-15',
          createdAt: 1
        }
      ],
      [
        {
          id: 1,
          itemId: 1,
          date: '2026-10-01',
          operationType: 'cleaning',
          description: 'Deshollinado',
          costCents: 9500,
          createdAt: 1
        }
      ],
      new Date(2026, 11, 1)
    )
    expect(maint.heatingMaintenanceCostCents).toBe(9500)
    expect(maint.upcomingServices).toHaveLength(1)
    expect(maint.expiringWarranties).toHaveLength(1)
  })
})

describe('7. Integridad de Backup y Restauración (IndexedDB)', () => {
  it('exporta, valida y restaura íntegramente todos los datos y rechaza archivos corruptos', async () => {
    const db1 = new CasaDB('CasaTestBackup1_' + Date.now())
    const db2 = new CasaDB('CasaTestBackup2_' + Date.now())

    await db1.config.put({ ...baseConfig, language: 'it' })
    await db1.fixedExpenses.add({
      name: 'Fibra',
      category: 'internet',
      amountCents: 4500,
      frequency: 'monthly',
      paymentDay: 5,
      active: true,
      startDate: '2026-01-01',
      createdAt: 1
    })
    await db1.transactions.add({
      type: 'income',
      amountCents: 210000,
      description: 'Stipendio',
      category: 'salary',
      date: '2026-12-01',
      status: 'completed',
      createdAt: 1
    })

    const exported = await exportFullBackup(db1)
    const validation = validateBackupPayload(exported)
    expect(validation.valid).toBe(true)

    const result = await restoreFullBackup(validation.payload!, 'replace', db2)
    expect(result.restoredRecords).toBe(3)
    expect((await db2.config.get('default'))?.language).toBe('it')
    expect((await db2.transactions.toArray())[0].amountCents).toBe(210000)
    expect((await db2.fixedExpenses.toArray())[0].name).toBe('Fibra')

    // Reject corrupted payload with float cents
    const bad = validateBackupPayload({
      ...exported,
      data: {
        ...exported.data,
        transactions: [{ type: 'expense', amountCents: 12.34 }]
      }
    })
    expect(bad.valid).toBe(false)

    await db1.delete()
    await db2.delete()
  })
})

describe('8. Mutuo/Nómina automáticos cada mes [R] y Lista de Compra Inteligente', () => {
  it('aplica Mutuo y Nómina automáticamente en cualquier mes futuro sin volver a escribirlos', () => {
    const rules: FixedExpense[] = [
      {
        id: 1,
        kind: 'income',
        name: 'Stipendio',
        category: 'salary',
        amountCents: 240000,
        frequency: 'monthly',
        paymentDay: 1,
        autoPost: true,
        active: true,
        startDate: '2026-01-01',
        createdAt: 1
      },
      {
        id: 2,
        kind: 'expense',
        name: 'Mutuo casa',
        category: 'rent_mortgage',
        amountCents: 72000,
        frequency: 'monthly',
        paymentDay: 5,
        autoPost: true,
        active: true,
        startDate: '2026-01-01',
        createdAt: 1
      }
    ]

    // In Feb 2027 on Feb 10: BOTH Stipendio (day 1) and Mutuo (day 5) are automatically settled and visible in Movimientos!
    const refFeb10 = new Date(2027, 1, 10)
    const summary = calculateMonthlySummary({
      yearMonth: '2027-02',
      transactions: [],
      fixedExpenses: rules,
      config: { ...baseConfig, monthlyReserveContributionCents: 0, monthlySavingsTargetCents: 0 },
      referenceDate: refFeb10
    })

    expect(summary.receivedIncomeCents).toBe(240000)
    expect(summary.paidFixedCents).toBe(72000)
    expect(summary.upcomingFixedCents).toBe(0)
    expect(summary.monthlyAvailableCents).toBe(168000)

    const feed = buildUnifiedMovementFeed({
      yearMonth: '2027-02',
      transactions: [],
      fixedExpenses: rules,
      referenceDate: refFeb10
    })
    expect(feed).toHaveLength(2)
    expect(feed.every(f => f.source === 'recurring' && f.state === 'auto_settled')).toBe(true)
  })

  it('sugiere automáticamente lista de compra desde productos con stock bajo en despensa', () => {
    const snap = buildLocalKitchenSnapshot(
      [
        {
          id: 10,
          name: 'Aceite de oliva',
          quantity: 1,
          unit: 'L',
          purchasePriceCents: 950,
          location: 'Despensa',
          minStock: 2,
          history: [],
          createdAt: 1
        }
      ],
      [],
      'es'
    )
    expect(snap.suggestedShoppingFromInventory).toHaveLength(1)
    expect(snap.suggestedShoppingFromInventory[0].name).toBe('Aceite de oliva')
    expect(snap.sampleMealIdeas.length).toBeGreaterThanOrEqual(3)
  })
})
