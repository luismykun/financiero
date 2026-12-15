import { describe, expect, it } from 'vitest'
import { cleanBillTextForAi, parseBillText } from './billPdf'

const gasBill = `
Bolletta Gas
Contratto intestato a: MARIO ROSSI
Periodo di fatturazione: dal 20/10/2026 al 30/11/2026
Totale da pagare entro il 29/12/2026 506,29 €
Consumo del periodo di fatturazione 321 Smc
(di cui stimati 321 Smc)
Addebito deposito cauzionale GAS 150,00 €
Costo gestione per Posa e attivazione Gas 35,00 €
Restituzione deposito cauzionale GAS -150,00 €
Eni Plenitude
`

const luceBill = `
Bolletta Luce
Periodo di fatturazione: dal 06/10/2026 al 30/11/2026
Totale da pagare entro il 30/12/2026
414,48 €
Consumo del periodo 326 kWh
Costo Distributore per intervento tecnico di rete 205,59 €
Eni Plenitude
`

const acquaBill = `
Pavia Acque
consumi relativi al periodo AGOSTO - OTTOBRE 2026
Consumo mc 2 Totale bolletta € 103,12 Scadenza 18/12/2026
`

describe('parseBillText', () => {
  it('parses a Plenitude gas bill with estimated consumption and net one-offs', () => {
    const b = parseBillText(gasBill)
    expect(b.utilityType).toBe('gas')
    expect(b.provider).toBe('Eni Plenitude')
    expect(b.totalCents).toBe(50629)
    expect(b.dueDate).toBe('2026-12-29')
    expect(b.periodStart).toBe('2026-10-20')
    expect(b.periodEnd).toBe('2026-11-30')
    expect(b.consumption).toBe(321)
    expect(b.estimated).toBe(true)
    expect(b.oneOffCents).toBe(3500)
    expect(b.confidence).toBe(4)
  })

  it('parses a luce bill with total on the next line', () => {
    const b = parseBillText(luceBill)
    expect(b.utilityType).toBe('electricity')
    expect(b.totalCents).toBe(41448)
    expect(b.consumption).toBe(326)
    expect(b.oneOffCents).toBe(20559)
  })

  it('parses a Pavia Acque water bill with month period', () => {
    const b = parseBillText(acquaBill)
    expect(b.utilityType).toBe('water')
    expect(b.totalCents).toBe(10312)
    expect(b.dueDate).toBe('2026-12-18')
    expect(b.periodStart).toBe('2026-08-01')
    expect(b.periodEnd).toBe('2026-10-31')
  })

  it('strips identifiers before AI', () => {
    const cleaned = cleanBillTextForAi(
      'IBAN IT60X0542811101000000123456 CF RSSMRA80A01H501U POD IT001E12345678 mail a@b.it cliente 900323710294'
    )
    expect(cleaned).not.toContain('IT60X')
    expect(cleaned).not.toContain('RSSMRA')
    expect(cleaned).not.toContain('900323710294')
  })
})
