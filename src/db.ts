import Dexie, { type EntityTable } from 'dexie'

export type Frequency = 'monthly' | 'quarterly' | 'yearly'
export type Transaction = {
  id?: number
  type: 'income' | 'expense'
  amountCents: number
  description: string
  category: string
  date: string
  recurring: boolean
  frequency?: Frequency
  createdAt: number
}

const db = new Dexie('CasaDatabase') as Dexie & {
  transactions: EntityTable<Transaction, 'id'>
}
db.version(1).stores({ transactions: '++id,type,date,category,recurring' })
export { db }
