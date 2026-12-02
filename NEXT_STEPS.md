# Continuidad técnica — CASA

## Estado verificable

- Proyecto React + TypeScript creado manualmente en esta carpeta.
- Fase 1 implementada: dashboard, ingresos, gastos variables, gastos fijos, IndexedDB, tema claro/oscuro, exportación JSON y PWA base.
- Código preparado para continuar el desarrollo.
- Dependencias aún no instaladas: no existe `node_modules` ni `package-lock.json`.
- Tests y compilación aún no ejecutados.
- Repositorio GitHub aún no creado.

## Bloqueo encontrado

PowerShell bloquea scripts npm con `UnauthorizedAccess`. Ejecutar desde `cmd.exe` evita el bloque inicial, pero las sesiones recientes quedaron esperando o excedieron el timeout durante `npm install`.

Antes de continuar verificar:

1. Conexión a npm Registry.
2. Caché npm disponible.
3. Permisos de escritura en la carpeta.
4. Que ningún proceso npm anterior esté aún activo.

## Comandos recomendados

Desde `cmd.exe`:

```bat
cd /d c:\Users\lcaballerotito\Desktop\financiero
npm.cmd install --no-audit --no-fund
npm.cmd run test
npm.cmd run build
npm.cmd run dev
```

Si falla el registro, ejecutar:

```bat
npm.cmd ping
npm.cmd config get registry
```

## Próximo trabajo

1. Resolver instalación y validar tests/build.
2. Corregir cualquier error de TypeScript.
3. Inicializar Git.
4. Crear el repositorio GitHub llamado `financiero`.
5. Realizar el primer commit y push.
6. Añadir restauración/importación completa.
7. Implementar reservas, próximos pagos y presupuesto por categoría.
8. Completar consumo eléctrico, gas, agua y calefacción.
9. Añadir inventario, mantenimiento y documentos.
10. Validar PWA en iPhone Safari.

## Estado actualizado — 2026-12-02

- Repositorio Git local inicializado en la rama `main`.
- Primer commit creado: `1ff385f feat: base local-first CASA y fase 1 financiera`.
- Identidad Git disponible: `luismykun`.
- No se pudo completar `npm install`: el entorno no resuelve `registry.npmjs.org`.
- No se pudo conectar con GitHub: el entorno no resuelve `github.com`.
- El navegador GitHub muestra una pantalla de inicio de sesión pendiente de una sesión/autenticación activa del usuario.

## Diagnóstico actualizado — 2026-12-02

- Node encontrado en `C:\Users\lcaballerotito\src\node\node.exe`.
- Versión confirmada: Node.js 24.21.0.
- npm confirmado en `C:\Users\lcaballerotito\src\node\npm.cmd`, versión 11.19.0.
- La instalación no pudo completarse porque Windows no resuelve `registry.npmjs.org`.
- Consultar DNS público mediante `1.1.1.1` también excedió el timeout.
- No hay proxy HTTP/HTTPS configurado en las variables de entorno.
- No se creó `node_modules` ni `package-lock.json` dentro del proyecto.

## Comandos pendientes en un entorno con DNS disponible

```bat
npm.cmd install --no-audit --no-fund
npm.cmd run test
npm.cmd run build
git remote add origin https://github.com/luismykun/financiero.git
git push -u origin main
```

## Reglas para la siguiente IA

- Respetar céntimos enteros para cualquier importe.
- Mantener datos locales sin enviar información financiera a terceros.
- No inventar recomendaciones: declarar falta de historial.
- Separar ingresos recibidos de esperados y gastos pagados de compromisos.
- Ejecutar tests y build antes de dar una fase por terminada.
- Actualizar `CHANGELOG.md` después de cambios reales.
