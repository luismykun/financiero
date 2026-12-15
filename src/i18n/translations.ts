import type {
  DeviceType,
  FixedCategory,
  Frequency,
  IncomeType,
  Language,
  MaintenanceOperationType,
  UtilityType,
  VariableCategory
} from '../types/models'

const VARIABLE_LABELS: Record<Language, Record<VariableCategory, string>> = {
  es: {
    supermarket: 'Supermercado y comida',
    restaurants: 'Restaurantes y delivery',
    transport: 'Transporte y coche',
    household: 'Hogar y suministros',
    shopping: 'Compras personales',
    entertainment: 'Ocio y suscripciones',
    health: 'Salud y farmacia',
    unexpected: 'Imprevistos',
    pets: 'Perros / mascotas',
    savings: 'Ahorro'
  },
  it: {
    supermarket: 'Supermercato e spesa',
    restaurants: 'Ristoranti e delivery',
    transport: 'Trasporti e auto',
    household: 'Casa e forniture',
    shopping: 'Shopping personale',
    entertainment: 'Tempo libero',
    health: 'Salute e farmacia',
    unexpected: 'Imprevisti',
    pets: 'Cani / animali',
    savings: 'Risparmio'
  }
}

const FIXED_LABELS: Record<Language, Record<FixedCategory, string>> = {
  es: {
    rent_mortgage: 'Mutuo / Hipoteca / Alquiler',
    electricity: 'Electricidad',
    gas: 'Gas',
    water: 'Agua',
    internet: 'Fibra y móvil',
    phone: 'Teléfono',
    insurance: 'Seguros',
    subscriptions: 'Suscripciones',
    loans: 'Préstamos / Cuotas',
    other_fixed: 'Otros fijos'
  },
  it: {
    rent_mortgage: 'Mutuo / Affitto',
    electricity: 'Elettricità',
    gas: 'Gas',
    water: 'Acqua',
    internet: 'Fibra e mobile',
    phone: 'Telefono',
    insurance: 'Assicurazioni',
    subscriptions: 'Abbonamenti',
    loans: 'Prestiti / Rate',
    other_fixed: 'Altre spese fisse'
  }
}

const INCOME_LABELS: Record<Language, Record<IncomeType, string>> = {
  es: {
    salary: 'Nómina / Stipendio',
    additional: 'Ingreso extra',
    recurring: 'Ingreso recurrente',
    occasional: 'Ingreso puntual',
    other: 'Otras entradas'
  },
  it: {
    salary: 'Stipendio',
    additional: 'Entrata extra',
    recurring: 'Entrata ricorrente',
    occasional: 'Entrata occasionale',
    other: 'Altre entrate'
  }
}

export interface CategoryVisual {
  emoji: string
  color: string
  bg: string
}

const CATEGORY_VISUALS: Record<string, CategoryVisual> = {
  supermarket: { emoji: '🛒', color: '#10b981', bg: 'rgba(16, 185, 129, 0.16)' },
  restaurants: { emoji: '🍽️', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.16)' },
  transport: { emoji: '🚗', color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.16)' },
  household: { emoji: '🏠', color: '#14b8a6', bg: 'rgba(20, 184, 166, 0.16)' },
  shopping: { emoji: '🛍️', color: '#ec4899', bg: 'rgba(236, 72, 153, 0.16)' },
  entertainment: { emoji: '🎬', color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.16)' },
  health: { emoji: '💊', color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.16)' },
  unexpected: { emoji: '⚡', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.16)' },
  pets: { emoji: '🐕', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.16)' },
  transfer: { emoji: '↔️', color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.16)' },
  savings: { emoji: '🐷', color: '#22c55e', bg: 'rgba(34, 197, 94, 0.16)' },
  rent_mortgage: { emoji: '🏦', color: '#6366f1', bg: 'rgba(99, 102, 241, 0.18)' },
  electricity: { emoji: '💡', color: '#eab308', bg: 'rgba(234, 179, 8, 0.16)' },
  gas: { emoji: '🔥', color: '#f97316', bg: 'rgba(249, 115, 22, 0.16)' },
  water: { emoji: '💧', color: '#0ea5e9', bg: 'rgba(14, 165, 233, 0.16)' },
  internet: { emoji: '📡', color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.16)' },
  phone: { emoji: '📱', color: '#64748b', bg: 'rgba(100, 116, 139, 0.16)' },
  insurance: { emoji: '🛡️', color: '#14b8a6', bg: 'rgba(20, 184, 166, 0.16)' },
  subscriptions: { emoji: '🔄', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.16)' },
  loans: { emoji: '💳', color: '#f43f5e', bg: 'rgba(244, 63, 94, 0.16)' },
  other_fixed: { emoji: '📌', color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.16)' },
  salary: { emoji: '💰', color: '#10b981', bg: 'rgba(16, 185, 129, 0.18)' },
  additional: { emoji: '✨', color: '#34d399', bg: 'rgba(52, 211, 153, 0.18)' },
  recurring: { emoji: '🔁', color: '#10b981', bg: 'rgba(16, 185, 129, 0.18)' },
  occasional: { emoji: '🎯', color: '#2dd4bf', bg: 'rgba(45, 212, 191, 0.18)' },
  other: { emoji: '💶', color: '#10b981', bg: 'rgba(16, 185, 129, 0.18)' }
}

export function getCategoryVisual(category: string): CategoryVisual {
  return CATEGORY_VISUALS[category] ?? { emoji: '💶', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)' }
}

const FREQUENCY_LABELS: Record<Language, Record<Frequency, string>> = {
  es: { monthly: 'Mensual', quarterly: 'Trimestral', yearly: 'Anual' },
  it: { monthly: 'Mensile', quarterly: 'Trimestrale', yearly: 'Annuale' }
}

const UTILITY_LABELS: Record<Language, Record<UtilityType, string>> = {
  es: { electricity: 'Electricidad', gas: 'Gas', water: 'Agua', internet: 'Fibra/Internet', other: 'Otro' },
  it: { electricity: 'Elettricità', gas: 'Gas', water: 'Acqua', internet: 'Fibra/Internet', other: 'Altro' }
}

const DEVICE_LABELS: Record<Language, Record<DeviceType, string>> = {
  es: {
    ravelli_stove: 'Estufa Ravelli',
    ferroli_boiler: 'Caldera Ferroli',
    appliance: 'Electrodoméstico',
    home: 'Instalación / Hogar'
  },
  it: {
    ravelli_stove: 'Stufa Ravelli',
    ferroli_boiler: 'Caldaia Ferroli',
    appliance: 'Elettrodomestico',
    home: 'Impianto / Casa'
  }
}

const OPERATION_LABELS: Record<Language, Record<MaintenanceOperationType, string>> = {
  es: {
    maintenance: 'Mantenimiento',
    repair: 'Reparación',
    cleaning: 'Limpieza técnica',
    inspection: 'Revisión / Inspección'
  },
  it: {
    maintenance: 'Manutenzione',
    repair: 'Riparazione',
    cleaning: 'Pulizia tecnica',
    inspection: 'Revisione / Controllo'
  }
}

export function getCategoryLabel(category: string, lang: Language = 'es'): string {
  if (category === 'transfer') return lang === 'it' ? 'Trasferimento tra conti' : 'Transferencia entre cuentas'
  if (category in VARIABLE_LABELS[lang]) {
    return VARIABLE_LABELS[lang][category as VariableCategory]
  }
  if (category in FIXED_LABELS[lang]) {
    return FIXED_LABELS[lang][category as FixedCategory]
  }
  if (category in INCOME_LABELS[lang]) {
    return INCOME_LABELS[lang][category as IncomeType]
  }
  return category
}

export function getFixedCategoryLabel(category: FixedCategory, lang: Language = 'es'): string {
  return FIXED_LABELS[lang][category]
}

export function getIncomeTypeLabel(type: IncomeType, lang: Language = 'es'): string {
  return INCOME_LABELS[lang][type]
}

export function getFrequencyLabel(freq: Frequency, lang: Language = 'es'): string {
  return FREQUENCY_LABELS[lang][freq]
}

export function getUtilityLabel(type: UtilityType, lang: Language = 'es'): string {
  return UTILITY_LABELS[lang][type]
}

export function getDeviceLabel(type: DeviceType, lang: Language = 'es'): string {
  return DEVICE_LABELS[lang][type]
}

export function getOperationLabel(type: MaintenanceOperationType, lang: Language = 'es'): string {
  return OPERATION_LABELS[lang][type]
}

export const STRINGS = {
  es: {
    appTagline: 'Finanzas inteligentes y hogar',
    navHome: 'Inicio',
    navMoney: 'Movimientos',
    navBudget: 'Presupuesto',
    navHouse: 'Compra & Casa',
    navSettings: 'Ajustes',
    safeTodayQuestion: 'LIBRE PARA GASTAR HOY',
    perWeek: 'límite semanal',
    availableMonth: 'margen mensual',
    upcomingBills: 'fijos pendientes',
    quickExpense: 'Gasto',
    quickIncome: 'Ingreso',
    quickFixed: 'Fijo / Mutuo',
    quickShopping: 'Lista compra',
    quickConsumption: 'Suministros',
    quickBudget: 'Presupuesto',
    incomeReceived: 'Cobrados',
    incomeExpected: 'Previstos',
    fixedPaid: 'Cobrados',
    fixedUpcoming: 'Próximos',
    nonMonthlyReserve: 'Reserva trim./anual',
    variableExpenses: 'Gasto variable',
    reservedMoney: 'Reservas y Ahorro',
    savingsAllocation: 'Ahorro',
    availableBalance: 'Saldo libre del mes',
    cashAvailableNow: 'Liquidez real hoy',
    affordabilityTitle: 'Simulador: ¿puedo permitirme esta compra?',
    affordabilityPlaceholder: 'Importe en € (ej. 150)',
    affordabilityCheck: 'Comprobar',
    insightsTitle: 'Asistente financiero CASA',
    cashFlowTitle: 'Ritmo de liquidez del mes',
    categoryBreakdown: 'Gasto por categoría',
    noDataYet: 'Sin movimientos en este mes todavía.',
    save: 'Guardar',
    cancel: 'Cancelar',
    delete: 'Eliminar',
    edit: 'Editar',
    markPaid: 'Marcar pagado',
    markReceived: 'Marcar cobrado',
    paid: 'Cobrado',
    pending: 'Programado',
    received: 'Recibido',
    expected: 'Previsto',
    demoBanner: 'Datos de ejemplo activos — pulsa aquí para vaciar y empezar de cero.',
    clearDemo: 'Vaciar demo',
    loadDemo: 'Ver ejemplo completo'
  },
  it: {
    appTagline: 'Finanze intelligenti e casa',
    navHome: 'Home',
    navMoney: 'Movimenti',
    navBudget: 'Budget',
    navHouse: 'Spesa & Casa',
    navSettings: 'Impostazioni',
    safeTodayQuestion: 'LIBERO DA SPENDERE OGGI',
    perWeek: 'limite settimanale',
    availableMonth: 'margine mensile',
    upcomingBills: 'fissi in arrivo',
    quickExpense: 'Spesa',
    quickIncome: 'Entrata',
    quickFixed: 'Mutuo / Fisso',
    quickShopping: 'Lista spesa',
    quickConsumption: 'Utenze',
    quickBudget: 'Budget',
    incomeReceived: 'Incassate',
    incomeExpected: 'Previste',
    fixedPaid: 'Addebitate',
    fixedUpcoming: 'In arrivo',
    nonMonthlyReserve: 'Riserva trim./ann.',
    variableExpenses: 'Spese variabili',
    reservedMoney: 'Riserve e Risparmio',
    savingsAllocation: 'Risparmio',
    availableBalance: 'Saldo libero del mese',
    cashAvailableNow: 'Liquidità reale oggi',
    affordabilityTitle: 'Simulatore: posso permettermi questo acquisto?',
    affordabilityPlaceholder: 'Importo in € (es. 150)',
    affordabilityCheck: 'Verifica',
    insightsTitle: 'Assistente finanziario CASA',
    cashFlowTitle: 'Andamento liquidità del mese',
    categoryBreakdown: 'Spese per categoria',
    noDataYet: 'Nessun movimento registrato in questo mese.',
    save: 'Salva',
    cancel: 'Annulla',
    delete: 'Elimina',
    edit: 'Modifica',
    markPaid: 'Segna pagata',
    markReceived: 'Segna incassata',
    paid: 'Addebitata',
    pending: 'Programmata',
    received: 'Ricevuta',
    expected: 'Prevista',
    demoBanner: 'Dati demo attivi — tocca per azzerare e iniziare con i tuoi dati.',
    clearDemo: 'Azzera demo',
    loadDemo: 'Vedi esempio completo'
  }
} as const

export type TranslationKey = keyof typeof STRINGS.es

export function tr(lang: Language, key: TranslationKey): string {
  return STRINGS[lang][key]
}

export function formatMonthLabel(yearMonth: string, lang: Language = 'es'): string {
  const [y, m] = yearMonth.split('-').map(Number)
  const d = new Date(y, m - 1, 1)
  const locale = lang === 'it' ? 'it-IT' : 'es-ES'
  const label = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(d)
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function formatShortDate(dateStr: string, lang: Language = 'es'): string {
  const [y, m, day] = dateStr.split('-').map(Number)
  const d = new Date(y, (m || 1) - 1, day || 1)
  const locale = lang === 'it' ? 'it-IT' : 'es-ES'
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(d)
}
