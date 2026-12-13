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
    if (raw) return { endpoint: '', model: '', apiKey: '', ...JSON.parse(raw) }
  } catch {
    // ignore corrupted local config
  }
  return {
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.5-flash',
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
export async function categorizeWithAi(
  config: AiCategorizerConfig,
  movements: AiMovementInput[]
): Promise<Record<string, string>> {
  if (!config.endpoint || !config.model || !config.apiKey) {
    throw new Error('Configura endpoint, modelo y clave API de IA')
  }
  const base = config.endpoint.replace(/\/$/, '')
  const response = await fetch(`${base}/chat/completions`, {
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
    throw new Error(`La IA respondió ${response.status}`)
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
