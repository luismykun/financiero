export interface AiCategorizerConfig {
  endpoint: string
  model: string
  apiKey: string
}

export interface AiMovementInput {
  hash: string
  date: string
  amountCents: number
  type: 'income' | 'expense'
  description: string
  currentCategory: string
}

export const AI_CATEGORIES = [
  'supermarket',
  'restaurants',
  'transport',
  'household',
  'shopping',
  'entertainment',
  'health',
  'unexpected',
  'pets',
  'savings',
  'electricity',
  'gas',
  'water',
  'internet',
  'phone',
  'insurance',
  'subscriptions',
  'loans',
  'other_fixed',
  'transfer',
  'other',
  'occasional'
] as const

const STORAGE_KEY = 'casa-ai-categorizer'

/**
 * Free-tier Gemini models tried in order when one is saturated (503),
 * rate-limited (429) or unavailable for the project (404). The model
 * configured in Settings goes first; the rest are automatic fallbacks.
 */
export const FREE_MODEL_POOL = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.1-flash-lite',
  'gemini-4-hydrogen'
]

function modelPool(config: AiCategorizerConfig): string[] {
  const preferred = config.model?.trim()
  return [...new Set([preferred, ...FREE_MODEL_POOL].filter(Boolean))] as string[]
}

export function loadAiConfig(): AiCategorizerConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const saved = { endpoint: '', model: '', apiKey: '', ...JSON.parse(raw) }
      // Modelos retirados o sin acceso en proyectos nuevos: migrar al actual
      if (saved.model === 'gemini-2.5-flash' || saved.model === 'gemini-2.0-flash') {
        saved.model = 'gemini-3.8-flash'
      }
      return saved
    }
  } catch {
    // ignore corrupted local config
  }
  return {
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-3.8-flash',
    apiKey: ''
  }
}

export function saveAiConfig(config: AiCategorizerConfig) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
}

/**
 * Asks an OpenAI-compatible chat endpoint to categorize bank movements.
 * Only date, amount, type and the already IBAN-cleaned description are sent,
 * and only when the user explicitly presses the review button with their
 * own endpoint and API key configured. The key never leaves the device
 * except in the Authorization header to the endpoint the user chose.
 */
async function fetchAiOnce(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 45000)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } catch (error) {
    throw new Error(
      error instanceof DOMException && error.name === 'AbortError'
        ? 'La IA tardó demasiado. Prueba otra vez.'
        : 'No se pudo conectar con la IA. Revisa tu conexión y prueba otra vez.'
    )
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Tries each free model in the pool until one answers. Moves to the next
 * model on saturation (503), rate limit (429) or model unavailable (404);
 * other errors (bad key, bad request) stop immediately with detail.
 */
async function chatJsonWithPool(
  config: AiCategorizerConfig,
  system: string,
  user: string,
  temperature: number
): Promise<unknown> {
  if (!config.endpoint || !config.apiKey) {
    throw new Error('Configura tu clave de IA en Ajustes')
  }
  const base = config.endpoint.replace(/\/$/, '')
  const failures: string[] = []
  for (const model of modelPool(config)) {
    const response = await fetchAiOnce(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`
      },
      body: JSON.stringify({
        model,
        temperature,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user }
        ]
      })
    })
    if (response.ok) {
      const data = await response.json()
      const content = data?.choices?.[0]?.message?.content
      if (typeof content !== 'string') throw new Error('Respuesta de IA no válida')
      return JSON.parse(content)
    }
    const detail = await response.text().catch(() => '')
    failures.push(`${model}: ${response.status}`)
    if (![404, 429, 503].includes(response.status)) {
      throw new Error(
        `La IA respondió ${response.status}${detail ? `: ${detail.slice(0, 180)}` : ''}`
      )
    }
  }
  throw new Error(
    `Todos los modelos gratuitos están saturados ahora (${failures.join(', ')}). Prueba en unos minutos.`
  )
}

export async function categorizeWithAi(
  config: AiCategorizerConfig,
  movements: AiMovementInput[]
): Promise<Record<string, string>> {
  const parsed = (await chatJsonWithPool(
    config,
    'Clasificas movimientos bancarios italianos de un hogar en categorías fijas. ' +
      `Categorías válidas: ${AI_CATEGORIES.join(', ')}. ` +
      'Contexto: el titular mueve dinero entre sus cuentas; la financiación desde la cuenta del salario es "transfer", ' +
      'los envíos para los perros son "pets", la previsión/pensión es "savings" y la hipoteca es "loans". ' +
      'Responde solo JSON con la forma {"categorias": {"<hash>": "<categoria>"}}.',
    JSON.stringify(movements),
    0
  )) as { categorias?: Record<string, string>; categories?: Record<string, string> }
  const raw = parsed.categorias ?? parsed.categories ?? parsed
  const result: Record<string, string> = {}
  for (const movement of movements) {
    const category = (raw as Record<string, string>)?.[movement.hash]
    if (typeof category === 'string' && (AI_CATEGORIES as readonly string[]).includes(category)) {
      result[movement.hash] = category
    }
  }
  return result
}

async function chatJson(config: AiCategorizerConfig, system: string, user: string): Promise<unknown> {
  return chatJsonWithPool(config, system, user, 0.4)
}

export async function testAiConnection(config: AiCategorizerConfig): Promise<void> {
  await chatJson(config, 'Responde solo JSON.', '{"ok": true}')
}

export interface AiKitchenPlan {
  meals: Array<{
    day: string
    title: string
    prepMinutes: number
    estimatedCostPerServingCents: number
    usesPantryItems: string[]
    missingIngredients: Array<{ name: string; estimatedCents: number; unit: string }>
  }>
  shoppingList: Array<{
    name: string
    quantity: number
    unit: string
    estimatedUnitCents: number
    section: 'fresh' | 'pantry' | 'household' | 'other'
  }>
  estimatedTotalCents: number
  notes: string
}

/**
 * Weekly meal plan + shopping list from pantry and remaining food budget.
 * Prices are the model's estimates for Italian supermarkets, not live
 * prices: the UI must label them as estimates.
 */
export async function generateKitchenPlan(
  config: AiCategorizerConfig,
  input: {
    lang: 'es' | 'it'
    pantry: Array<{ name: string; quantity: number; unit: string }>
    foodBudgetRemainingCents: number
    existingShopping: string[]
  }
): Promise<AiKitchenPlan> {
  const parsed = (await chatJson(
    config,
    'Eres el asistente de cocina y presupuesto de un hogar en Italia. ' +
      'Propón un menú de 7 días sencillo y barato aprovechando la despensa, sin superar el presupuesto de comida restante. ' +
      'Precios estimados realistas de supermercado italiano en céntimos. ' +
      'Responde solo JSON: {"meals":[{"day":"Lunes","title":"...","prepMinutes":20,"estimatedCostPerServingCents":180,"usesPantryItems":["..."],"missingIngredients":[{"name":"...","estimatedCents":150,"unit":"pack"}]}],' +
      '"shoppingList":[{"name":"...","quantity":1,"unit":"pack","estimatedUnitCents":150,"section":"fresh"}],' +
      '"estimatedTotalCents":0,"notes":"..."}',
    JSON.stringify(input)
  )) as Partial<AiKitchenPlan>

  const meals = Array.isArray(parsed.meals) ? parsed.meals : []
  const shoppingList = Array.isArray(parsed.shoppingList) ? parsed.shoppingList : []
  return {
    meals: meals.map(m => ({
      day: String(m.day ?? ''),
      title: String(m.title ?? ''),
      prepMinutes: Number(m.prepMinutes) || 20,
      estimatedCostPerServingCents: Number(m.estimatedCostPerServingCents) || 0,
      usesPantryItems: Array.isArray(m.usesPantryItems) ? m.usesPantryItems.map(String) : [],
      missingIngredients: Array.isArray(m.missingIngredients)
        ? m.missingIngredients.map(i => ({
            name: String(i.name ?? ''),
            estimatedCents: Number(i.estimatedCents) || 0,
            unit: String(i.unit ?? 'ud')
          }))
        : []
    })),
    shoppingList: shoppingList.map(i => ({
      name: String(i.name ?? ''),
      quantity: Number(i.quantity) || 1,
      unit: String(i.unit ?? 'ud'),
      estimatedUnitCents: Number(i.estimatedUnitCents) || 0,
      section: (['fresh', 'pantry', 'household', 'other'].includes(i.section)
        ? i.section
        : 'fresh') as AiKitchenPlan['shoppingList'][number]['section']
    })),
    estimatedTotalCents: Number(parsed.estimatedTotalCents) || 0,
    notes: String(parsed.notes ?? '')
  }
}

export interface AiFinanceAnalysis {
  summary: string
  savingsOpportunities: Array<{
    title: string
    detail: string
    estimatedMonthlySavingCents: number
  }>
  warnings: string[]
  suggestedBudgetAdjustments: Array<{ category: string; suggestion: string }>
}

/**
 * Savings analysis over aggregated spending (categories and top merchants
 * per month). The app sends aggregates, not the full movement list.
 */
export async function analyzeFinancesWithAi(
  config: AiCategorizerConfig,
  input: {
    lang: 'es' | 'it'
    months: Array<{
      yearMonth: string
      incomeCents: number
      expenseByCategory: Record<string, number>
      topMerchants: Array<{ name: string; totalCents: number; count: number }>
    }>
    fixedMonthlyCents: number
  }
): Promise<AiFinanceAnalysis> {
  const parsed = (await chatJson(
    config,
    'Eres el analista financiero de un hogar en Italia. Analiza los gastos agregados por categoría y comercio, ' +
      'detecta dónde se puede ahorrar de verdad (suscripciones, restaurantes, compras repetidas, recibos que suben) ' +
      'y propón acciones concretas con ahorro mensual estimado en céntimos. No inventes datos que no estén en la entrada. ' +
      'Responde solo JSON: {"summary":"...","savingsOpportunities":[{"title":"...","detail":"...","estimatedMonthlySavingCents":0}],' +
      '"warnings":["..."],"suggestedBudgetAdjustments":[{"category":"...","suggestion":"..."}]}',
    JSON.stringify(input)
  )) as Partial<AiFinanceAnalysis>
  return {
    summary: String(parsed.summary ?? ''),
    savingsOpportunities: Array.isArray(parsed.savingsOpportunities)
      ? parsed.savingsOpportunities.map(o => ({
          title: String(o.title ?? ''),
          detail: String(o.detail ?? ''),
          estimatedMonthlySavingCents: Number(o.estimatedMonthlySavingCents) || 0
        }))
      : [],
    warnings: Array.isArray(parsed.warnings) ? parsed.warnings.map(String) : [],
    suggestedBudgetAdjustments: Array.isArray(parsed.suggestedBudgetAdjustments)
      ? parsed.suggestedBudgetAdjustments.map(a => ({
          category: String(a.category ?? ''),
          suggestion: String(a.suggestion ?? '')
        }))
      : []
  }
}

/**
 * Plain-language explanation of the deterministic bill forecast.
 * Only aggregates are sent (service, monthly cost, next charge), never
 * account data. Without a key the local forecast still works on its own.
 */
export async function explainBillForecastWithAi(
  config: AiCategorizerConfig,
  input: {
    lang: 'es' | 'it'
    setAsideMonthlyCents: number
    services: Array<{
      utilityType: string
      monthlyCents: number
      nextBillCents: number
      lastVsForecastPercent: number | null
      estimatedReading: boolean
    }>
    nextCharge?: { utilityType: string; dueDate: string; totalCents: number }
  }
): Promise<string> {
  const parsed = (await chatJson(
    config,
    'Explicas en lenguaje muy simple, en el idioma indicado (es o it), cuánto debe apartar un hogar ' +
      'cada mes para sus facturas de servicios según la previsión calculada por la app. ' +
      'Máximo 3 frases cortas: cuánto apartar, qué servicio pesa más y un consejo práctico ' +
      '(por ejemplo enviar la autolettura si el consumo es estimado). No inventes cifras: usa solo las de la entrada, en euros. ' +
      'Responde solo JSON: {"explanation":"..."}',
    JSON.stringify(input)
  )) as { explanation?: string }
  return String(parsed.explanation ?? '')
}

export interface AiBillFields {
  utilityType?: string
  provider?: string
  periodStart?: string
  periodEnd?: string
  dueDate?: string
  consumption?: number
  totalEuros?: number
  oneOffEuros?: number
  estimated?: boolean
}

/**
 * Fallback extraction for bills the local parser does not recognize.
 * Caller must pass text already cleaned of identifiers (IBAN, fiscal
 * code, POD, long numbers). Result only fills an editable preview.
 */
export async function extractBillWithAi(
  config: AiCategorizerConfig,
  cleanedText: string
): Promise<AiBillFields> {
  const parsed = (await chatJson(
    config,
    'Extraes los campos de una factura italiana de servicios (luz, gas, agua, fibra). ' +
      'Responde solo JSON con: utilityType ("electricity"|"gas"|"water"|"internet"|"other"), ' +
      'provider, periodStart y periodEnd y dueDate en YYYY-MM-DD, consumption número, ' +
      'totalEuros número, oneOffEuros número (activación/depósito/trabajos únicos, sin IVA si no se sabe), ' +
      'estimated booleano. Omite campos que no aparezcan. No inventes cifras.',
    cleanedText
  )) as AiBillFields
  return parsed ?? {}
}
