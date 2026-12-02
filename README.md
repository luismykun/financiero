# CASA — Gestor Inteligente de Hogar y Finanzas Personales

Aplicación web progresiva (**PWA**), **local-first** y privada, diseñada mobile-first para usar cómodamente desde un **iPhone** (instalable desde Safari mediante *Añadir a pantalla de inicio*) y funcionar sin conexión.

🌐 **Enlace directo para instalar en iPhone:** https://luismykun.github.io/financiero/

## Qué incluye CASA

### Finanzas e Inteligencia Presupuestaria
- **Dashboard financiero (`Inicio`)**: responde de inmediato a *«¿Cuánto dinero puedo gastar hoy con seguridad?»*, con límites diarios y semanales seguros, saldo disponible real, desglose de ingresos (recibidos vs. esperados), gastos fijos (pagados, próximos y reservas prorrateadas), simulador *«¿Puedo permitirme un gasto imprevisto?»* y gráficos interactivos con Recharts (flujo de caja día a día y gasto por categoría).
- **Gestión de ingresos y gastos (`Finanzas`)**: registro rápido con céntimos enteros, edición/eliminación, aviso de posibles duplicados, ingresos recibidos/esperados y gastos fijos recurrentes (mensuales, trimestrales y anuales) con cálculo automático de equivalentes mensuales y control anti doble-conteo.
- **Motor inteligente de presupuesto (`Presupuesto`)**: presupuestos recomendados en las 9 categorías del hogar, límites semanal/diario, previsión de fin de mes, ajuste personalizado por categoría, arrastre de sobrante (*rollover*) y configuración de metas de ahorro y reservas.
- **Inteligencia financiera proactiva**: analiza variaciones mes a mes, peso del gasto discrecional, desbordamientos y subidas de facturas de suministros, explicando siempre qué ocurrió, por qué importa, la acción sugerida y su impacto anual estimado. Nunca inventa tendencias cuando falta historial.

### Gestión del Hogar
- **Suministros (Electricidad, Gas y Agua)**: lecturas de contador, consumo, precio unitario, término fijo, evolución gráfica y coste estimado mensual/anual.
- **Calefacción y Pellets**: compras por sacos/peso/precio, coste por kg, consumo diario/mensual, autonomía estimada en días, comparativa por temporada y control conjunto de **Estufa Ravelli** y **Caldera Ferroli**.
- **Inventario del hogar**: stock actual con controles rápidos `-`/`+`, ubicación, stock mínimo, alertas de reposición y coste estimado de reposición.
- **Mantenimiento del hogar**: equipos y electrodomésticos (con tipos específicos para Estufa Ravelli y Caldera Ferroli), fechas de compra, garantías, próximas revisiones e historial de reparaciones/limpiezas con costes.
- **Documentos y facturas**: adjunta PDFs e imágenes localmente en IndexedDB, con búsqueda y filtro por tipo.

### Privacidad, Idioma y Respaldo
- **100% local-first**: IndexedDB (Dexie.js), sin cuentas obligatorias, sin publicidad, sin analíticas ni envío de datos a terceros.
- **Idiomas**: Español por defecto e Italiano seleccionable en Ajustes.
- **Backup y restauración**: exportación e importación completa en JSON compatible con **iCloud Drive / app Archivos** de iOS.
- **Modo demo aislado**: permite cargar y borrar datos de ejemplo con un toque sin mezclarlos jamás con datos reales.

## Desarrollo local

```powershell
$env:Path = "C:\Users\lcaballerotito\src\node;" + $env:Path
npm.cmd install
npm.cmd run test      # 13 tests automatizados (Vitest + fake-indexeddb)
npm.cmd run build     # Verificación TypeScript + build de producción
npm.cmd run dev       # Servidor accesible en red local (puerto 5173)
npm.cmd run preview   # Previsualización del build PWA (puerto 4173)
```

## Instalación en iPhone (Safari)

1. Conecta el iPhone a la misma red Wi-Fi que el PC y ejecuta `npm.cmd run preview` (o despliega la carpeta `dist/` en un hosting HTTPS estático privado como Cloudflare Pages / GitHub Pages / Netlify — recomendado para activar el Service Worker offline en iOS).
2. Abre la URL en **Safari** en tu iPhone.
3. Pulsa **Compartir** (cuadrado con flecha hacia arriba) → **Añadir a pantalla de inicio** → **Añadir**.
4. Abre el icono **CASA** desde la pantalla de inicio.

## Limitaciones conocidas en iOS Safari

- **Service Worker offline y HTTPS**: iOS Safari requiere **HTTPS** (o `localhost`) para registrar el Service Worker offline. Si pruebas desde el PC por IP local HTTP (`http://192.168.x.x:4173`), la app y la base de datos IndexedDB funcionarán perfectamente, pero el caché offline completo se activará cuando la sirvas por HTTPS (por ejemplo, desplegando `dist/` en un sitio estático HTTPS gratuito sin backend).
- **Política de almacenamiento de Safari**: si no abres una PWA durante muchos días, iOS puede reclamar espacio si el almacenamiento está casi lleno; por ello CASA incluye exportación JSON completa en un toque para guardar copias periódicas en iCloud Drive.
