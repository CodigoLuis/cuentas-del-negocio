# Cuentas del Negocio

Aplicación móvil **offline** para llevar las cuentas de un negocio pequeño: ventas, compras, inventario por lotes FIFO, caja en bolívares y dólares, gastos, conversión de moneda y clientes/proveedores.

El proyecto está construido con **Expo SDK 57**, **React Native**, **Expo Router**, **TypeScript**, **SQLite** y **Drizzle ORM**. Toda la información se guarda en el teléfono; no requiere internet ni un servidor.

## Estado actual

Se completó el **núcleo operativo**:

- Configuración inicial del negocio, dueño, tasa, capital y PIN.
- Panel con patrimonio, saldos de caja, cuentas por cobrar/pagar, ganancia y alertas.
- Indicadores y gráficos en el inicio: ventas de los últimos 6 meses, composición de caja, ticket promedio y mermas del mes.
- Ventas de contado o a crédito, con detalle de factura y abonos.
- Compras de contado o fiadas, con forma de pago y descuento de caja cuando corresponde.
- Costo FIFO por lote y control de existencias.
- Mermas de inventario por producto, estado, motivo y fecha, con ajuste automático del stock y del costo FIFO.
- Anulación de mermas con doble confirmación y devolución de la cantidad al stock.
- Gastos operativos y personales con salida de caja.
- Conversión entre dólares, banco en bolívares y efectivo en bolívares.
- Catálogo de productos con unidad desplegable, estados ampliables (incluye `Verde` y `Maduro`) y directorio de clientes/proveedores.
- Historial de caja, tasa de cambio con fecha y botones de actualización, configuración, bloqueo con PIN y guard de rutas internas.
- Tasa Bs/USD editable en cada venta y compra: parte de la tasa global, pero se puede cotizar distinto sin alterar la tasa general ni las operaciones futuras.
- Actualización rápida de la tasa global con un modal reutilizable desde el panel, facturas, compras, venta, compra y detalle de factura; la pantalla de tasa se conserva para el historial.
- Formularios con selects desplegables, fecha editable en cada movimiento y limpieza/redirección después de guardar.
- Guardado protegido contra dobles toques: se valida antes de escribir, las operaciones usan transacciones y un error posterior a una escritura exitosa no se muestra como error de guardado.
- Fecha de vencimiento opcional en ventas a crédito y compras fiadas, visible en listados, ficha de persona y detalle.
- Recibo PDF de estado de cuenta con datos del dueño/negocio, detalle de productos, precios, abonos con su tasa y saldo pendiente. El archivo se comparte como `factura (cliente) (fecha).pdf`.
- Filtro por persona en el listado de facturas y nombre del comprador visible en cada fila.
- Edición de datos de cabecera de facturas y compras: cliente/proveedor, vencimiento y nota.
- Registro de los últimos 4 dígitos en pagos por transferencia o pago móvil.
- Vista de caja con entradas y salidas separadas por tipo; los totales de entradas y salidas cubren todo el período aunque la lista esté paginada.
- Los cobros y abonos aparecen asociados a su factura (número y persona) en Caja y en el panel, con acceso directo al documento.
- Búsqueda de facturas y compras por número de documento, cliente/proveedor y por día, además de los filtros por período, persona y estado.
- El saldo pendiente en bolívares se muestra con la tasa vigente (precio del dólar de hoy); cada factura y cada pago conservan su tasa histórica.
- Ingreso manual de dinero a cualquier bolsillo, para registrar cobros o transferencias que no provienen de una factura.
- Pedidos y encargos: se registran con cliente y productos y se pueden facturar total o parcialmente. Hasta que se facturan no mueven stock, ventas ni caja.
- Reporte de ganancias por semana, mes, año o rango personalizado: ventas, inversión (costo de lo vendido), ganancia bruta, mermas, gastos operativos y ganancia neta.
- Recordatorios locales de vencimiento a las 9:00 para facturas a crédito y compras fiadas con fecha de vencimiento. En Expo Go se omiten sin romper la app; requieren development build o app instalada.
- Exportación a Excel (`.xlsx`) de los listados de facturas y compras y del historial de mermas.
- Reporte completo en Excel por rango de fechas: ventas, detalle de ventas, compras, gastos, caja, personas, productos, ganancias por mes y gastos por mes. Es un reporte interno con costos.
- Listas grandes con bloques de 100 registros y botón “Ver más”; los filtros reinician el bloque. No se borra información.
- Jornada y Cartera por rango de fechas, con selector de días que tienen movimientos.
- Catálogo y estados permiten reactivar elementos desactivados por error. Los elementos eliminados se ocultan del catálogo y conservan su historial.
- Exportación y restauración real de copias SQLite, con validación del archivo, copia previa de seguridad y doble confirmación.
- Restauración directa desde la pantalla inicial para cambiar de teléfono, sin crear un negocio ficticio.
- Anulación de ventas y compras con reversión de stock, FIFO, caja y abonos.
- Anulación de pagos, gastos operativos/personales y conversiones con compensación en caja.
- Edición y desactivación de productos, categorías y estados, con historial conservado.
- Auto-bloqueo de la app al pasar a segundo plano.

Funciones diferidas de forma explícita: notificaciones push, reportes exportables adicionales y alertas automáticas avanzadas.

## Stack

| Área              | Tecnología                                                               |
| ----------------- | ------------------------------------------------------------------------ |
| Runtime móvil     | Expo SDK 57, React Native 0.86.3, React 19.2                             |
| Navegación        | Expo Router 57 (drawer + tabs)                                           |
| Lenguaje          | TypeScript 6 en modo `strict`                                            |
| Persistencia      | SQLite con `expo-sqlite` y Drizzle ORM 0.45                              |
| Estado de sesión  | Zustand 5                                                                |
| Fechas y formato  | `date-fns`, `Intl` (`es-VE`)                                             |
| Seguridad local   | `expo-secure-store` para el PIN                                          |
| Archivos y PDF    | `expo-print`, `expo-sharing`, `expo-file-system`, `expo-document-picker` |
| Calidad           | ESLint 9 (flat config), Prettier 3, `tsc --noEmit`                       |
| Herramientas Expo | Expo CLI, `expo config`, migraciones Drizzle                             |

## Arquitectura y metodología

**Norma de calidad base:** ISO/IEC 25010 (SQuaRE).

**Patrón de arquitectura:** aplicación por capas, con dependencias hacia el dominio y la persistencia:

```text
app/                         Pantallas y navegación (Expo Router)
src/services/                Casos de uso y validaciones de negocio
src/db/repositories/         Consultas y transacciones (Drizzle)
src/db/schema.ts             Modelo de datos (16 tablas)
src/lib/                     Utilidades puras (números, formato, pagos)
src/store/                   Estado de sesión (Zustand)
src/components/ui/           Sistema visual compartido
drizzle/                     Migraciones SQL
```

**Metodología:** incremental e iterativa, con dos puertas de calidad (inicio y cierre). El alcance se fijó en el núcleo operativo para no dispersarse en las 43 vistas del manual original.

**Patrones de diseño aplicados:**

- **Repository**: acceso a SQLite aislado en `src/db/repositories`.
- **Service Layer**: reglas de negocio en `src/services`.
- **DTO / tipos de entrada**: interfaces como `RegistrarCompraData` y `ItemVenta`.
- **Singleton de infraestructura**: una sola conexión en `src/db/client.ts`.
- **State container**: Zustand para el contexto de sesión.
- **Componentes compuestos**: `Button`, `Card`, `Input`, `PocketCard`, etc.

**Herramientas:** Expo CLI, TypeScript, ESLint, Prettier, Drizzle Kit, `npm audit`.

## Estructura del proyecto

```text
cuentas-del-negocio/
├── app/
│   ├── _layout.tsx              Drawer, bloqueo y migraciones
│   ├── index.tsx                Arranque y decisión de ruta
│   ├── onboarding.tsx           Configuración inicial
│   ├── pin.tsx                  Ingreso, bloqueo y recuperación
│   ├── respaldo.tsx             Exportación y restauración SQLite
│   ├── (tabs)/                  Dashboard, facturas, compras, clientes, configuración
│   ├── venta/nueva.tsx
│   ├── compra/nueva.tsx
│   ├── merma/                   Registro y listado de mermas
│   ├── gasto/                   Nuevo gasto y listado
│   ├── conversion/nueva.tsx
│   ├── caja/                    Movimientos y registro de ingresos
│   ├── factura/[id].tsx
│   ├── cliente/                 Alta/edición y detalle
│   ├── producto/lista.tsx       Catálogo, estados y categorías
│   ├── tasa/nueva.tsx
│   ├── pedido/                  Registro y listado de pedidos
│   ├── jornada.tsx              Inversión y ganancia de la jornada
│   ├── cartera.tsx              Deudores por fecha de factura
│   ├── cierres.tsx              Cierre de ventas por rango de fechas
│   └── ganancias.tsx            Reporte de ganancias por período
├── src/
│   ├── components/ui/
│   ├── db/
│   │   ├── client.ts
│   │   ├── schema.ts
│   │   └── repositories/
│   ├── hooks/
│   ├── lib/
│   ├── services/
│   └── store/
├── drizzle/                     Migraciones
├── tests/                       Pruebas unitarias de utilidades
├── assets/                      Iconos y splash
├── app.json
├── eslint.config.js
├── .prettierrc
├── tsconfig.json
├── CALIDAD.md
└── README.md
```

## Requisitos e instalación

Requisitos:

- Node.js 20 o superior.
- npm.
- Expo Go o un development build para probar en un dispositivo.
- Android Studio / Xcode solo si se compila de forma nativa.

Instalación:

```bash
npm install
npx expo start
```

En **Windows con PowerShell**, si la política de ejecución bloquea `npm`/`npx`, usar:

```powershell
npm.cmd install
npx.cmd expo start
```

Para abrir directamente en un emulador o dispositivo:

```bash
npx expo start --android
npx expo start --ios
```

> Si se agregan módulos nativos nuevos, Expo Go puede no incluirlos. En ese caso hay que generar un development build con `npx expo run:android` / `npx expo run:ios` o con EAS Build.

## Scripts disponibles

| Script         | Comando                | Uso                                            |
| -------------- | ---------------------- | ---------------------------------------------- |
| `start`        | `expo start`           | Servidor de desarrollo                         |
| `android`      | `expo start --android` | Abrir en Android                               |
| `ios`          | `expo start --ios`     | Abrir en iOS                                   |
| `web`          | `expo start --web`     | Abrir en web (no es el objetivo principal)     |
| `lint`         | `expo lint`            | ESLint con la configuración de Expo            |
| `typecheck`    | `tsc --noEmit`         | Verificación de tipos                          |
| `test`         | `node --test`          | 62 pruebas unitarias de utilidades y reglas puras |
| `format`       | `prettier --write .`   | Formatear el proyecto                          |
| `format:check` | `prettier --check .`   | Verificar formato                              |
| `doctor`       | `expo-doctor`          | Diagnóstico (requiere instalar la herramienta) |

## Reglas de negocio principales

- **Tasa vigente:** siempre se toma la última tasa registrada en la base de datos. No hay tasas fijas en el código. La tasa se puede registrar con fecha y nota desde la pantalla de tasa, o actualizar rápidamente con un modal desde el panel, facturas, compras, venta, compra y detalle de factura.
- **Tasa por operación:** cada venta y cada compra muestra la tasa global vigente en un campo editable (“TASA DE ESTA VENTA” / “TASA DE ESTA COMPRA”). Si se cambia, la tasa propia queda guardada en esa factura y en sus pagos, pero **no modifica la tasa global** ni las operaciones futuras. La tasa global solo cambia desde el modal de tasa o desde la pantalla de tasa.
- **Tasa histórica:** cada venta, compra y abono guarda la tasa exacta aplicada en ese momento (`tasaBsUsd`). El detalle y el recibo muestran la tasa de la factura y la de cada pago o cuota, no solo la tasa actual.
- **Moneda:** el dinero se lleva en bolívares; los precios se expresan en dólares y el precio del dólar se toma de la tasa vigente. Los totales históricos conservan la tasa de su factura y cada abono guarda la suya. El saldo pendiente en bolívares se muestra con la tasa vigente (lo que cuesta hoy pagar la deuda en dólares).
- **Ganancia neta:** se calcula igual en todas las pantallas: ganancia bruta − mermas − gastos operativos. Los gastos personales se informan aparte y no se restan.
- **Transferencias:** los pagos por transferencia o pago móvil exigen los últimos 4 dígitos de la operación y se muestran en el recibo.
- **Recordatorios:** al guardar una venta a crédito o compra fiada con vencimiento se programa una notificación local para las 9:00 de ese día. Si se cambia el vencimiento, se reprograma; si se quita, se cancela.
- **Ventas:** pueden ser a crédito (`pendiente`) o de contado. Las de contado se guardan como `pagada` y generan su abono y su `ingreso` de caja en la misma transacción; las de crédito se cobran mediante abonos.
- **Compras de contado:** se guardan como `pagada` y descuentan caja en el momento; la forma de pago se deriva del bolsillo (`efectivo` → efectivo Bs, `banco` → transferencia, `divisas` → efectivo USD). **Compras fiadas:** quedan `pendiente`; el pago genera un `egreso` de caja.
- **Forma de pago:** las facturas guardan `credito`, `efectivo_bs`, `efectivo_usd` o `transferencia`; el detalle y los listados la muestran, y los abonos conservan su método real.
- **Fechas:** cada venta, compra, gasto, conversión, abono y tasa permite editar la fecha del movimiento; por defecto se carga la fecha local actual y se rechazan fechas inválidas antes de guardar.
- **Vencimientos:** las ventas a crédito y las compras fiadas aceptan una fecha de vencimiento opcional, que no puede ser anterior a la emisión. Los listados y el detalle la muestran, y el panel cuenta como vencidos los documentos pendientes cuya fecha ya pasó.
- **Saldo de factura:** si la factura está `pagada`, el saldo es cero, aunque no tenga filas de abono (caso de compras de contado). Si está pendiente, es `total - abonos`.
- **FIFO:** cada venta consume primero los lotes de compra más antiguos con existencia. Las mermas se descuentan antes de calcular lo disponible. Si se vende por encima del stock, la parte sin lote se valora con el último costo conocido.
- **Mermas:** registran la salida de mercancía sin venta. Se reparten entre los lotes más antiguos, reducen el stock y guardan el costo real del lote para medir la pérdida. No se permite mermar más de lo disponible.
- **Guardado:** los formularios validan todos sus campos antes de llamar al servicio; los servicios vuelven a validar y los repositorios escriben dentro de transacciones. Los botones bloquean un segundo toque mientras la operación está en curso. Si una recarga posterior falla, se informa que el dato ya se guardó, sin invitar a repetir la operación.
- **PDF:** el detalle de factura o compra genera un único recibo PDF con datos del dueño/negocio, cliente/proveedor, productos, precios, totales, abonos con tasa histórica y saldo. Se comparte con el diálogo del sistema y el archivo se nombra `factura (cliente) (fecha).pdf`.
- **Navegación:** las pantallas del submenú usan el menú desplegable; el botón de volver se reserva para detalles y formularios que parten de otra pantalla.
- **Excel:** los listados de facturas, compras y mermas se exportan como archivo `.xlsx` real, con formato de moneda y totales.
- **Caja:** tres bolsillos: Dólares (`divisas`, USD), Banco Bs (`banco`, VES) y Efectivo Bs (`efectivo`, VES). Los saldos se calculan sumando ingresos y entradas por conversión, y restando egresos y salidas por conversión. Los cobros, abonos y pagos se muestran asociados a su factura, no como movimientos sueltos.
- **Conversión:** mueve dinero entre bolsillos. La comisión se guarda como dato informativo; no se duplica como gasto.
- **Gastos:** generan un registro de gasto y un `egreso` de caja en la misma transacción. Se valida que haya saldo suficiente.
- **Patrimonio:** `divisasUsd + (bancoVes + efectivoVes) / tasa`.
- **Redondeo:** los montos se redondean a 4 decimales en los cálculos internos y se muestran con 2 decimales.

## Documentación visual

- `docs/vistas.html`: inventario visual de las 25 vistas de la app, una por hoja A4, con maqueta a escala 0.72 y ficha de propósito, contenido, acciones y navegación.
- Se puede abrir en el navegador y usar **Imprimir / Guardar PDF** para generar el documento final.

## Datos y privacidad

- La base de datos es local (`cuentas_del_negocio.db`). El `.gitignore` excluye bases, respaldos y `.env` para no publicar datos reales.
- No se envían datos a ningún servidor.
- Todos los nombres, cédulas, teléfonos, bancos, negocios y montos que aparecen en la app, las pruebas y la documentación son ficticios.
- El PIN se guarda en el almacenamiento seguro del dispositivo (`expo-secure-store`), no en SQLite.
- Al arrancar, la app pide el PIN si ya existe un negocio. El layout raíz también redirige a `/pin` si se intenta abrir una ruta interna sin haber desbloqueado la sesión.
- La base SQLite **no está cifrada**. Si se necesita cifrado en reposo, es una mejora pendiente.
- La pantalla de respaldo exporta una copia `.db` real de SQLite y permite restaurarla. La restauración valida integridad y tablas, crea una copia previa y reemplaza la base actual. El PIN no se restaura.

## Estándares aplicados

- **ISO/IEC 25010** — modelo de calidad de producto (adecuación funcional, eficiencia, compatibilidad, usabilidad, fiabilidad, seguridad, mantenibilidad, portabilidad).
- **ISO/IEC 25010 / SQuaRE** — criterios de evaluación y checklist de calidad.
- **Arquitectura por capas** con Repository + Service Layer.
- **Metodología incremental** con puertas de calidad al inicio y al cierre.
- **Patrones:** Repository, Service Layer, DTO, Singleton, State container, composición de componentes.
- **Herramientas:** Expo SDK 57, TypeScript, ESLint, Prettier, Drizzle ORM, SQLite, Zustand.

El detalle de la evaluación, los comandos ejecutados, las métricas y los pendientes está en [`CALIDAD.md`](./CALIDAD.md).

## Limitaciones conocidas

- La suite automatizada cubre utilidades y reglas puras; no hay pruebas de integración ni E2E de las reglas de negocio con SQLite.
- No hay anulación ni edición de ítems, cantidades o precios de facturas, compras o gastos desde la interfaz. Solo se editan datos de cabecera (persona, vencimiento y nota) y se aplican ajustes por descuento en ventas.
- El vencimiento alimenta la alerta del panel y los recordatorios locales; no hay notificaciones push/remotas.
- La restauración reemplaza la base de datos, pero no el PIN guardado en el almacenamiento seguro del teléfono.
- Las mermas se pueden anular, pero no editar. La anulación devuelve stock y no recalcula el costo de ventas anteriores.
- No hay transferencia explícita entre Banco Bs y Efectivo Bs; la pantalla de conversión está pensada para cambio de moneda.
- El dueño se crea en el onboarding y se puede editar desde el directorio de personas.
- El proyecto es de un solo negocio y un solo usuario local.
- La auditoría de dependencias reporta vulnerabilidades altas en la cadena de herramientas de Expo; no se aplicó una actualización masiva para no romper la compatibilidad del SDK.
- `expo-doctor` no se ejecutó porque no está instalado y su instalación requiere autorización.

## Próxima fase sugerida

1. Agregar pruebas de integración de repositorios con SQLite en memoria y E2E de los flujos principales.
2. Agregar anulación de facturas y edición controlada de movimientos.
3. Incorporar reportes avanzados y alertas automáticas adicionales.
4. Evaluar el cifrado de SQLite y una política de PIN más estricta.
5. Actualizar dependencias de Expo cuando haya una versión compatible que corrija los avisos de seguridad.
