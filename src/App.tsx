import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Building2,
  Home,
  Moon,
  ReceiptText,
  Settings,
  Sun,
  TrendingUp,
  WifiOff
} from 'lucide-react'
import { db, DEFAULT_CONFIG, ensureDefaultConfig } from './db/database'
import {
  calculateCashFlowForecast,
  calculateCategoryBudgets,
  calculateMonthlySummary,
  calculateSafeSpendingLimits,
  shiftYearMonth,
  toYearMonth
} from './engine/financeEngine'
import { generateFinancialInsights } from './engine/insightsEngine'
import { clearAllData } from './engine/backup'
import { tr } from './i18n/translations'
import type { FixedExpense, Transaction } from './types/models'
import { DashboardTab } from './components/DashboardTab'
import { FinanceTab } from './components/FinanceTab'
import { BudgetTab } from './components/BudgetTab'
import { HouseTab, type HouseSection } from './components/HouseTab'
import { SettingsTab } from './components/SettingsTab'
import { FixedExpenseModal, TransactionModal } from './components/QuickModals'

type MainTab = 'home' | 'finance' | 'budget' | 'house' | 'settings'

export default function App() {
  const [tab, setTab] = useState<MainTab>('home')
  const [houseSection, setHouseSection] = useState<HouseSection>('utilities')
  const [yearMonth, setYearMonth] = useState(() => toYearMonth(new Date()))
  const [toast, setToast] = useState('')
  const [offline, setOffline] = useState(() => !navigator.onLine)

  const [txModalMode, setTxModalMode] = useState<'expense' | 'income' | null>(null)
  const [editingTx, setEditingTx] = useState<Transaction | null>(null)
  const [fixedModalOpen, setFixedModalOpen] = useState(false)
  const [editingFixed, setEditingFixed] = useState<FixedExpense | null>(null)

  useEffect(() => {
    void ensureDefaultConfig(db)
    const onOnline = () => setOffline(false)
    const onOffline = () => setOffline(true)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  const config = useLiveQuery(() => db.config.get('default')) ?? DEFAULT_CONFIG
  const transactions = useLiveQuery(() => db.transactions.toArray()) ?? []
  const fixedExpenses = useLiveQuery(() => db.fixedExpenses.toArray()) ?? []
  const budgetSettings = useLiveQuery(() => db.budgetSettings.toArray()) ?? []
  const utilities = useLiveQuery(() => db.utilities.toArray()) ?? []
  const pelletPurchases = useLiveQuery(() => db.pelletPurchases.toArray()) ?? []
  const pelletUsages = useLiveQuery(() => db.pelletUsages.toArray()) ?? []
  const inventory = useLiveQuery(() => db.inventory.toArray()) ?? []
  const maintenanceItems = useLiveQuery(() => db.maintenanceItems.toArray()) ?? []
  const maintenanceLogs = useLiveQuery(() => db.maintenanceLogs.toArray()) ?? []
  const documents = useLiveQuery(() => db.documents.toArray()) ?? []

  const lang = config.language
  const dark = config.theme === 'dark'

  const summary = useMemo(
    () => calculateMonthlySummary({ yearMonth, transactions, fixedExpenses, config }),
    [yearMonth, transactions, fixedExpenses, config]
  )

  const limits = useMemo(
    () => calculateSafeSpendingLimits({ summary, transactions, config }),
    [summary, transactions, config]
  )

  const categoryBudgets = useMemo(
    () =>
      calculateCategoryBudgets({
        summary,
        transactions,
        fixedExpenses,
        budgetSettings,
        config
      }),
    [summary, transactions, fixedExpenses, budgetSettings, config]
  )

  const cashFlow = useMemo(
    () => calculateCashFlowForecast({ yearMonth, transactions, fixedExpenses, config }),
    [yearMonth, transactions, fixedExpenses, config]
  )

  const insights = useMemo(
    () =>
      generateFinancialInsights({
        yearMonth,
        transactions,
        fixedExpenses,
        budgetSettings,
        utilities,
        config,
        lang,
        summary,
        limits,
        categoryBudgets
      }),
    [
      yearMonth,
      transactions,
      fixedExpenses,
      budgetSettings,
      utilities,
      config,
      lang,
      summary,
      limits,
      categoryBudgets
    ]
  )

  function showToast(text: string) {
    setToast(text)
    window.setTimeout(() => setToast(''), 2800)
  }

  async function toggleTheme() {
    await db.config.put({ ...config, theme: dark ? 'light' : 'dark' })
  }

  function handleQuickAction(
    action: 'expense' | 'income' | 'fixed' | 'consumption' | 'budget' | 'insights'
  ) {
    if (action === 'expense') {
      setEditingTx(null)
      setTxModalMode('expense')
    } else if (action === 'income') {
      setEditingTx(null)
      setTxModalMode('income')
    } else if (action === 'fixed') {
      setEditingFixed(null)
      setFixedModalOpen(true)
    } else if (action === 'consumption') {
      setHouseSection('utilities')
      setTab('house')
    } else if (action === 'budget') {
      setTab('budget')
    } else if (action === 'insights') {
      document.getElementById('casa-insights')?.scrollIntoView({ behavior: 'smooth' })
    }
  }

  const defaultDate =
    yearMonth === toYearMonth(new Date())
      ? new Date().toISOString().slice(0, 10)
      : `${yearMonth}-01`

  const pageTitle =
    tab === 'home'
      ? tr(lang, 'navHome')
      : tab === 'finance'
        ? tr(lang, 'navMoney')
        : tab === 'budget'
          ? tr(lang, 'navBudget')
          : tab === 'house'
            ? tr(lang, 'navHouse')
            : tr(lang, 'navSettings')

  return (
    <div className={dark ? 'app dark' : 'app'}>
      <header className="app-header">
        <div>
          <span className="eyebrow">CASA</span>
          <h1>{pageTitle}</h1>
        </div>
        <div className="header-actions">
          {offline && (
            <span className="offline-pill" title="Modo sin conexión activo">
              <WifiOff size={14} /> Offline
            </span>
          )}
          <button
            className="icon-button"
            aria-label="Cambiar tema"
            onClick={() => void toggleTheme()}
          >
            {dark ? <Sun size={19} /> : <Moon size={19} />}
          </button>
        </div>
      </header>

      <main className="app-main">
        {config.isDemoMode && (
          <div className="demo-banner">
            <span>{tr(lang, 'demoBanner')}</span>
            <button
              className="btn-inline"
              onClick={async () => {
                await clearAllData(db)
                showToast(lang === 'it' ? 'Dati demo eliminati' : 'Datos demo borrados')
              }}
            >
              {tr(lang, 'clearDemo')}
            </button>
          </div>
        )}

        {tab === 'home' && (
          <DashboardTab
            lang={lang}
            yearMonth={yearMonth}
            onChangeMonth={d => setYearMonth(prev => shiftYearMonth(prev, d))}
            summary={summary}
            limits={limits}
            categoryBudgets={categoryBudgets}
            insights={insights}
            cashFlow={cashFlow}
            onQuickAction={handleQuickAction}
          />
        )}

        {tab === 'finance' && (
          <FinanceTab
            lang={lang}
            yearMonth={yearMonth}
            transactions={transactions}
            fixedObligations={summary.fixedObligations}
            onAddExpense={() => {
              setEditingTx(null)
              setTxModalMode('expense')
            }}
            onAddIncome={() => {
              setEditingTx(null)
              setTxModalMode('income')
            }}
            onAddFixed={() => {
              setEditingFixed(null)
              setFixedModalOpen(true)
            }}
            onEditTransaction={tx => {
              setEditingTx(tx)
              setTxModalMode(tx.type)
            }}
            onEditFixed={fe => {
              setEditingFixed(fe)
              setFixedModalOpen(true)
            }}
            onToast={showToast}
          />
        )}

        {tab === 'budget' && (
          <BudgetTab
            lang={lang}
            summary={summary}
            config={config}
            categoryBudgets={categoryBudgets}
            onToast={showToast}
          />
        )}

        {tab === 'house' && (
          <HouseTab
            key={houseSection}
            lang={lang}
            initialSection={houseSection}
            utilities={utilities}
            pelletPurchases={pelletPurchases}
            pelletUsages={pelletUsages}
            inventory={inventory}
            maintenanceItems={maintenanceItems}
            maintenanceLogs={maintenanceLogs}
            documents={documents}
            onToast={showToast}
          />
        )}

        {tab === 'settings' && <SettingsTab config={config} onToast={showToast} />}
      </main>

      <nav className="bottom-nav" aria-label="Navegación principal">
        <button className={tab === 'home' ? 'active' : ''} onClick={() => setTab('home')}>
          <Home size={20} />
          <span>{tr(lang, 'navHome')}</span>
        </button>
        <button className={tab === 'finance' ? 'active' : ''} onClick={() => setTab('finance')}>
          <ReceiptText size={20} />
          <span>{tr(lang, 'navMoney')}</span>
        </button>
        <button className={tab === 'budget' ? 'active' : ''} onClick={() => setTab('budget')}>
          <TrendingUp size={20} />
          <span>{tr(lang, 'navBudget')}</span>
        </button>
        <button className={tab === 'house' ? 'active' : ''} onClick={() => setTab('house')}>
          <Building2 size={20} />
          <span>{tr(lang, 'navHouse')}</span>
        </button>
        <button className={tab === 'settings' ? 'active' : ''} onClick={() => setTab('settings')}>
          <Settings size={20} />
          <span>{tr(lang, 'navSettings')}</span>
        </button>
      </nav>

      {txModalMode && (
        <TransactionModal
          mode={txModalMode}
          lang={lang}
          editing={editingTx}
          existingTransactions={transactions}
          defaultDate={defaultDate}
          onClose={() => {
            setTxModalMode(null)
            setEditingTx(null)
          }}
          onSaved={showToast}
        />
      )}

      {fixedModalOpen && (
        <FixedExpenseModal
          lang={lang}
          editing={editingFixed}
          defaultDate={defaultDate}
          onClose={() => {
            setFixedModalOpen(false)
            setEditingFixed(null)
          }}
          onSaved={showToast}
        />
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  )
}
