import { db } from '../db/database'
import {
  categorizeWithAi,
  loadAiConfig,
  type AiMovementInput
} from './aiCategorizer'

/**
 * Proactive AI queue. When an AI job cannot run right now (models
 * saturated, offline), it stays pending here and the app retries it
 * automatically on open, when connectivity returns, when the app becomes
 * visible again and every few minutes while open. A PWA cannot run while
 * fully closed, so "standby" means: first chance the app is alive again.
 */

const QUEUE_KEY = 'casa-ai-queue'
const ANALYSIS_FLAG_KEY = 'casa-ai-analysis-pending'

export interface PendingCategorizeJob {
  id: string
  type: 'categorize'
  movements: AiMovementInput[]
  createdAt: number
  attempts: number
}

function loadQueue(): PendingCategorizeJob[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(QUEUE_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveQueue(queue: PendingCategorizeJob[]) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(queue))
}

export function pendingAiJobs(): number {
  return loadQueue().length
}

export function enqueueCategorize(movements: AiMovementInput[]) {
  if (movements.length === 0) return
  const queue = loadQueue()
  queue.push({
    id: `cat-${Date.now()}`,
    type: 'categorize',
    movements,
    createdAt: Date.now(),
    attempts: 0
  })
  saveQueue(queue)
}

export function requestFinanceAnalysis() {
  localStorage.setItem(ANALYSIS_FLAG_KEY, String(Date.now()))
}

export function financeAnalysisRequestedAt(): number {
  return Number(localStorage.getItem(ANALYSIS_FLAG_KEY) ?? 0)
}

export function clearFinanceAnalysisRequest() {
  localStorage.removeItem(ANALYSIS_FLAG_KEY)
}

let processing = false

/**
 * Runs pending categorize jobs and applies the AI categories to the
 * imported transactions (matched by externalHash). Returns how many
 * transactions were updated. Safe to call repeatedly.
 */
export async function processAiQueue(): Promise<number> {
  if (processing || !navigator.onLine) return 0
  const config = loadAiConfig()
  if (!config.apiKey) return 0
  const queue = loadQueue()
  if (queue.length === 0) return 0
  processing = true
  let updated = 0
  try {
    const remaining: PendingCategorizeJob[] = []
    for (const job of queue) {
      try {
        const result = await categorizeWithAi(config, job.movements)
        for (const [hash, category] of Object.entries(result)) {
          const tx = await db.transactions.where('externalHash').equals(hash).first()
          if (tx?.id != null && tx.category !== category) {
            await db.transactions.update(tx.id, {
              category,
              isInternalTransfer: category === 'transfer'
            })
            updated++
          }
        }
      } catch {
        remaining.push({ ...job, attempts: job.attempts + 1 })
      }
    }
    saveQueue(remaining)
  } finally {
    processing = false
  }
  return updated
}
