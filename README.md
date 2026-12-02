# CASA

Aplicación PWA local-first para gestión de hogar y finanzas personales.

## Estado actual

Fase 1 implementada: persistencia IndexedDB, registro de ingresos/gastos, gastos fijos recurrentes, gastos variables por categoría, resumen mensual y límites seguros básicos.

## Desarrollo

```powershell
npm.cmd install
npm.cmd run dev
npm.cmd run test
npm.cmd run build
```

## Decisiones técnicas

- React + TypeScript + Vite.
- Dexie/IndexedDB: datos privados en el navegador.
- Importes en céntimos enteros.
- Sin cuentas externas ni sincronización silenciosa.
- PWA mediante vite-plugin-pwa.

## Próximos pasos

1. Completar motor de presupuesto y flujo de caja.
2. Añadir consumo, inventario y mantenimiento.
3. Añadir backup/exportación cifrada opcional.
4. Validar instalación en iPhone Safari.

## Privacidad

Los datos financieros se guardan localmente en el navegador/dispositivo. La exportación debe ser iniciada por el usuario y puede sincronizarse manualmente mediante iCloud/Archivos.
