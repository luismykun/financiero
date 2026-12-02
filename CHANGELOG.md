# Registro de desarrollo CASA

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
