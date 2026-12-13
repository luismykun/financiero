import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { CasaDB } from '../db/database'
import {
  importFinecoMovements,
  parseFinecoRows,
  parseFinecoSheet,
  undoFinecoImport
} from './finecoImport'

const header = [
  'Data_Operazione',
  'Data_Valuta',
  'Entrate',
  'Uscite',
  'Descrizione',
  'Descrizione_Completa',
  'Stato',
  'Moneymap'
]

function sampleMatrix() {
  return [
    ['Conto Corrente: 1234567'],
    ['Periodo Dal: 01/11/2026 Al: 13/12/2026'],
    ['Saldo Finale: 1.094,90'],
    header,
    [
      new Date(2026, 11, 1),
      new Date(2026, 11, 1),
      700,
      null,
      'Bonifico Istantaneo',
      'Ordinante: CABALLERO TITO LUIS MIGUEL Beneficiario: Luis Miguel Caballero Tito IBAN: IT82X3608105100000000000000',
      'Contabilizzato',
      'Altre Entrate'
    ],
    [
      new Date(2026, 11, 2),
      new Date(2026, 11, 2),
      null,
      -150,
      'Bonifico Istantaneo',
      'Beneficiario: Caballero Tito Luis Miguel IBAN: IT60X0542811101000000123456',
      'Contabilizzato',
      'Altre spese'
    ],
    [
      '-',
      new Date(2026, 11, 12),
      null,
      -21.99,
      'VISA DEBIT',
      'PAYPAL *NETFLIX',
      'Autorizzato',
      null
    ],
    [
      new Date(2026, 11, 10),
      new Date(2026, 11, 10),
      null,
      -42.5,
      'Pagamento Visa Debit',
      'ESSELUNGA',
      'Contabilizzato',
      'Alimentari'
    ]
  ]
}

describe('Importador Fineco', () => {
  it('parsea la hoja real: financiación, perros, autorizado y categorías', () => {
    const parsed = parseFinecoSheet(sampleMatrix())
    expect(parsed.movements).toHaveLength(4)
    expect(parsed.accountLast4).toBe('4567')
    expect(parsed.finalBalanceCents).toBe(109490)

    const [funding, ownOut, netflix, supermarket] = parsed.movements
    expect(funding.internalKind).toBe('funding')
    expect(funding.transaction.isInternalTransfer).toBe(true)
    expect(funding.transaction.category).toBe('transfer')
    expect(funding.transaction.description).not.toMatch(/IT\d{2}[A-Z]/)

    expect(ownOut.internalKind).toBe('own_out')
    expect(ownOut.destinationLast4).toBe('3456')
    expect(ownOut.transaction.category).toBe('transfer')
    expect(ownOut.transaction.isInternalTransfer).toBe(true)

    expect(netflix.pending).toBe(true)
    expect(netflix.transaction.category).toBe('subscriptions')
    // Los autorizados cuentan enseguida: gasto completado a efectos de presupuesto
    expect(netflix.transaction.status).toBe('completed')

    expect(supermarket.transaction.category).toBe('supermarket')
    expect(supermarket.transaction.amountCents).toBe(4250)
  })

  it('reimportar el mismo archivo no duplica y el autorizado se actualiza al contabilizarse', async () => {
    const database = new CasaDB(`test-fineco-${Date.now()}`)
    const parsed = parseFinecoSheet(sampleMatrix())

    const first = await importFinecoMovements(database, parsed)
    expect(first.inserted).toBe(4)

    const second = await importFinecoMovements(database, parsed)
    expect(second.inserted).toBe(0)
    expect(second.duplicates).toBe(4)

    const settledMatrix = sampleMatrix()
    settledMatrix[6] = [
      new Date(2026, 11, 12),
      new Date(2026, 11, 12),
      null,
      -21.99,
      'VISA DEBIT',
      'PAYPAL *NETFLIX',
      'Contabilizzato',
      'Internet Telefono e Tecnologia'
    ]
    const third = await importFinecoMovements(database, parseFinecoSheet(settledMatrix))
    expect(third.inserted).toBe(0)
    expect(third.updated).toBe(1)

    expect(await database.transactions.count()).toBe(4)
    const removed = await undoFinecoImport(database, third.batchId)
    expect(removed).toBe(1)
    await database.delete()
  })

  it('dos movimientos idénticos el mismo día entran los dos', () => {
    const row = {
      Data_Operazione: new Date(2026, 11, 5),
      Data_Valuta: new Date(2026, 11, 5),
      Entrate: null,
      Uscite: -1.5,
      Descrizione: 'Pagamento Visa Debit',
      Descrizione_Completa: 'BAR CENTRALE',
      Stato: 'Contabilizzato',
      Moneymap: 'Hotel Ristoranti e Viaggi'
    }
    const parsed = parseFinecoRows([row, { ...row }])
    expect(parsed.movements).toHaveLength(2)
    expect(parsed.movements[0].transaction.externalHash).not.toBe(
      parsed.movements[1].transaction.externalHash
    )
  })

  it("IN'S Mercato autorizado sin Moneymap es supermercado, no imprevisto", () => {
    const parsed = parseFinecoRows([
      {
        Data_Operazione: '-',
        Data_Valuta: new Date(2026, 11, 10),
        Entrate: null,
        Uscite: -2.19,
        Descrizione: 'VISA DEBIT',
        Descrizione_Completa: "IN'S MERCATO - CDC 420",
        Stato: 'Autorizzato',
        Moneymap: null
      },
      {
        Data_Operazione: new Date(2026, 11, 12),
        Data_Valuta: new Date(2026, 11, 12),
        Entrate: null,
        Uscite: -30,
        Descrizione: 'Bonifico Istantaneo',
        Descrizione_Completa:
          'Beneficiario: Caballero Tito Luis Miguel IBAN: IT82X3608105100000000004158 Causale: cibo cani',
        Stato: 'Contabilizzato',
        Moneymap: 'Altre spese'
      }
    ])
    expect(parsed.movements[0].transaction.category).toBe('supermarket')
    expect(parsed.movements[1].transaction.category).toBe('pets')
    expect(parsed.movements[1].transaction.isInternalTransfer).toBe(false)
  })

  it('rechaza un formato desconocido sin tocar nada', () => {
    expect(() => parseFinecoSheet([['foo', 'bar']])).toThrow(/no reconocido/)
  })
})
