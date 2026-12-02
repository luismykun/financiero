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
    supermarket: 'Alimentación y supermercado',
    restaurants: 'Restaurantes y comida para llevar',
    transport: 'Transporte',
    household: 'Compras del hogar',
    shopping: 'Compras personales',
    entertainment: 'Ocio',
    health: 'Salud y cuidado personal',
    unexpected: 'Imprevistos',
    savings: 'Ahorro'
  },
  it: {
    supermarket: 'Alimentari e supermercato',
    restaurants: 'Ristoranti e asporto',
    transport: 'Trasporti',
    household: 'Acquisti per la casa',
    shopping: 'Shopping personale',
    entertainment: 'Tempo libero',
    health: 'Salute e cura personale',
    unexpected: 'Imprevisti',
    savings: 'Risparmio'
  }
}

const FIXED_LABELS: Record<Language, Record<FixedCategory, string>> = {
  es: {
    rent_mortgage: 'Alquiler o hipoteca',
    electricity: 'Electricidad',
    gas: 'Gas',
    water: 'Agua',
    internet: 'Internet',
    phone: 'Teléfono',
    insurance: 'Seguros',
    subscriptions: 'Suscripciones',
    loans: 'Préstamos',
    other_fixed: 'Otros fijos'
  },
  it: {
    rent_mortgage: 'Affitto o mutuo',
    electricity: 'Elettricità',
    gas: 'Gas',
    water: 'Acqua',
    internet: 'Internet',
    phone: 'Telefono',
    insurance: 'Assicurazioni',
    subscriptions: 'Abbonamenti',
    loans: 'Prestiti',
    other_fixed: 'Altre spese fisse'
  }
}

const INCOME_LABELS: Record<Language, Record<IncomeType, string>> = {
  es: {
    salary: 'Nómina / Salario',
    additional: 'Ingreso adicional',
    recurring: 'Ingreso recurrente',
    occasional: 'Ingreso ocasional',
    other: 'Otras fuentes'
  },
  it: {
    salary: 'Stipendio',
    additional: 'Reddito aggiuntivo',
    recurring: 'Reddito ricorrente',
    occasional: 'Reddito occasionale',
    other: 'Altre fonti'
  }
}

const FREQUENCY_LABELS: Record<Language, Record<Frequency, string>> = {
  es: {
    monthly: 'Mensual',
    quarterly: 'Trimestral',
    yearly: 'Anual'
  },
  it: {
    monthly: 'Mensile',
    quarterly: 'Trimestrale',
    yearly: 'Annuale'
  }
}

const UTILITY_LABELS: Record<Language, Record<UtilityType, string>> = {
  es: {
    electricity: 'Electricidad',
    gas: 'Gas',
    water: 'Agua'
  },
  it: {
    electricity: 'Elettricità',
    gas: 'Gas',
    water: 'Acqua'
  }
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
    appTagline: 'Asistente financiero y gestión del hogar',
    navHome: 'Inicio',
    navMoney: 'Finanzas',
    navBudget: 'Presupuesto',
    navHouse: 'Hogar',
    navSettings: 'Ajustes',
    safeTodayQuestion: '¿Cuánto dinero puedo gastar hoy con seguridad?',
    perWeek: 'esta semana',
    availableMonth: 'disponible mes',
    upcomingBills: 'recibos pendientes',
    quickExpense: 'Gasto',
    quickIncome: 'Ingreso',
    quickFixed: 'Recibo fijo',
    quickConsumption: 'Consumo',
    quickBudget: 'Presupuesto',
    quickInsights: 'Consejos',
    incomeReceived: 'Recibidos',
    incomeExpected: 'Esperados',
    fixedPaid: 'Pagados',
    fixedUpcoming: 'Próximos',
    nonMonthlyReserve: 'Reserva trim./anual',
    variableExpenses: 'Gastos variables',
    reservedMoney: 'Dinero reservado',
    savingsAllocation: 'Ahorro asignado',
    availableBalance: 'Saldo disponible real',
    cashAvailableNow: 'Liquidez real hoy',
    affordabilityTitle: '¿Puedo permitirme un gasto imprevisto?',
    affordabilityPlaceholder: 'Importe (ej. 120)',
    affordabilityCheck: 'Simular',
    insightsTitle: 'Inteligencia financiera',
    cashFlowTitle: 'Previsión de flujo de caja del mes',
    categoryBreakdown: 'Distribución de gasto variable',
    noDataYet: 'Aún no hay datos registrados en este mes.',
    save: 'Guardar',
    cancel: 'Cancelar',
    delete: 'Eliminar',
    edit: 'Editar',
    markPaid: 'Marcar pagado',
    markReceived: 'Marcar recibido',
    paid: 'Pagado',
    pending: 'Pendiente',
    received: 'Recibido',
    expected: 'Esperado',
    demoBanner: 'Modo demostración activo — estos son datos de ejemplo, nunca se mezclan con tus registros reales.',
    clearDemo: 'Borrar datos demo',
    loadDemo: 'Cargar datos de demostración'
  },
  it: {
    appTagline: 'Assistente finanziario e gestione della casa',
    navHome: 'Home',
    navMoney: 'Finanze',
    navBudget: 'Budget',
    navHouse: 'Casa',
    navSettings: 'Impostazioni',
    safeTodayQuestion: 'Quanto denaro posso spendere oggi in sicurezza?',
    perWeek: 'questa settimana',
    availableMonth: 'disponibile mese',
    upcomingBills: 'bollette in arrivo',
    quickExpense: 'Spesa',
    quickIncome: 'Entrata',
    quickFixed: 'Spesa fissa',
    quickConsumption: 'Consumi',
    quickBudget: 'Budget',
    quickInsights: 'Consigli',
    incomeReceived: 'Ricevute',
    incomeExpected: 'Previste',
    fixedPaid: 'Pagate',
    fixedUpcoming: 'In arrivo',
    nonMonthlyReserve: 'Riserva trim./ann.',
    variableExpenses: 'Spese variabili',
    reservedMoney: 'Denaro riservato',
    savingsAllocation: 'Risparmio allocato',
    availableBalance: 'Saldo disponibile reale',
    cashAvailableNow: 'Liquidità reale oggi',
    affordabilityTitle: 'Posso permettermi una spesa imprevista?',
    affordabilityPlaceholder: 'Importo (es. 120)',
    affordabilityCheck: 'Simula',
    insightsTitle: 'Intelligenza finanziaria',
    cashFlowTitle: 'Previsione flusso di cassa mensile',
    categoryBreakdown: 'Distribuzione spese variabili',
    noDataYet: 'Nessun dato registrato per questo mese.',
    save: 'Salva',
    cancel: 'Annulla',
    delete: 'Elimina',
    edit: 'Modifica',
    markPaid: 'Segna pagata',
    markReceived: 'Segna ricevuta',
    paid: 'Pagata',
    pending: 'In sospeso',
    received: 'Ricevuta',
    expected: 'Prevista',
    demoBanner: 'Modalità demo attiva — questi sono dati di esempio, mai mescolati con i tuoi dati reali.',
    clearDemo: 'Elimina dati demo',
    loadDemo: 'Carica dati dimostrativi'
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
