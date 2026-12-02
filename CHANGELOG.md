# Registro de desarrollo CASA

## 2026-12-01

- Creada base React + TypeScript + Vite.
- Añadido almacenamiento IndexedDB mediante Dexie.
- Implementados ingresos, gastos variables y gastos fijos.
- Añadidas equivalencias mensual/trimestral/anual.
- Implementado resumen mensual y límites diario/semanal.
- Añadido dashboard móvil, navegación, tema claro/oscuro y exportación JSON.
- Configurada base PWA.
- Añadidos tests iniciales de céntimos, disponible y equivalencias.

## 2026-12-02

- Inicializado repositorio Git local en la rama `main`.
- Creado el primer commit `1ff385f` con la base de CASA.
- Comprobada la identidad Git del usuario.
- Detectado bloqueo de red DNS para npm y GitHub: no se pudo instalar dependencias ni subir el código.

## Pendiente verificable

- Completar instalación de npm: PowerShell bloquea scripts y los procesos lanzados desde `cmd.exe` no finalizaron dentro del timeout.
- Ejecutar Vitest y compilación cuando existan `node_modules` y `package-lock.json`.
- Crear repositorio GitHub `financiero`.
- Instalar PWA en iPhone y verificar persistencia offline.

## Estado técnico documentado

- Siguiente sesión: consultar `NEXT_STEPS.md` antes de continuar.
