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
async function fetchAiWithRetry(url: string, init: RequestInit): Promise<Response> {
  let lastError: unknown = null
  for (let attempt = 0; attempt < 3; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 60000)
    try {
      const response = await fetch(url, { ...init, signal: controller.signal })
      if (response.status !== 503 && response.status !== 429) return response
      lastError = new Error(`La IA respondió ${response.status} (saturada, reintentando)`)
      if (attempt === 2) return response
    } catch (error) {
      lastError = error
      if (attempt === 2) {
        throw new Error(
          error instanceof DOMException && error.name === 'AbortError'
            ? 'La IA tardó demasiado (60 s). Prueba otra vez.'
            : 'No se pudo conectar con la IA. Revisa tu conexión y prueba otra vez.'
        )
      }
    } finally {
      clearTimeout(timer)
    }
    await new Promise(resolve => setTimeout(resolve, 2000 * (attempt + 1)))
  }
  throw lastError instanceof Error ? lastError : new Error('Error de IA')
}

export async function categorizeWithAi(
  config: AiCategorizerConfig,
  movements: AiMovementInput[]
): Promise<Record<string, string>> {
  if (!config.endpoint || !config.model || !config.apiKey) {
    throw new Error('Configura endpoint, modelo y clave API de IA')
  }
  const base = config.endpoint.replace(/\/$/, '')
  const response = await fetchAiWithRetry(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`
    },
    body: JSON.stringify({
      model: config.model,
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'Clasificas movimientos bancarios italianos de un hogar en categorías fijas. ' +
            `Categorías válidas: ${AI_CATEGORIES.join(', ')}. ` +
            'Contexto: el titular mueve dinero entre sus cuentas; la financiación desde la cuenta del salario es "transfer", ' +
            'los envíos para los perros son "pets", la previsión/pensión es "savings" y la hipoteca es "loans". ' +
            'Responde solo JSON con la forma {"categorias": {"<hash>": "<categoria>"}}.'
        },
        {
          role: 'user',
          content: JSON.stringify(movements)
        }
      ]
    })
  })
  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(`La IA respondió ${response.status}${detail ? `: ${detail.slice(0, 180)}` : ''}`)
  }
  const data = await response.json()
  const content = data?.choices?.[0]?.message?.content
  if (typeof content !== 'string') throw new Error('Respuesta de IA no válida')
  const parsed = JSON.parse(content)
  const raw = parsed.categorias ?? parsed.categories ?? parsed
  const result: Record<string, string> = {}
  for (const movement of movements) {
    const category = raw?.[movement.hash]
    if (typeof category === 'string' && (AI_CATEGORIES as readonly string[]).includes(category)) {
      result[movement.hash] = category
    }
  }
  return result
}

async function chatJson(config: AiCategorizerConfig, system: string, user: string): Promise<unknown> {
  if (!config.endpoint || !config.model || !config.apiKey) {
    throw new Error('Configura tu clave de IA en Ajustes')
  }
  const base = config.endpoint.replace(/\/$/, '')
  const response = await fetchAiWithRetry(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`
    },
    body: JSON.stringify({
      model: config.model,
      temperature: 0.4,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user }
      ]
    })
  })
  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(`La IA respondió ${response.status}${detail ? `: ${detail.slice(0, 180)}` : ''}`)
  }
  const data = await response.json()
  const content = data?.choices?.[0]?.message?.content
  if (typeof content !== 'string') throw new Error('Respuesta de IA no válida')
  return JSON.parse(content)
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
