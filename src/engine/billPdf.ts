import type { UtilityType } from '../types/models'

export interface ParsedBill {
  utilityType: UtilityType
  provider?: string
  periodStart?: string
  periodEnd?: string
  dueDate?: string
  consumption?: number
  totalCents?: number
  oneOffCents?: number
  estimated?: boolean
  /** How many key fields (type,total,due,period) were found. */
  confidence: number
}

/** Italian amount "1.234,56" or "506,29" -> cents. */
export function parseItalianAmountToCents(raw: string): number | undefined {
  const m = raw.replace(/\s/g, '').match(/-?\d{1,3}(?:\.\d{3})*(?:,\d{2})|-?\d+(?:,\d{2})?/)
  if (!m) return undefined
  const normalized = m[0].replace(/\./g, '').replace(',', '.')
  const value = Number(normalized)
  return Number.isFinite(value) ? Math.round(value * 100) : undefined
}

function isoDate(d: string, m: string, y: string): string {
  return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
}

function findDateAfter(text: string, pattern: RegExp): string | undefined {
  const m = text.match(pattern)
  return m ? isoDate(m[1], m[2], m[3]) : undefined
}

const MONTHS: Record<string, number> = {
  gennaio: 1, febbraio: 2, marzo: 3, aprile: 4, maggio: 5, giugno: 6,
  luglio: 7, agosto: 8, settembre: 9, ottobre: 10, novembre: 11, dicembre: 12
}

export function detectUtilityType(text: string): UtilityType {
  const t = text.toLowerCase()
  if (/pavia acque|servizio idrico|acquedotto/.test(t)) return 'water'
  if (/\bsmc\b/.test(t)) return 'gas'
  if (/\bkwh\b/.test(t)) return 'electricity'
  if (/fibra|internet|adsl/.test(t)) return 'internet'
  return 'other'
}

export function parseBillText(rawText: string): ParsedBill {
  const text = rawText.replace(/\u00a0/g, ' ')
  const utilityType = detectUtilityType(text)
  const provider = /plenitude/i.test(text)
    ? 'Eni Plenitude'
    : /pavia acque/i.test(text)
      ? 'Pavia Acque'
      : undefined

  const totalMatch =
    text.match(/totale da pagare(?:\s+entro il\s+\d{2}\/\d{2}\/\d{4})?\s*[:€]?\s*(-?[\d.]+,\d{2})\s*€?/i) ??
    text.match(/totale bolletta\s*[:€]?\s*(-?[\d.]+,\d{2})/i) ??
    text.match(/saldo pari a\s*€?\s*(-?[\d.]+,\d{2})/i) ??
    text.match(/totale da pagare per questa bolletta\s*(-?[\d.]+,\d{2})/i)
  const totalCents = totalMatch ? parseItalianAmountToCents(totalMatch[1]) : undefined

  const dueDate =
    findDateAfter(text, /totale da pagare entro il\s+(\d{2})\/(\d{2})\/(\d{4})/i) ??
    findDateAfter(text, /addebito[^.]{0,60}?il\s+(\d{2})\/(\d{2})\/(\d{4})/i) ??
    findDateAfter(text, /scadenza[\s\S]{0,300}?(\d{2})\/(\d{2})\/(\d{4})/i)

  let periodStart: string | undefined
  let periodEnd: string | undefined
  const period = text.match(
    /periodo di fatturazione:?\s*dal\s+(\d{2})\/(\d{2})\/(\d{4})\s+al\s+(\d{2})\/(\d{2})\/(\d{4})/i
  )
  if (period) {
    periodStart = isoDate(period[1], period[2], period[3])
    periodEnd = isoDate(period[4], period[5], period[6])
  } else {
    const months = text.match(
      /periodo\s+([a-zà]+)\s*[-–]\s*([a-zà]+)\s+(\d{4})/i
    )
    if (months && MONTHS[months[1].toLowerCase()] && MONTHS[months[2].toLowerCase()]) {
      const y = months[3]
      const m1 = MONTHS[months[1].toLowerCase()]
      const m2 = MONTHS[months[2].toLowerCase()]
      periodStart = `${y}-${String(m1).padStart(2, '0')}-01`
      const lastDay = new Date(Number(y), m2, 0).getDate()
      periodEnd = `${y}-${String(m2).padStart(2, '0')}-${lastDay}`
    }
  }

  let consumption: number | undefined
  const consPatterns =
    utilityType === 'electricity'
      ? [/consumo del periodo[^0-9]*(\d+(?:[.,]\d+)?)\s*kwh/i, /(\d+(?:[.,]\d+)?)\s*kwh/i]
      : utilityType === 'gas'
        ? [/consumo[^0-9]*(\d+(?:[.,]\d+)?)\s*smc/i, /(\d+(?:[.,]\d+)?)\s*smc/i]
        : utilityType === 'water'
          ? [/consumo\s*mc[^0-9]*(\d+(?:[.,]\d+)?)/i, /(\d+(?:[.,]\d+)?)\s*mc\b/i]
          : []
  for (const p of consPatterns) {
    const m = text.match(p)
    if (m) {
      consumption = Number(m[1].replace(',', '.'))
      break
    }
  }

  // One-off lines: activation, deposit (net of refunds), technical work, power upgrade.
  let oneOff = 0
  let oneOffFound = false
  for (const line of text.split('\n')) {
    if (
      /attivazione|deposito cauzionale|intervento tecnico|aumento di potenza|accertamento documentale|posa e attivazione/i.test(
        line
      )
    ) {
      const amounts = line.match(/-?[\d.]+,\d{2}/g)
      if (amounts?.length) {
        const cents = parseItalianAmountToCents(amounts[amounts.length - 1])
        if (cents != null) {
          oneOff += /restituzione/i.test(line) ? -Math.abs(cents) : cents
          oneOffFound = true
        }
      }
    }
  }

  const estimated = /consumo[^.]{0,40}stimat|stimata|di cui stimati/i.test(text) || undefined
  const confidence =
    (utilityType !== 'other' ? 1 : 0) +
    (totalCents != null ? 1 : 0) +
    (dueDate ? 1 : 0) +
    (periodStart && periodEnd ? 1 : 0)

  return {
    utilityType,
    provider,
    periodStart,
    periodEnd,
    dueDate,
    consumption,
    totalCents,
    oneOffCents: oneOffFound && oneOff > 0 ? oneOff : undefined,
    estimated,
    confidence
  }
}

/** Strip identifiers before any AI call: IBAN, fiscal code, POD/PDR, long numbers, emails. */
export function cleanBillTextForAi(text: string): string {
  return text
    .replace(/\bIT\d{2}[A-Z0-9]{10,30}\b/gi, '[IBAN]')
    .replace(/\b[A-Z]{6}\d{2}[A-Z]\d{2}[A-Z]\d{3}[A-Z]\b/g, '[CF]')
    .replace(/\bIT\d{3}E\d{8,}\b/g, '[POD]')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]')
    .replace(/\b\d{9,}\b/g, '[numero]')
    .slice(0, 12000)
}

/** Extract text from a PDF entirely in the browser. pdfjs loads on demand. */
export async function extractPdfText(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist')
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  const data = await file.arrayBuffer()
  const doc = await pdfjs.getDocument({ data }).promise
  const pages: string[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    let line = ''
    for (const item of content.items) {
      if ('str' in item) {
        line += item.str + (item.hasEOL ? '\n' : ' ')
      }
    }
    pages.push(line)
  }
  return pages.join('\n')
}
