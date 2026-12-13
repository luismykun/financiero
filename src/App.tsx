import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Home,
  ListOrdered,
  Moon,
  PieChart,
  Plus,
  Settings,
  ShoppingBag,
  Sun,
  WifiOff
} from 'lucide-react'
import { db, DEFAULT_CONFIG, ensureDefaultConfig } from './db/database'
import {
  buildUnifiedMovementFeed,
  calculateCashFlowForecast,
  calculateCategoryBudgets,
  calculateMonthlySummary,
  calculateSafeSpendingLimits,
  shiftYearMonth,
  toYearMonth
} from './engine/financeEngine'
import { generateFinancialInsights } from './engine/insightsEngine'
import { clearAllData, loadDemoHouseholdData } from './engine/backup'
import { tr } from './i18n/translations'
import type { FixedExpense, Transaction } from './types/models'
import { DashboardTab } from './components/DashboardTab'
import { FinanceTab } from './components/FinanceTab'
import { BudgetTab } from './components/BudgetTab'
import { HouseTab, type HouseSection } from './components/HouseTab'
import { SettingsTab } from './components/SettingsTab'
import { UnifiedEntryModal } from './components/QuickModals'
import { processAiQueue } from './services/aiQueue'

type MainTab = 'home' | 'finance' | 'budget' | 'house' | 'settings'

export default function App() {
  const [tab, setTab] = useState<MainTab>('home')
  const [houseSection, setHouseSection] = useState<HouseSection>('shopping')
  const [yearMonth, setYearMonth] = useState(() => toYearMonth(new Date()))
  const [toast, setToast] = useState('')
  const [offline, setOffline] = useState(() => !navigator.onLine)

  const [modalOpen, setModalOpen] = useState(false)
  const [modalInitialMode, setModalInitialMode] = useState<'expense' | 'income'>('expense')
  const [modalInitialRecurring, setModalInitialRecurring] = useState(false)
  const [editingTx, setEditingTx] = useState<Transaction | null>(null)
  const [editingFixed, setEditingFixed] = useState<FixedExpense | null>(null)

  useEffect(() => {
    void ensureDefaultConfig(db)
    const runAiQueue = () => {
      void processAiQueue().then(updated => {
        if (updated > 0) {
          setToast(`IA: ${updated} categorías revisadas automáticamente`)
        }
      })
    }
    runAiQueue()
    const aiTimer = setInterval(runAiQueue, 5 * 60 * 1000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') runAiQueue()
    }
    document.addEventListener('visibilitychange', onVisible)
    const onOnline = () => {
      setOffline(false)
      runAiQueue()
    }
    const onOffline = () => setOffline(true)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      clearInterval(aiTimer)
      document.removeEventListener('visibilitychange', onVisible)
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
  const shoppingList = useLiveQuery(() => db.shoppingList.toArray()) ?? []

  const lang = config.language
  const dark = config.theme !== 'light' // Default rich obsidian dark mode

  const summary = useMemo(
    () =>
      calculateMonthlySummary({
        yearMonth,
        transactions,
        fixedExpenses,
        config,
        referenceDate: new Date()
      }),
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

  const unifiedFeed = useMemo(
    () => buildUnifiedMovementFeed({ yearMonth, transactions, fixedExpenses }),
    [yearMonth, transactions, fixedExpenses]
  )

  const cashFlow = useMemo(
    () =>
      calculateCashFlowForecast({
        yearMonth,
        transactions,
        fixedExpenses,
        config,
        referenceDate: new Date()
      }),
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

  function openNewEntry(mode: 'expense' | 'income', recurring = false) {
    setEditingTx(null)
    setEditingFixed(null)
    setModalInitialMode(mode)
    setModalInitialRecurring(recurring)
    setModalOpen(true)
  }

  async function toggleTheme() {
    await db.config.put({ ...config, theme: dark ? 'light' : 'dark' })
  }

  async function toggleHideBalances() {
    await db.config.put({ ...config, hideBalances: !config.hideBalances })
  }

  const foodBudget = categoryBudgets.find(b => b.category === 'supermarket')

  const defaultDate =
    yearMonth === toYearMonth(new Date())
      ? new Date().toISOString().slice(0, 10)
      : `${yearMonth}-01`

  const pageTitle =
    tab === 'home'
      ? 'CASA'
      : tab === 'finance'
        ? tr(lang, 'navMoney')
        : tab === 'budget'
          ? tr(lang, 'navBudget')
          : tab === 'house'
            ? tr(lang, 'navHouse')
            : tr(lang, 'navSettings')

  return (
    <div className={dark ? 'app dark' : 'app light'}>
      <header className="app-header">
        <div className="brand-block" onClick={() => setTab('home')} style={{ cursor: 'pointer' }}>
          <div className="brand-logo">🏠</div>
          <div>
            <h1>{pageTitle}</h1>
            <span className="brand-sub">{tr(lang, 'appTagline')}</span>
          </div>
        </div>
        <div className="header-actions">
          {offline && (
            <span className="offline-pill">
              <WifiOff size={13} /> Offline
            </span>
          )}
          <button
            className="icon-button"
            aria-label="Cambiar tema"
            onClick={() => void toggleTheme()}
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            className={`icon-button ${tab === 'settings' ? 'active-gear' : ''}`}
            aria-label={tr(lang, 'navSettings')}
            onClick={() => setTab('settings')}
          >
            <Settings size={18} />
          </button>
        </div>
      </header>

      <main className="app-main">
        {config.isDemoMode && (
          <div className="demo-banner">
            <span>✨ {tr(lang, 'demoBanner')}</span>
            <button
              className="btn-inline"
              onClick={async () => {
                await clearAllData(db)
                showToast(lang === 'it' ? 'Dati demo azzerati' : 'Datos demo vaciados')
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
            hideBalances={Boolean(config.hideBalances)}
            onToggleHideBalances={() => void toggleHideBalances()}
            onChangeMonth={d => setYearMonth(prev => shiftYearMonth(prev, d))}
            summary={summary}
            limits={limits}
            categoryBudgets={categoryBudgets}
            insights={insights}
            cashFlow={cashFlow}
            unifiedFeed={unifiedFeed}
            shoppingList={shoppingList}
            isEmptyDatabase={transactions.length === 0 && fixedExpenses.length === 0}
            onLoadDemo={async () => {
              await loadDemoHouseholdData(db)
              showToast(
                lang === 'it'
                  ? 'Esempio caricato (Mutuo, Stipendio, Spesa...)'
                  : 'Ejemplo cargado (Mutuo, Nómina, Lista compra...)'
              )
            }}
            onOpenMovements={() => setTab('finance')}
            onOpenShopping={() => {
              setHouseSection('shopping')
              setTab('house')
            }}
            onQuickAction={act => {
              if (act === 'expense') openNewEntry('expense', false)
              else if (act === 'income') openNewEntry('income', false)
              else if (act === 'fixed') openNewEntry('expense', true)
              else if (act === 'shopping') {
                setHouseSection('shopping')
                setTab('house')
              } else if (act === 'consumption') {
                setHouseSection('utilities')
                setTab('house')
              } else if (act === 'budget') {
                setTab('budget')
              }
            }}
          />
        )}

        {tab === 'finance' && (
          <FinanceTab
            lang={lang}
            yearMonth={yearMonth}
            onChangeMonth={d => setYearMonth(prev => shiftYearMonth(prev, d))}
            transactions={transactions}
            fixedExpenses={fixedExpenses}
            fixedObligations={summary.fixedObligations}
            onAddExpense={() => openNewEntry('expense', false)}
            onAddIncome={() => openNewEntry('income', false)}
            onAddRecurring={() => openNewEntry('expense', true)}
            onEditTransaction={tx => {
              setEditingTx(tx)
              setEditingFixed(null)
              setModalOpen(true)
            }}
            onEditFixed={fe => {
              setEditingFixed(fe)
              setEditingTx(null)
              setModalOpen(true)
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
            foodBudgetRemainingCents={foodBudget?.remainingCents ?? 0}
            foodBudgetTotalCents={foodBudget?.effectiveMonthlyCents ?? 0}
            shoppingList={shoppingList}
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

      {/* Floating Glassmorphic Dock with Center + FAB */}
      <nav className="floating-dock" aria-label="Navegación principal">
        <button className={tab === 'home' ? 'active' : ''} onClick={() => setTab('home')}>
          <Home size={20} />
          <span>{tr(lang, 'navHome')}</span>
        </button>

        <button className={tab === 'finance' ? 'active' : ''} onClick={() => setTab('finance')}>
          <ListOrdered size={20} />
          <span>{tr(lang, 'navMoney')}</span>
        </button>

        <button
          className="dock-fab"
          aria-label="Añadir movimiento"
          onClick={() => openNewEntry('expense', false)}
        >
          <Plus size={26} strokeWidth={2.6} />
        </button>

        <button className={tab === 'budget' ? 'active' : ''} onClick={() => setTab('budget')}>
          <PieChart size={20} />
          <span>{tr(lang, 'navBudget')}</span>
        </button>

        <button
          className={tab === 'house' ? 'active' : ''}
          onClick={() => {
            setHouseSection('shopping')
            setTab('house')
          }}
        >
          <ShoppingBag size={20} />
          <span>{tr(lang, 'navHouse')}</span>
        </button>
      </nav>

      {modalOpen && (
        <UnifiedEntryModal
          initialMode={modalInitialMode}
          initialRecurring={modalInitialRecurring}
          lang={lang}
          editingTx={editingTx}
          editingFixed={editingFixed}
          existingTransactions={transactions}
          defaultDate={defaultDate}
          onClose={() => {
            setModalOpen(false)
            setEditingTx(null)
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
