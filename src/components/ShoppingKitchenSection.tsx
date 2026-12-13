import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  ChefHat,
  Clock,
  PackagePlus,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2
} from 'lucide-react'
import { db } from '../db/database'
import { formatMoney, parseAmountToCents } from '../engine/money'
import { buildLocalKitchenSnapshot } from '../services/aiKitchenAdvisor'
import {
  generateKitchenPlan,
  loadAiConfig,
  type AiKitchenPlan
} from '../services/aiCategorizer'
import type {
  InventoryItem,
  Language,
  ShoppingItem,
  ShoppingSection
} from '../types/models'

function currentWeekKey(): string {
  const now = new Date()
  const monday = new Date(now)
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7))
  return monday.toISOString().slice(0, 10)
}

interface ShoppingKitchenSectionProps {
  lang: Language
  foodBudgetRemainingCents: number
  foodBudgetTotalCents: number
  inventory: InventoryItem[]
  shoppingList: ShoppingItem[]
  onToast: (msg: string) => void
}

export function ShoppingKitchenSection({
  lang,
  foodBudgetRemainingCents,
  foodBudgetTotalCents,
  inventory,
  shoppingList,
  onToast
}: ShoppingKitchenSectionProps) {
  const isIt = lang === 'it'
  const [name, setName] = useState('')
  const [qty, setQty] = useState('1')
  const [unit, setUnit] = useState('ud')
  const [price, setPrice] = useState('')
  const [section, setSection] = useState<ShoppingSection>('fresh')
  const [aiPlan, setAiPlan] = useState<AiKitchenPlan | null>(() => {
    try {
      const cached = JSON.parse(localStorage.getItem('casa-ai-kitchen-plan') ?? 'null')
      return cached?.week === currentWeekKey() ? cached.plan : null
    } catch {
      return null
    }
  })
  const [aiBusy, setAiBusy] = useState(false)
  const aiAutoRan = useRef(false)

  // Proactivo: si no hay menú de esta semana y hay clave IA, se crea solo.
  useEffect(() => {
    if (aiAutoRan.current || aiPlan || !loadAiConfig().apiKey) return
    aiAutoRan.current = true
    void handleAiPlan()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const advisor = useMemo(
    () => buildLocalKitchenSnapshot(inventory, shoppingList, lang),
    [inventory, shoppingList, lang]
  )

  const totalEstimatedBasketCents = shoppingList.reduce(
    (sum, item) => sum + Math.round(item.quantity * item.estimatedUnitCents),
    0
  )
  const checkedItems = shoppingList.filter(i => i.checked)
  const checkedTotalCents = checkedItems.reduce(
    (sum, i) => sum + Math.round(i.quantity * i.estimatedUnitCents),
    0
  )

  const remainingAfterBasket = foodBudgetRemainingCents - totalEstimatedBasketCents

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    await db.shoppingList.add({
      name: name.trim(),
      quantity: Math.max(0.1, Number(qty.replace(',', '.')) || 1),
      unit: unit.trim() || 'ud',
      estimatedUnitCents: parseAmountToCents(price),
      section,
      checked: false,
      marketSource: isIt ? 'Prezzo stimato' : 'Precio estimado',
      createdAt: Date.now()
    })
    setName('')
    setPrice('')
    onToast(isIt ? 'Aggiunto alla lista spesa' : 'Añadido a la lista de compra')
  }

  async function importLowStockSuggestions() {
    if (advisor.suggestedShoppingFromInventory.length === 0) return
    const now = Date.now()
    await db.shoppingList.bulkAdd(
      advisor.suggestedShoppingFromInventory.map(s => ({ ...s, createdAt: now }))
    )
    onToast(
      isIt
        ? `${advisor.suggestedShoppingFromInventory.length} prodotti aggiunti dalla dispensa`
        : `${advisor.suggestedShoppingFromInventory.length} productos con stock bajo añadidos`
    )
  }

  async function addMissingMealIngredients(
    mealTitle: string,
    ingredients: { name: string; estimatedCents: number; unit: string }[]
  ) {
    const now = Date.now()
    await db.shoppingList.bulkAdd(
      ingredients.map(ing => ({
        name: ing.name,
        quantity: 1,
        unit: ing.unit,
        estimatedUnitCents: ing.estimatedCents,
        section: 'fresh',
        checked: false,
        suggestedForMeal: mealTitle,
        marketSource: isIt ? 'Stima ricetta' : 'Estimación plato',
        createdAt: now
      }))
    )
    onToast(
      isIt
        ? `Ingredienti per "${mealTitle}" aggiunti alla lista`
        : `Ingredientes para "${mealTitle}" añadidos a la compra`
    )
  }

  async function handleAiPlan() {
    setAiBusy(true)
    try {
      const plan = await generateKitchenPlan(loadAiConfig(), {
        lang,
        pantry: inventory.map(i => ({ name: i.name, quantity: i.quantity, unit: i.unit })),
        foodBudgetRemainingCents,
        existingShopping: shoppingList.map(i => i.name)
      })
      setAiPlan(plan)
      localStorage.setItem(
        'casa-ai-kitchen-plan',
        JSON.stringify({ week: currentWeekKey(), plan })
      )
    } catch (error) {
      onToast(
        error instanceof Error
          ? error.message
          : isIt
            ? 'Errore IA: controlla la chiave in Impostazioni'
            : 'Error de IA: revisa la clave en Ajustes'
      )
    } finally {
      setAiBusy(false)
    }
  }

  async function addAiShoppingList() {
    if (!aiPlan || aiPlan.shoppingList.length === 0) return
    const now = Date.now()
    await db.shoppingList.bulkAdd(
      aiPlan.shoppingList.map(item => ({
        ...item,
        checked: false,
        marketSource: isIt ? 'Stima IA Gemini' : 'Estimación IA Gemini',
        createdAt: now
      }))
    )
    onToast(
      isIt
        ? `${aiPlan.shoppingList.length} prodotti aggiunti dalla IA`
        : `${aiPlan.shoppingList.length} productos añadidos por la IA`
    )
  }

  async function checkoutCheckedItems() {
    if (checkedItems.length === 0) return
    const today = new Date().toISOString().slice(0, 10)
    if (checkedTotalCents > 0) {
      await db.transactions.add({
        type: 'expense',
        amountCents: checkedTotalCents,
        description: isIt
          ? `Spesa supermercato (${checkedItems.length} art.)`
          : `Compra supermercado (${checkedItems.length} prod.)`,
        category: 'supermarket',
        date: today,
        status: 'completed',
        createdAt: Date.now()
      })
    }
    // Replenish linked inventory items automatically!
    for (const item of checkedItems) {
      if (item.fromLowStockInventoryId != null) {
        const inv = await db.inventory.get(item.fromLowStockInventoryId)
        if (inv) {
          await db.inventory.update(inv.id!, {
            quantity: inv.quantity + item.quantity,
            lastPurchasedDate: today
          })
        }
      }
      if (item.id != null) {
        await db.shoppingList.delete(item.id)
      }
    }
    onToast(
      isIt
        ? 'Spesa registrata nei movimenti e dispensa aggiornata!'
        : '¡Compra registrada en Movimientos y despensa actualizada!'
    )
  }

  return (
    <div className="stack">
      {/* Food Budget vs Basket Bento Hero */}
      <section className="bento-hero-food">
        <div className="food-hero-top">
          <div>
            <span className="eyebrow-light">
              <ShoppingBag size={13} />{' '}
              {isIt ? 'BUDGET SPESA & ALIMENTARI' : 'PRESUPUESTO COMIDA Y COMPRA'}
            </span>
            <strong className="food-hero-val">
              {formatMoney(foodBudgetRemainingCents, lang)}
            </strong>
            <small>
              {isIt ? 'Disponibile su' : 'Disponible de'} {formatMoney(foodBudgetTotalCents, lang)}
            </small>
          </div>
          <div className="basket-summary-pill">
            <span>{isIt ? 'Carrello stimato' : 'Cesta estimada'}</span>
            <b>{formatMoney(totalEstimatedBasketCents, lang)}</b>
            <small className={remainingAfterBasket < 0 ? 'negative' : 'positive'}>
              {remainingAfterBasket >= 0
                ? `${isIt ? 'Restano' : 'Quedarían'} ${formatMoney(remainingAfterBasket, lang)}`
                : `${isIt ? 'Sfora di' : 'Excede en'} ${formatMoney(Math.abs(remainingAfterBasket), lang)}`}
            </small>
          </div>
        </div>
      </section>

      {/* Auto-suggest from low stock pantry */}
      {advisor.suggestedShoppingFromInventory.length > 0 && (
        <div className="smart-banner">
          <div>
            <b>
              <PackagePlus size={15} />{' '}
              {isIt
                ? `${advisor.suggestedShoppingFromInventory.length} prodotti in esaurimento in dispensa`
                : `${advisor.suggestedShoppingFromInventory.length} productos con stock bajo en casa`}
            </b>
            <small>
              {advisor.suggestedShoppingFromInventory.map(s => s.name).join(', ')}
            </small>
          </div>
          <button className="primary-sm" onClick={() => void importLowStockSuggestions()}>
            {isIt ? 'Aggiungi tutti' : 'Añadir a lista'}
          </button>
        </div>
      )}

      {/* Quick Add to Shopping List */}
      <section className="card">
        <div className="card-head">
          <h2>
            <ShoppingBag size={16} />{' '}
            {isIt ? 'Lista della spesa intelligente' : 'Lista de la compra inteligente'}
          </h2>
          {checkedItems.length > 0 && (
            <button className="primary-sm" onClick={() => void checkoutCheckedItems()}>
              <Check size={14} />{' '}
              {isIt
                ? `Registra spesa (${formatMoney(checkedTotalCents, lang)})`
                : `Registrar compra (${formatMoney(checkedTotalCents, lang)})`}
            </button>
          )}
        </div>

        <form className="stack-sm" onSubmit={handleAddItem}>
          <div className="two-col">
            <input
              className="glass-input"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder={isIt ? 'Es. Latte, Pollo, Pane...' : 'Ej. Pollo, Leche, Huevos...'}
              required
            />
            <select
              className="glass-input"
              value={section}
              onChange={e => setSection(e.target.value as ShoppingSection)}
            >
              <option value="fresh">{isIt ? '🥬 Freschi' : '🥬 Frescos'}</option>
              <option value="pantry">{isIt ? '🥫 Dispensa' : '🥫 Despensa'}</option>
              <option value="household">{isIt ? '🧼 Casa' : '🧼 Limpieza / Hogar'}</option>
              <option value="other">{isIt ? '📦 Altro' : '📦 Otros'}</option>
            </select>
          </div>
          <div className="three-col">
            <input
              className="glass-input"
              value={qty}
              onChange={e => setQty(e.target.value)}
              inputMode="decimal"
              placeholder="Cant."
            />
            <input
              className="glass-input"
              value={unit}
              onChange={e => setUnit(e.target.value)}
              placeholder="kg / ud / pack"
            />
            <input
              className="glass-input"
              value={price}
              onChange={e => setPrice(e.target.value)}
              inputMode="decimal"
              placeholder={isIt ? 'Prezzo st. €' : 'Precio est. €'}
            />
          </div>
          <button type="submit" className="secondary full">
            <Plus size={16} /> {isIt ? 'Aggiungi al carrello' : 'Añadir a la lista'}
          </button>
        </form>

        <div className="list-stack" style={{ marginTop: 12 }}>
          {shoppingList.map(item => (
            <article
              key={item.id}
              className={`tx-card ${item.checked ? 'checked-row' : ''}`}
              onClick={() =>
                item.id != null && void db.shoppingList.update(item.id, { checked: !item.checked })
              }
              style={{ cursor: 'pointer' }}
            >
              <button
                type="button"
                className={item.checked ? 'check-circle on' : 'check-circle'}
                aria-label="Marcar comprado"
              >
                {item.checked && <Check size={13} />}
              </button>
              <div className="tx-main">
                <b style={{ textDecoration: item.checked ? 'line-through' : 'none' }}>
                  {item.name}
                </b>
                <small>
                  {item.quantity} {item.unit}
                  {item.suggestedForMeal ? ` · 🍽️ ${item.suggestedForMeal}` : ''}
                  {item.marketSource ? ` · ${item.marketSource}` : ''}
                </small>
              </div>
              <div className="tx-right" onClick={e => e.stopPropagation()}>
                <strong>
                  {formatMoney(Math.round(item.quantity * item.estimatedUnitCents), lang)}
                </strong>
                <button
                  className="mini-btn danger"
                  onClick={() => item.id != null && void db.shoppingList.delete(item.id)}
                  aria-label="Eliminar"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </article>
          ))}
          {shoppingList.length === 0 && (
            <div className="empty">
              {isIt
                ? 'La tua lista della spesa è vuota.'
                : 'Tu lista de la compra está vacía. Añade productos o impórtalos desde tu despensa.'}
            </div>
          )}
        </div>
      </section>

      {/* AI-Ready Daily Meals & Market Prices Module */}
      <section className="card ai-kitchen-card">
        <div className="card-head">
          <h2>
            <ChefHat size={17} />{' '}
            {isIt ? 'Piatti del giorno & Prezzi Mercato' : 'Platos sugeridos & Precios de Mercado'}
          </h2>
          <span className="ai-ready-pill">
            <Sparkles size={12} /> Gemini
          </span>
        </div>
        <p className="muted-sm">
          {isIt
            ? 'Con la chiave IA di Impostazioni, Gemini crea il menù della settimana con la tua dispensa e il budget rimasto, più la lista della spesa. I prezzi sono stime di supermercato italiano, non prezzi live.'
            : 'Con la clave de IA de Ajustes, Gemini crea el menú de la semana con tu despensa y el presupuesto que te queda, más la lista de la compra. Los precios son estimaciones de supermercado italiano, no precios en vivo.'}
        </p>
        <button className="primary full" onClick={() => void handleAiPlan()} disabled={aiBusy}>
          <Sparkles size={16} />{' '}
          {aiBusy
            ? isIt
              ? 'Gemini sta pensando…'
              : 'Gemini está pensando…'
            : isIt
              ? 'Crea menù settimanale con IA'
              : 'Crear menú semanal con IA'}
        </button>

        {aiPlan && (
          <div style={{ marginTop: 12 }}>
            {aiPlan.notes && <p className="muted-sm">{aiPlan.notes}</p>}
            <div className="meal-grid">
              {aiPlan.meals.map((meal, idx) => (
                <article className="meal-card" key={idx}>
                  <div className="meal-head">
                    <b>
                      {meal.day} · 🍽️ {meal.title}
                    </b>
                    <span className="pill-subtle">
                      ~{formatMoney(meal.estimatedCostPerServingCents, lang)}/rac.
                    </span>
                  </div>
                  <small className="meal-meta">
                    <Clock size={12} /> {meal.prepMinutes} min
                    {meal.usesPantryItems.length > 0 &&
                      ` · ${isIt ? 'Usa dispensa' : 'Usa despensa'}: ${meal.usesPantryItems.join(', ')}`}
                  </small>
                  <div className="meal-missing">
                    {meal.missingIngredients.map((ing, i) => (
                      <span key={i} className="ing-tag">
                        + {ing.name} ({formatMoney(ing.estimatedCents, lang)})
                      </span>
                    ))}
                  </div>
                </article>
              ))}
            </div>
            {aiPlan.shoppingList.length > 0 && (
              <button className="secondary full" style={{ marginTop: 10 }} onClick={() => void addAiShoppingList()}>
                <Plus size={14} />{' '}
                {isIt
                  ? `Aggiungi lista IA alla spesa (${aiPlan.shoppingList.length} prodotti, ~${formatMoney(aiPlan.estimatedTotalCents, lang)})`
                  : `Añadir lista IA a la compra (${aiPlan.shoppingList.length} productos, ~${formatMoney(aiPlan.estimatedTotalCents, lang)})`}
              </button>
            )}
          </div>
        )}

        <div className="meal-grid">
          {advisor.sampleMealIdeas.map(meal => (
            <article className="meal-card" key={meal.id}>
              <div className="meal-head">
                <b>🍽️ {meal.title}</b>
                <span className="pill-subtle">
                  ~{formatMoney(meal.estimatedCostPerServingCents, lang)}/rac.
                </span>
              </div>
              <small className="meal-meta">
                <Clock size={12} /> {meal.prepMinutes} min
                {meal.usesPantryItems.length > 0 &&
                  ` · Usa tu despensa: ${meal.usesPantryItems.join(', ')}`}
              </small>
              <div className="meal-missing">
                {meal.missingIngredients.map((ing, idx) => (
                  <span key={idx} className="ing-tag">
                    + {ing.name} ({formatMoney(ing.estimatedCents, lang)})
                  </span>
                ))}
              </div>
              <button
                type="button"
                className="secondary-sm full"
                onClick={() => void addMissingMealIngredients(meal.title, meal.missingIngredients)}
              >
                <Plus size={14} />{' '}
                {isIt ? 'Aggiungi ingredienti alla spesa' : 'Añadir ingredientes a la compra'}
              </button>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}
