# Estado de entrega — CASA

## Completado y verificado (2026-12-02)

- Dependencias instaladas (`npm install`), `package.json` corregido y `node_modules` operativo.
- **Fase 1 (Base)**: PWA local-first en React + TypeScript + Vite + IndexedDB (Dexie v2), ingresos (recibidos/esperados), gastos variables, gastos fijos recurrentes (mensual/trimestral/anual sin doble contabilización), dashboard móvil, tema claro/oscuro y soporte Español/Italiano.
- **Fase 2 (Inteligencia Presupuestaria)**: motor en céntimos enteros, límite diario/semanal seguro considerando recibos pendientes y próximo ingreso, presupuestos recomendados en las 9 categorías con *rollover* y previsión de fin de mes, simulador de compras imprevistas, flujo de caja diario (Recharts) e inteligencia financiera explicable.
- **Fase 3 (Gestión del Hogar)**: suministros (electricidad, gas, agua), calefacción y pellets (coste/kg, consumo, stock y comparativa por temporada), mantenimiento de **Estufa Ravelli**, **Caldera Ferroli** y electrodomésticos, inventario con alertas de stock bajo y documentos/facturas locales en IndexedDB.
- **Fase 4 (Fiabilidad)**: 13 tests automatizados en `src/engine/casa.test.ts` (Vitest + `fake-indexeddb`) pasando al 100%, validación de duplicados, backup y restauración JSON completa compatible con iCloud Drive, Service Worker (`public/sw.js`), `manifest.webmanifest` e iconos PNG reales.
- **Fase 5 (Entrega)**: build de producción (`dist/`) verificado sin errores y servidor preview en marcha en los puertos locales.

## Pendiente en el dispositivo del usuario

1. Abrir CASA en **iPhone Safari** (`http://172.20.10.2:4173/` en la misma Wi-Fi o desplegando `dist/` en HTTPS estático para activar el caché offline del Service Worker en iOS) y añadirla a la pantalla de inicio.
2. Opcional: subir el repositorio a GitHub cuando el usuario inicie sesión y cree el remoto `origin`.
