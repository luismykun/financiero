import { useEffect, useMemo, useRef, useState } from 'react'
import { PiggyBank, Sparkles } from 'lucide-react'
import { forecastBills } from '../engine/billForecast'
import { formatMoney } from '../engine/money'
import { getUtilityLabel } from '../i18n/translations'
import { explainBillForecastWithAi, loadAiConfig } from '../services/aiCategorizer'
import type { Language, UtilityRecord } from '../types/models'

const CACHE_KEY = 'casa-ai-bill-forecast'

/**
 * One clear card: how much to set aside per month for bills, the next
 * charge, and the per-service breakdown. The numbers are deterministic
 * and local; if a Gemini key is configured, a plain-language explanation
 * is generated automatically (standby: retried on open/reconnect when
 * models are saturated) and cached per forecast signature.
 */
export function BillForecastCard({ lang, utilities }: { lang: Language; utilities: UtilityRecord[] }) {
  const isIt = lang === 'it'
  const today = new Date().toISOString().slice(0, 10)
  const forecast = useMemo(() => forecastBills(utilities, today), [utilities, today])
  const signature = useMemo(
    () =>
      JSON.stringify({
        total: forecast.setAsideMonthlyCents,
        services: forecast.services.map(s => [s.utilityType, s.monthlyCents, s.bills]),
        next: forecast.nextCharge?.dueDate
      }),
    [forecast]
  )
  const [explanation, setExplanation] = useState<string>(() => {
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null')
      return cached?.signature === signature ? String(cached.text ?? '') : ''
    } catch {
      return ''
    }
  })
  const [pending, setPending] = useState(false)
  const running = useRef(false)

  useEffect(() => {
    if (forecast.services.length === 0 || !loadAiConfig().apiKey) return
    let cachedSignature = ''
    try {
      cachedSignature = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null')?.signature ?? ''
    } catch {
      cachedSignature = ''
    }
    if (cachedSignature === signature) return

    let cancelled = false
    async function run() {
      if (running.current || !navigator.onLine) return
      running.current = true
      setPending(true)
      try {
        const text = await explainBillForecastWithAi(loadAiConfig(), {
          lang,
          setAsideMonthlyCents: forecast.setAsideMonthlyCents,
          services: forecast.services.map(s => ({
            utilityType: s.utilityType,
            monthlyCents: s.monthlyCents,
            nextBillCents: s.nextBillCents,
            lastVsForecastPercent: s.lastVsForecastPercent,
            estimatedReading: s.estimatedReading
          })),
          nextCharge: forecast.nextCharge
        })
        if (!cancelled && text) {
          setExplanation(text)
          localStorage.setItem(CACHE_KEY, JSON.stringify({ signature, text, at: Date.now() }))
        }
      } catch {
        // Standby: stays pending and retries on reconnect / next open.
        if (!cancelled) setPending(true)
      } finally {
        running.current = false
        if (!cancelled) setPending(false)
      }
    }
    void run()
    const retry = () => void run()
    window.addEventListener('online', retry)
    return () => {
      cancelled = true
      window.removeEventListener('online', retry)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature])

  if (forecast.services.length === 0) return null

  return (
    <section className="card">
      <h2>
        <PiggyBank size={17} />{' '}
        {isIt ? 'Previsione bollette: quanto mettere da parte' : 'Previsión de facturas: cuánto apartar'}
      </h2>
      <p style={{ fontSize: 22, fontWeight: 700, margin: '6px 0' }}>
        {formatMoney(forecast.setAsideMonthlyCents, lang)}/{isIt ? 'mese' : 'mes'}
      </p>
      {forecast.nextCharge && (
        <p className="muted-sm">
          ⚠️ {isIt ? 'Prossimo addebito' : 'Próximo cargo'}:{' '}
          {getUtilityLabel(forecast.nextCharge.utilityType, lang)}{' '}
          {formatMoney(forecast.nextCharge.totalCents, lang)} · {forecast.nextCharge.dueDate}
          {forecast.nextCharge.daysUntil <= 1
            ? isIt
              ? ' — lascia i soldi sul conto oggi'
              : ' — deja el dinero en la cuenta hoy'
            : ''}
        </p>
      )}
      <div>
        {forecast.services.map(s => (
          <article
            key={s.utilityType}
            style={{ padding: '7px 0', borderBottom: '1px solid rgba(148,163,184,0.18)' }}
          >
            <b>{getUtilityLabel(s.utilityType, lang)}</b>{' '}
            {formatMoney(s.monthlyCents, lang)}/{isIt ? 'mese' : 'mes'}
            <div className="muted-sm">
              {isIt ? 'Prossima bolletta stimata' : 'Próxima factura estimada'} ~{' '}
              {formatMoney(s.nextBillCents, lang)}
              {s.lastVsForecastPercent != null &&
                ` · ${isIt ? 'ultima vs previsione' : 'última vs previsión'} ${
                  s.lastVsForecastPercent > 0 ? '+' : ''
                }${s.lastVsForecastPercent}%`}
              {s.estimatedReading &&
                (isIt ? ' · consumo stimato: invia autolettura' : ' · consumo estimado: manda autolettura')}
            </div>
          </article>
        ))}
      </div>
      {explanation ? (
        <p style={{ marginTop: 10 }}>
          <Sparkles size={14} /> {explanation}
        </p>
      ) : (
        pending && (
          <p className="muted-sm" style={{ marginTop: 10 }}>
            {isIt
              ? 'Spiegazione IA in attesa (standby), si genera da sola appena possibile.'
              : 'Explicación IA en espera (standby), se genera sola en cuanto se pueda.'}
          </p>
        )
      )}
    </section>
  )
}
