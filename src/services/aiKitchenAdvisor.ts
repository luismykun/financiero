import type { InventoryItem, Language, ShoppingItem } from '../types/models'

/**
 * Architectural contract for the upcoming External AI + Market Prices Kitchen Advisor.
 * Currently runs deterministic local pantry-to-basket suggestions without sending private data externally,
 * ready to plug in an external LLM / supermarket price feed in a future phase.
 */
export interface DailyMealSuggestion {
  id: string
  title: string
  prepMinutes: number
  estimatedCostPerServingCents: number
  usesPantryItems: string[]
  missingIngredients: { name: string; estimatedCents: number; unit: string }[]
}

export interface KitchenAdvisorSnapshot {
  providerMode: 'local_smart_pantry' | 'external_ai_ready'
  suggestedShoppingFromInventory: Omit<ShoppingItem, 'id' | 'createdAt'>[]
  sampleMealIdeas: DailyMealSuggestion[]
}

export function buildLocalKitchenSnapshot(
  inventory: InventoryItem[],
  existingShopping: ShoppingItem[],
  lang: Language = 'es'
): KitchenAdvisorSnapshot {
  const isIt = lang === 'it'
  const existingNames = new Set(existingShopping.map(s => s.name.trim().toLowerCase()))

  const suggestedShoppingFromInventory: Omit<ShoppingItem, 'id' | 'createdAt'>[] = inventory
    .filter(item => item.quantity <= item.minStock)
    .filter(item => !existingNames.has(item.name.trim().toLowerCase()))
    .map(item => {
      const target = Math.max(item.minStock * 2, item.minStock + 1)
      const needed = Math.max(1, target - item.quantity)
      return {
        name: item.name,
        quantity: needed,
        unit: item.unit,
        estimatedUnitCents: item.purchasePriceCents,
        section: item.location.toLowerCase().includes('despensa') ? 'pantry' : 'household',
        checked: false,
        fromLowStockInventoryId: item.id,
        marketSource: isIt ? 'Ultimo prezzo registrato' : 'Último precio registrado'
      }
    })

  const pantryNames = inventory.filter(i => i.quantity > 0).map(i => i.name)

  // Local baseline meal templates aligned with household budget (external AI will personalize with live prices later)
  const sampleMealIdeas: DailyMealSuggestion[] = [
    {
      id: 'meal-pasta-med',
      title: isIt ? 'Pasta mediterranea veloce' : 'Pasta mediterránea de despensa',
      prepMinutes: 18,
      estimatedCostPerServingCents: 185,
      usesPantryItems: pantryNames.slice(0, 2),
      missingIngredients: [
        { name: isIt ? 'Pomodorini freschi' : 'Tomate natural / cherry', estimatedCents: 190, unit: 'pack' },
        { name: isIt ? 'Parmigiano' : 'Queso rallado', estimatedCents: 240, unit: 'ud' }
      ]
    },
    {
      id: 'meal-pollo-horno',
      title: isIt ? 'Pollo al forno con patate e verdure' : 'Pollo al horno con patatas y verduras',
      prepMinutes: 35,
      estimatedCostPerServingCents: 265,
      usesPantryItems: pantryNames.slice(0, 1),
      missingIngredients: [
        { name: isIt ? 'Petto/cosce di pollo' : 'Contramuslos de pollo', estimatedCents: 520, unit: 'kg' },
        { name: isIt ? 'Patate' : 'Malla de patatas', estimatedCents: 250, unit: 'bolsa' }
      ]
    },
    {
      id: 'meal-legumbres',
      title: isIt ? 'Zuppa nutriente di legumi' : 'Guiso casero de legumbres y verdura',
      prepMinutes: 25,
      estimatedCostPerServingCents: 145,
      usesPantryItems: pantryNames.slice(0, 2),
      missingIngredients: [
        { name: isIt ? 'Ceci o lenticchie' : 'Lentejas / garbanzos', estimatedCents: 165, unit: 'bote' },
        { name: isIt ? 'Carote e zucchine' : 'Zanahoria y calabacín', estimatedCents: 180, unit: 'pack' }
      ]
    }
  ]

  return {
    providerMode: 'local_smart_pantry',
    suggestedShoppingFromInventory,
    sampleMealIdeas
  }
}
