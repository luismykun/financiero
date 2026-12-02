# Registro de desarrollo CASA

## 2026-12-02 — Rediseño Fintech (Copilot/Monarch/iOS), Automáticos [R] y Compra Inteligente

- **Rediseño visual completo**: estética *Obsidian Dark Mode + Frosted Glass Bento Cards* inspirada en Copilot Money y Monarch Money, barra flotante inferior con botón central `+`, avatares de categoría y números tabulares.
- **Movimientos en primer plano**: sección *Últimos movimientos* directamente en `Inicio` y pestaña dedicada **Movimientos** agrupada por fecha.
- **Reglas automáticas `[R]` de un solo registro**: gastos fijos como *Mutuo / Hipoteca* e ingresos fijos como *Nómina / Stipendio* se registran **una sola vez** y aparecen automáticamente cada mes en el listado de movimientos y en el cálculo disponible (con opción de omitir un mes suelto).
- **Módulo Compra & Menú preparado para IA externa** ([ShoppingKitchenSection.tsx](file:///c:/Users/lcaballerotito/Desktop/financiero/src/components/ShoppingKitchenSection.tsx), [aiKitchenAdvisor.ts](file:///c:/Users/lcaballerotito/Desktop/financiero/src/services/aiKitchenAdvisor.ts)): lista de compra inteligente conectada al presupuesto de comida y al stock bajo de despensa, sugerencias de platos por coste/ración y contrato listo para conectar precios de mercado e IA externa más adelante.
- Ampliada la suite automatizada a `15/15` tests en verde (`src/engine/casa.test.ts`).

## 2026-12-02 — Implementación completa Fases 1–5

- Corregida configuración de dependencias (`package.json`, `vite.config.ts`) e instalados paquetes (`136` paquetes).
- Migrado almacenamiento local a Dexie v2 (`src/db/database.ts`) con 11 tablas (`config`, `transactions`, `fixedExpenses`, `budgetSettings`, `utilities`, `pelletPurchases`, `pelletUsages`, `inventory`, `maintenanceItems`, `maintenanceLogs`, `documents`) y migración automática desde v1.
- Implementado motor financiero decimal-safe en céntimos enteros (`src/engine/money.ts`, `src/engine/financeEngine.ts`):
  - Corrección del bug de gastos fijos entre meses y prevención de doble contabilización mediante `fixedExpenseId`.
  - Separación estricta entre ingresos recibidos/esperados, gastos fijos pagados/pendientes/reservas trimestrales-anuales, reservas de emergencia y ahorro.
  - Cálculo inteligente de límites diario y semanal considerando recibos pendientes antes del próximo ingreso (nunca división ingenua y nunca límites negativos).
  - Motor de presupuestos en las 9 categorías con previsión de fin de mes, overrides manuales y regla de *rollover*.
  - Simulador de compras imprevistas, detección de duplicados y curva diaria de flujo de caja.
- Implementado motor de inteligencia financiera (`src/engine/insightsEngine.ts`) que clasifica problema real, variación temporal y datos insuficientes sin inventar consejos.
- Implementados módulos completos de gestión del hogar (`src/engine/householdEngine.ts`, `src/components/HouseTab.tsx`): suministros (luz/gas/agua), calefacción y pellets (estufa Ravelli y caldera Ferroli), inventario con alertas de stock bajo, mantenimiento/garantías y documentos/facturas locales.
- Añadido soporte bilingüe Español / Italiano (`src/i18n/translations.ts`), tema claro/oscuro, gráficos interactivos con Recharts y respaldo/restauración JSON completo (`src/engine/backup.ts`).
- Añadido Service Worker offline (`public/sw.js`), `public/manifest.webmanifest` e iconos PNG reales (`180x180`, `192x192`, `512x512`) para iPhone Safari.
- Creada suite de 13 tests automatizados (`src/engine/casa.test.ts`) cubriendo cálculos financieros, duplicados, presupuestos, hogar y backup/restauración con `fake-indexeddb`.

## 2026-12-01

- Prototipo inicial Fase 1 creado en el repositorio local.
