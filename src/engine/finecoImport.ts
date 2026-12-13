import type { CasaDB } from '../db/database'
import type { Transaction } from '../types/models'

export type FinecoRow = Record<string, unknown>

export interface FinecoMovement {
  transaction: Omit<Transaction, 'id'>
  operation: string
  moneymap?: string
  pending: boolean
  internalKind: 'none' | 'funding' | 'own_out'
  destinationLast4?: string
}

export interface FinecoParseResult {
  movements: FinecoMovement[]
  periodLabel?: string
  finalBalanceCents?: number
  accountLast4?: string
}

export interface FinecoImportResult {
  inserted: number
  updated: number
  duplicates: number
  batchId: string
}

const MONEYMAP_CATEGORY: Record<string, string> = {
  Alimentari: 'supermarket',
  'Hotel Ristoranti e Viaggi': 'restaurants',
  Trasporti: 'transport',
  Casa: 'household',
  Utenze: 'household',
  'Internet Telefono e Tecnologia': 'internet',
  'E-Commerce': 'shopping',
  'Giochi Cultura e Spettacoli': 'entertainment',
  'Salute e Bellezza': 'health',
  'Abbigliamento e Accessori': 'shopping',
  'Mutui, finanziamenti e assicurazioni': 'insurance',
  'Tasse e tributi': 'other_fixed',
  'Altre spese': 'unexpected',
  'Altre Entrate': 'other',
  Rimborsi: 'occasional'
}

export function cleanFinecoDescription(value: unknown): string {
  return String(value ?? '')
    .replace(/\bIT\d{2}[A-Z][0-9A-Z]{10,}\b/gi, '[IBAN]')
    .replace(/\b(?:\d[ -]?){13,19}\b/g, '[carta]')
    .replace(/\s+/g, ' ')
    .trim()
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
}

export function finecoHash(parts: Array<string | number>): string {
  const text = parts.join('|')
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')
}

function toDateString(value: unknown): string | undefined {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear()
    const m = String(value.getMonth() + 1).padStart(2, '0')
    const d = String(value.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  if (typeof value === 'number' && value > 20000) {
    // Excel serial date
    const date = new Date(Math.round((value - 25569) * 86400 * 1000))
    return date.toISOString().slice(0, 10)
  }
  if (typeof value === 'string') {
    const match = value.trim().match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
    if (match) return `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`
    if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10)
  }
  return undefined
}

function toCents(value: unknown): number {
  if (typeof value === 'number') return Math.round(Math.abs(value) * 100)
  if (typeof value === 'string') {
    const parsed = Number(value.replace(/\./g, '').replace(',', '.').replace(/[^0-9.-]/g, ''))
    return Number.isFinite(parsed) ? Math.round(Math.abs(parsed) * 100) : 0
  }
  return 0
}

function merchantCategory(description: string, operation: string): string | undefined {
  const text = normalize(`${operation} ${description}`)
  if (/NETFLIX|SPOTIFY|AMAZON PRIME|DISNEY|HBO|YOUTUBE/.test(text)) return 'subscriptions'
  if (/ENI PLENITUDE|PLENITUDE|A2A|IREN|ENEL/.test(text)) return 'electricity'
  if (/ESSELUNGA|TOSANO|LIDL|COOP|CONAD|CARREFOUR|EUROSPIN|ALDI|IN S MERCATO|PENNY|MD DISCOUNT|D PIU|IPER|BENNET|FAMILA|PAM|DESPAR|SIGMA|CRAI|DEC0|TODIS|MAURYS|ACQUA E SAPONE|TIGOTA/.test(text)) return 'supermarket'
  if (/CIBO CANI|CANI|VETERINARI/.test(text)) return 'pets'
  if (/PREVIDENZA|FONDO PENSIONE/.test(text)) return 'savings'
  if (/MUTUO/.test(text)) return 'loans'
  if (/CANONE|IMPOSTA BOLLO/.test(text)) return 'other_fixed'
  if (/FARMACIA|CLINICA|DENTISTA/.test(text)) return 'health'
  if (/MCDONALD|MC DONALD|BURGER|PIZZA|RISTORANTE|TRATTORIA/.test(text)) return 'restaurants'
  return undefined
}

function isOwnTransfer(description: string, operation: string): boolean {
  const text = normalize(`${operation} ${description}`)
  return (
    /BONIFICO/.test(text) &&
    /CABALLERO TITO/.test(text) &&
    (/ORDINANTE CABALLERO|BENEFICIARIO CABALLERO|BENEFICIARIO LUIS MIGUEL/.test(text))
  )
}

export function parseFinecoRows(rows: FinecoRow[], now = Date.now()): FinecoParseResult {
  const movements: FinecoMovement[] = []
  const seen = new Map<string, number>()

  for (const row of rows) {
    const incomeCents = toCents(row.Entrate)
    const expenseCents = toCents(row.Uscite)
    if ((incomeCents === 0 && expenseCents === 0) || (incomeCents > 0 && expenseCents > 0)) continue

    const date = toDateString(row.Data_Valuta) ?? toDateString(row.Data_Operazione)
    if (!date) continue

    const operation = cleanFinecoDescription(row.Descrizione)
    const description = cleanFinecoDescription(row.Descrizione_Completa) || operation
    const state = cleanFinecoDescription(row.Stato)
    const moneymap = cleanFinecoDescription(row.Moneymap) || undefined
    const pending = /autorizzato/i.test(state)
    const type = incomeCents > 0 ? 'income' : 'expense'
    const amountCents = incomeCents || expenseCents
    const own = isOwnTransfer(description, operation)

    // Luis's account circuit: salary account -> Fineco (subscriptions/receipts)
    // is funding, not new income. Transfers out to his other accounts are
    // classified by destination in the preview: the recurring monthly
    // transfer to the dogs account is a pet expense at transfer time, other
    // own-account transfers stay neutral unless Luis recategorizes them.
    const internalKind: FinecoMovement['internalKind'] = own
      ? type === 'income'
        ? 'funding'
        : 'own_out'
      : 'none'
    const ibanMatch = String(row.Descrizione_Completa ?? '').match(/\bIT\d{2}[A-Z][0-9A-Z]{10,}\b/i)
    const destinationLast4 = ibanMatch ? ibanMatch[0].slice(-4) : undefined

    const causaleCategory = /CAUSALE (CIBO CANI|PREVIDENZA|MUTUO)/.test(normalize(description))
      ? merchantCategory(description, operation)
      : undefined
    const category =
      causaleCategory ??
      (internalKind !== 'none'
        ? 'transfer'
        : (merchantCategory(description, operation) ??
          (moneymap ? MONEYMAP_CATEGORY[moneymap] : undefined) ??
          (type === 'income' ? 'other' : 'unexpected')))

    const baseHash = finecoHash([
      date,
      type,
      amountCents,
      normalize(operation),
      normalize(description)
    ])
    const occurrence = (seen.get(baseHash) ?? 0) + 1
    seen.set(baseHash, occurrence)
    const externalHash = occurrence === 1 ? baseHash : `${baseHash}#${occurrence}`

    movements.push({
      operation,
      moneymap,
      pending,
      internalKind,
      destinationLast4,
      transaction: {
        type,
        amountCents,
        description,
        category,
        date,
        // Authorized movements count immediately in the safe daily limit:
        // variable expenses are summed regardless of status, and the pending
        // flag is kept in notes/source metadata for the preview.
        status: pending && type === 'income' ? 'expected' : 'completed',
        incomeType: type === 'income' ? (category === 'occasional' ? 'occasional' : 'other') : undefined,
        notes: pending ? 'Fineco: autorizzato, in attesa di contabilizzazione' : undefined,
        source: 'fineco',
        externalHash,
        rawDescription: description,
        isInternalTransfer: internalKind !== 'none' && !causaleCategory,
        createdAt: now
      }
    })
  }

  return { movements }
}

export function parseFinecoSheet(matrix: unknown[][], now = Date.now()): FinecoParseResult {
  const headerIndex = matrix.findIndex(row =>
    row.some(cell => String(cell ?? '').trim() === 'Data_Operazione')
  )
  if (headerIndex < 0) throw new Error('Formato Fineco no reconocido: falta la cabecera Data_Operazione')

  const headers = matrix[headerIndex].map(cell => String(cell ?? '').trim())
  const required = ['Data_Valuta', 'Entrate', 'Uscite', 'Descrizione', 'Descrizione_Completa', 'Stato']
  for (const name of required) {
    if (!headers.includes(name)) throw new Error(`Formato Fineco no reconocido: falta ${name}`)
  }

  let periodLabel: string | undefined
  let finalBalanceCents: number | undefined
  let accountLast4: string | undefined
  for (const row of matrix.slice(0, headerIndex)) {
    const text = row.map(cell => String(cell ?? '')).join(' ')
    if (/Periodo/i.test(text)) periodLabel = text.trim()
    const balance = text.match(/Saldo Finale:\s*([\d.,]+)/i)
    if (balance) finalBalanceCents = toCents(balance[1])
    const account = text.match(/Conto Corrente:\s*(\d+)/i)
    if (account) accountLast4 = account[1].slice(-4)
  }

  const rows = matrix.slice(headerIndex + 1).map(cells => {
    const row: FinecoRow = {}
    headers.forEach((header, index) => {
      if (header) row[header] = cells[index]
    })
    return row
  })

  return { ...parseFinecoRows(rows, now), periodLabel, finalBalanceCents, accountLast4 }
}

export async function readFinecoWorkbook(file: File): Promise<FinecoParseResult> {
  const XLSX = await import('xlsx')
  const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true })
  const sheetName = workbook.SheetNames.includes('Movimenti')
    ? 'Movimenti'
    : workbook.SheetNames[0]
  if (!sheetName) throw new Error('El archivo no contiene hojas')
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], {
    header: 1,
    raw: true,
    defval: null
  })
  return parseFinecoSheet(matrix)
}

export async function importFinecoMovements(
  database: CasaDB,
  parsed: FinecoParseResult,
  categoryOverrides: Record<string, string | { category: string; isInternalTransfer?: boolean }> = {}
): Promise<FinecoImportResult> {
  const batchId = `fineco-${Date.now()}`
  let inserted = 0
  let updated = 0
  let duplicates = 0

  await database.transaction('rw', database.transactions, database.importBatches, async () => {
    const existing = await database.transactions.where('source').equals('fineco').toArray()
    const byHash = new Map(existing.filter(t => t.externalHash).map(t => [t.externalHash!, t]))

    for (const movement of parsed.movements) {
      const tx = { ...movement.transaction, importBatchId: batchId }
      const override = tx.externalHash ? categoryOverrides[tx.externalHash] : undefined
      if (typeof override === 'string') tx.category = override
      else if (override) {
        tx.category = override.category
        if (override.isInternalTransfer != null) tx.isInternalTransfer = override.isInternalTransfer
      }

      const found = tx.externalHash ? byHash.get(tx.externalHash) : undefined
      if (found?.id != null) {
        const wasPending = Boolean(found.notes?.includes('autorizzato'))
        if (wasPending && !movement.pending) {
          await database.transactions.update(found.id, {
            status: 'completed',
            notes: undefined,
            date: tx.date,
            category: tx.category,
            importBatchId: batchId
          })
          updated++
        } else {
          duplicates++
        }
        continue
      }

      await database.transactions.add(tx)
      if (tx.externalHash) byHash.set(tx.externalHash, tx)
      inserted++
    }

    await database.importBatches.add({
      id: batchId,
      source: 'fineco',
      importedAt: Date.now(),
      periodLabel: parsed.periodLabel,
      accountLast4: parsed.accountLast4,
      finalBalanceCents: parsed.finalBalanceCents,
      inserted,
      updated,
      duplicates
    })
  })

  return { inserted, updated, duplicates, batchId }
}

export async function undoFinecoImport(database: CasaDB, batchId: string): Promise<number> {
  let removed = 0
  await database.transaction('rw', database.transactions, database.importBatches, async () => {
    removed = await database.transactions.where('importBatchId').equals(batchId).delete()
    await database.importBatches.delete(batchId)
  })
  return removed
}
