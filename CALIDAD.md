# Informe de calidad — Cuentas del Negocio

Fecha de evaluación: **04/11/2026**
Alcance evaluado: **núcleo operativo** (ventas, compras, FIFO, mermas, recibo PDF de facturas, recordatorios locales de vencimiento, edición de cabecera de facturas, exportación Excel/CSV, caja, gastos, conversión, catálogo, clientes/proveedores, dashboard, onboarding, PIN, configuración básica, fechas editables, formas de pago, vencimientos, tasa editable por venta/compra y modal de tasa global).

> Este informe sigue las dos puertas de calidad definidas en el `AGENTS.md` del proyecto. No se declara el proyecto como “calidad completa”: se documentan los resultados reales y los pendientes.

---

## Puerta 1 — Al iniciar el proyecto

| Requisito                                   | Estado    | Evidencia                                                             |
| ------------------------------------------- | --------- | --------------------------------------------------------------------- |
| Modelo de calidad declarado (ISO/IEC 25010) | Cumplido  | `README.md`, sección “Estándares aplicados”                           |
| Criterios de aceptación por requisito       | Cumplido  | Tabla de criterios de esta sección                                    |
| Arquitectura declarada                      | Cumplido  | Capas `app → services → repositories → SQLite`                        |
| Metodología declarada                       | Cumplido  | Incremental/iterativa con puertas de calidad                          |
| Patrones de diseño declarados               | Cumplido  | Repository, Service Layer, DTO, Singleton, State container            |
| Stack de herramientas declarado             | Cumplido  | Expo SDK 57, TypeScript, Drizzle, ESLint, Prettier                    |
| Estructura de carpetas                      | Cumplido  | `app/`, `src/`, `drizzle/`, `assets/`                                 |
| `README.md` del proyecto                    | Cumplido  | Descripción, estructura, instalación y estándares                     |
| Configuración de linting/formateo           | Cumplido  | `eslint.config.js`, `.prettierrc`, `.prettierignore`, `.editorconfig` |
| Preguntas pendientes antes de empezar       | Resueltas | Alcance acordado: núcleo operativo; funciones diferidas documentadas  |

### Criterios de aceptación funcionales

| Requisito            | Criterio de aceptación                                                                                                          | Estado            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| Onboarding           | Crea negocio, dueño, tasa inicial, capital y estados base; guarda PIN; impide un segundo negocio                                | Cumplido          |
| Dashboard            | Muestra tasa, bolsillos, patrimonio, cuentas, ganancia, ventas del mes, ticket promedio, mermas y gráficos de ventas/caja       | Cumplido          |
| Navegación           | Submenú con drawer; botón atrás solo en detalles y formularios secundarios                                                      | Cumplido          |
| Venta                | Crea factura de venta de contado o crédito, calcula costo FIFO y registra abono/caja si es de contado                           | Cumplido          |
| Abono de venta       | Registra abono con fecha y método, actualiza saldo, marca `pagada` al completar y genera ingreso de caja                        | Cumplido          |
| Compra               | Registra compra de contado o fiada con forma de pago; descuenta caja solo si es contado                                         | Cumplido          |
| Pago de compra       | Registra egreso de caja con fecha, valida saldo disponible y marca `pagada` al completar                                        | Cumplido          |
| Gasto                | Registra gasto operativo/personal con fecha y su egreso de caja en una transacción                                              | Cumplido          |
| Conversión           | Mueve saldo entre bolsillos con fecha, calcula comisión informativa y valida saldo de origen                                    | Cumplido          |
| Caja                 | Lista movimientos y calcula saldos por bolsillo                                                                                 | Cumplido          |
| Catálogo             | Permite crear productos con unidad desplegable, estados ampliables y calcula stock por compras - ventas - mermas                | Cumplido          |
| Mermas               | Registra pérdidas por producto, estado, motivo y fecha; consume lotes FIFO y no permite exceder el stock                        | Cumplido          |
| Anulación de mermas  | Permite anular una merma con doble confirmación, conserva el historial y devuelve la cantidad al stock                          | Cumplido          |
| Guardado seguro      | Valida antes de escribir, usa transacciones, bloquea doble toque y no reporta error de guardado tras una escritura exitosa      | Cumplido          |
| Recibo PDF           | Genera un recibo con dueño/negocio, productos, precios, abonos con tasa histórica y saldo pendiente                             | Cumplido          |
| Edición de cabecera  | Permite cambiar persona, vencimiento y nota sin tocar ítems, stock, caja ni abonos                                              | Cumplido          |
| Excel/CSV            | Exporta listados de facturas, compras y mermas en CSV compatible con Excel                                                      | Cumplido          |
| Fechas editables     | Ventas, compras, gastos, conversiones, abonos y tasas usan fecha local por defecto y rechazan fechas inválidas                  | Cumplido          |
| Formas de pago       | Facturas y compras muestran crédito, efectivo Bs, efectivo USD o transferencia; los abonos conservan su método                  | Cumplido          |
| Vencimientos         | Ventas a crédito y compras fiadas aceptan vencimiento opcional; se valida, se muestra y alimenta la alerta                      | Cumplido          |
| Tasa por operación   | Cada venta o compra parte de la tasa global pero permite editarla; la tasa propia se guarda y no altera la global               | Cumplido          |
| Tasa global (modal)  | Permite actualizar la tasa global desde cualquier pantalla sin perder el formulario en curso; conserva la pantalla de historial | Cumplido          |
| Recordatorios        | Programa notificación local a las 9:00 del vencimiento; se omite en Expo Go y requiere development build                        | Cumplido en build |
| Clientes/proveedores | Alta, edición, listado, saldos y facturas por persona                                                                           | Cumplido          |
| PIN                  | Ingreso, bloqueo por intentos, recuperación con doble confirmación y PIN nuevo; las rutas internas exigen PIN                   | Cumplido          |
| Respaldo             | Exporta y restaura copias `.db`; valida integridad, tablas y esquema, crea copia previa y exige doble confirmación              | Cumplido          |

---

## Puerta 2 — Al terminar el proyecto

### 1. Pruebas

| Tipo        | Estado        | Observación                                                                                    |
| ----------- | ------------- | ---------------------------------------------------------------------------------------------- |
| Unitarias   | **Parcial**   | 37 pruebas de utilidades con `node:test`; no cubren repositorios ni reglas de negocio.         |
| Integración | **Pendiente** | No hay suite automatizada de repositorios/SQLite.                                              |
| E2E         | **Pendiente** | No se ejecutó en dispositivo/emulador desde el entorno de desarrollo.                          |
| Cobertura   | **No medida** | Hay 37 pruebas unitarias de utilidades, pero no se mide cobertura global ni de lógica crítica. |

**Resultado:** la puerta no se considera superada en el criterio de pruebas. Hay 37 pruebas unitarias de utilidades en verde y verificación estática (`tsc`, ESLint), pero faltan pruebas de integración/E2E y cobertura de las reglas de negocio.

### 2. Linting, formateo y tipos

| Comando                                          | Resultado                                               |
| ------------------------------------------------ | ------------------------------------------------------- |
| `node node_modules/typescript/bin/tsc --noEmit`  | **OK** (`TSC_EXIT=0`)                                   |
| `node node_modules/eslint/bin/eslint.js app src` | **OK** (`ESLINT_EXIT=0`, sin salida)                    |
| `npx.cmd prettier --check .`                     | **OK** (“All matched files use Prettier code style!”)   |
| `npx.cmd expo config --type public`              | **OK** (`EXPO_CONFIG_EXIT=0`)                           |
| `cmd /c "npx.cmd expo lint"`                     | **OK** (`EXPO_LINT_EXIT=0`)                             |
| `npm.cmd test`                                   | **OK** (37 pruebas, 0 fallos)                           |
| `npx.cmd expo export --platform android`         | **OK** (`EXPORT_EXIT=0`; 2.319 módulos empaquetados)    |
| `npm.cmd audit --json`                           | **Ejecutado** (37 vulnerabilidades, 0 críticas; exit 1) |

**Nota sobre PowerShell:** ejecutar `npx.cmd expo lint` directamente en PowerShell puede mostrar `NativeCommandError` y un código de salida aparente `1` por cómo PowerShell trata la salida de npm. El mismo comando dentro de `cmd /c` termina con código `0`. El ESLint directo también termina en `0`.

Todos los comandos de esta tabla se volvieron a ejecutar el **04/11/2026** después de los últimos cambios.

### 3. Seguridad de dependencias

Comando ejecutado: `npm.cmd audit --json`
Fecha: 01/11/2026

| Severidad | Cantidad |
| --------- | -------: |
| Críticas  |        0 |
| Altas     |        7 |
| Moderadas |       28 |
| Bajas     |        2 |
| **Total** |   **37** |

Paquetes directos afectados:

| Paquete              | Severidad | Tipo    | Observación                                                                                        |
| -------------------- | --------- | ------- | -------------------------------------------------------------------------------------------------- |
| `expo`               | Alta      | Directa | Afectado por `@expo/cli`, `@expo/config`, `@expo/local-build-cache-provider`, `@expo/metro-config` |
| `expo-router`        | Alta      | Directa | Afectado por `query-string` / `decode-uri-component`                                               |
| `expo-sharing`       | Moderada  | Directa | Afectado por `@expo/config-plugins`                                                                |
| `drizzle-kit`        | Moderada  | Directa | Afectado por `@esbuild-kit/esm-loader` / `esbuild`                                                 |
| `eslint`             | Moderada  | Directa | Afectado por `minimatch` y utilidades de ESLint                                                    |
| `eslint-config-expo` | Moderada  | Directa | Afectado por `eslint` y plugins de TypeScript/React                                                |

Transitivas relevantes: `@expo/cli` (alta), `decode-uri-component` / `query-string` (alta), `node-forge` (alta), `zod` (alta), `esbuild` (moderada), `glob` / `minimatch` (moderada), `xcode` (moderada), `uuid` (moderada), `deepmerge` (baja).

**Resultado:** el umbral de “0 vulnerabilidades altas/críticas” **no se cumple**. No se ejecutó `npm audit fix` ni una actualización masiva porque puede romper la compatibilidad fijada por Expo SDK 57. Queda como pendiente planificado.

### 4. Mantenibilidad

| Criterio                        | Evaluación                                                                                                                                                              |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Separación de responsabilidades | Buena: pantallas, servicios, repositorios y utilidades están separados.                                                                                                 |
| Complejidad ciclomática         | No medida con herramienta. Revisión manual: funciones críticas acotadas; se corrigieron consultas SQL y flujos de estado.                                               |
| Duplicación                     | Se centralizó la expresión de saldo de factura en `facturaSql.ts` y la usan `ventaRepo`, `compraRepo`, `personaRepo` y `resumenRepo`. No se midió el porcentaje global. |
| Acoplamiento                    | Moderado: las pantallas dependen de servicios; los servicios dependen de repositorios.                                                                                  |
| Documentación de APIs públicas  | Parcial: repositorios y servicios principales tienen comentarios; no todas las funciones de UI están documentadas.                                                      |
| Cobertura de pruebas            | No medida globalmente; 37 pruebas unitarias de utilidades en verde.                                                                                                     |

**Resultado:** aceptable para el tamaño actual. La regla de saldo quedó centralizada y validada con SQLite en memoria; la deuda pendiente es medir complejidad y duplicación con herramientas automáticas.

### 5. Accesibilidad y rendimiento

| Criterio                       | Estado                                                                                            |
| ------------------------------ | ------------------------------------------------------------------------------------------------- |
| Lighthouse                     | No aplica al objetivo principal (app móvil); no se ejecutó.                                       |
| axe / accesibilidad            | No se ejecutó una auditoría automatizada.                                                         |
| Prueba en dispositivo/emulador | Pendiente.                                                                                        |
| Rendimiento de listas          | Uso de `FlatList` en listados; `ScrollView` en formularios y detalles. No se hicieron mediciones. |

**Resultado:** no medido. Se recomienda probar en un dispositivo de gama baja y revisar tamaños de fuente, contraste y navegación por lector de pantalla.

### 6. Revisión de seguridad (OWASP básico)

| Aspecto                    | Evaluación                                                                                                                                                             |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Inyección SQL              | Consultas parametrizadas por Drizzle; los fragmentos `sql` usan columnas controladas, no entrada directa del usuario.                                                  |
| Validación de entradas     | Servicios y repositorios validan montos, cantidades, categorías y combinaciones de bolsillo.                                                                           |
| Secretos en el repositorio | No se encontraron claves API ni contraseñas.                                                                                                                           |
| PIN                        | Guardado en `expo-secure-store`; bloqueo tras 5 intentos y 30 segundos. El layout raíz redirige a `/pin` si se intenta abrir una ruta interna sin sesión desbloqueada. |
| Recuperación de PIN        | Permite restablecer sin verificar el PIN anterior, con doble confirmación. Es un trade-off de recuperación local; cualquiera con acceso físico puede restablecerlo.    |
| Cifrado de datos           | SQLite local **sin cifrar**.                                                                                                                                           |
| Respaldos                  | Exportación y restauración `.db` con copia previa; el PIN no se restaura.                                                                                              |
| Registro de errores        | Se usa `console.error`; no se envían datos a servicios externos.                                                                                                       |

**Resultado:** sin vulnerabilidades críticas evidentes en el código revisado, pero con riesgos aceptados y pendientes (cifrado, recuperación de PIN, respaldo seguro).

### 7. Informe y checklist de cierre

| Ítem de la Puerta 2                                       | Estado                                |
| --------------------------------------------------------- | ------------------------------------- |
| Pruebas unitarias, integración y E2E en verde             | **No cumplido** (solo 18 unitarias)   |
| Linting sin errores                                       | **Cumplido**                          |
| Formateo sin errores                                      | **Cumplido**                          |
| Typecheck sin errores                                     | **Cumplido**                          |
| Análisis de seguridad sin vulnerabilidades altas/críticas | **No cumplido** (7 altas, 0 críticas) |
| Revisión de mantenibilidad                                | **Parcial**                           |
| Revisión de accesibilidad/rendimiento                     | **Pendiente**                         |
| Revisión de seguridad OWASP básica                        | **Parcial**                           |
| Informe de calidad entregado                              | **Cumplido** (este documento)         |

---

## Métricas mínimas

| Métrica                             | Umbral de referencia     | Resultado actual                          | Estado      |
| ----------------------------------- | ------------------------ | ----------------------------------------- | ----------- |
| Cobertura de pruebas                | ≥ 80 % en lógica crítica | No medida; 37 pruebas de utilidades       | Pendiente   |
| Complejidad ciclomática por función | ≤ 10                     | No medida con herramienta                 | Pendiente   |
| Duplicación de código               | ≤ 5 %                    | No medida; regla de saldo ya centralizada | Pendiente   |
| Vulnerabilidades altas/críticas     | 0                        | 6 altas, 0 críticas                       | No cumplido |
| Lighthouse performance / a11y       | ≥ 90                     | No aplica / no medido                     | Pendiente   |
| Funciones públicas documentadas     | 100 %                    | Parcial                                   | Pendiente   |

---

## Correcciones relevantes aplicadas durante la revisión

- Se corrigió el cálculo de saldo de facturas **pagadas de contado**, que antes podía mostrar el total como pendiente en compras, detalle de factura, clientes y dashboard.
- Se impidió registrar abonos sobre facturas ya pagadas y se ajustó la tolerancia de redondeo.
- Se corrigió el alias SQL de `factura_item` en el cálculo de ganancia del dashboard.
- Se corrigió el estado visual y el saldo de facturas en listados y fichas de persona.
- Se corrigió el bloqueo de un segundo negocio dentro de la transacción de onboarding.
- Se corrigió el manejo de intentos y bloqueo del PIN sin `setState` síncrono en efectos.
- Se corrigió el filtro de gastos para que el tipo se sincronice con los parámetros de navegación.
- Se corrigió el ancho de las tarjetas de bolsillos con `onPress`.
- Se mejoró la captura de gastos en bolívares para respetar el monto exacto escrito por la persona.
- Se ajustó el arranque para que la app siempre pida PIN cuando ya existe un negocio.
- Se añadió `StatusBar` oscuro en onboarding y PIN, que tienen fondo claro.
- Se añadió un guard global en `app/_layout.tsx`: las rutas internas redirigen a `/pin` (o a `/onboarding` si no hay negocio) cuando la sesión no está desbloqueada, cerrando el bypass por deep links.
- Se corrigió la fecha por defecto de los formularios para usar la fecha local y no la UTC.
- Se desempató la “última tasa” por `id` en todas las consultas, para que dos registros con la misma marca de tiempo no devuelvan una tasa ambigua.
- Se añadió una validación explícita para rechazar conversiones si la tasa guardada es cero o inválida.
- Se regeneraron las rutas tipadas y se eliminó el cast `as never` de la navegación.
- Se ajustó el abono inicial de facturas pequeñas a 4 decimales para no exceder el saldo.
- Se corrigieron las etiquetas del dashboard: “Local” y “DINERO DISPONIBLE EN CAJA”.
- Se reemplazaron los chips de selección de formularios por un componente `Select` reutilizable con modal, búsqueda opcional, error, hint y acción.
- Se añadió fecha editable a ventas, compras, gastos, conversiones, abonos y tasas, con fecha local por defecto y rechazo de fechas inválidas antes de guardar.
- Se añadió `factura.metodoPago` (`credito`, `efectivo_bs`, `efectivo_usd`, `transferencia`) y su migración `0001`; la secuencia `0000 → 0001` se validó en SQLite en memoria, incluido el relleno de crédito en ventas históricas y compras pendientes.
- Las ventas de contado registran abono e ingreso de caja en la misma transacción; las compras de contado derivan la forma de pago del bolsillo.
- Los listados y el detalle de factura muestran la forma de pago, y los abonos muestran su método y fecha reales.
- Se sembraron los estados `Verde` y `Maduro` en onboarding y en la migración para bases existentes.
- Se añadieron botones “Actualizar tasa” en listados, formularios y detalle de factura.
- Los formularios de venta, compra, gasto y conversión limpian sus datos y redirigen al listado después de guardar.
- Se configuró `expo-status-bar` con `hidden: false` y se reforzó `StatusBar` en runtime para que la hora e iconos del teléfono sean visibles.
- Se centralizó el cálculo de saldo de factura en `src/db/repositories/facturaSql.ts`; la expresión se validó con SQLite en memoria para facturas pagadas, pendientes y sobrepagadas.
- Se añadió fecha de vencimiento opcional a ventas a crédito y compras fiadas, con validación contra la fecha de emisión.
- Los listados de facturas y compras, la ficha de persona y el detalle muestran el vencimiento; el panel deja de marcar como vencida una factura el mismo día de su vencimiento.
- Se agregó el filtro `Vencidas` al listado de compras y se alineó el estado visual de las facturas en la ficha de persona.
- Se implementó el registro y listado de mermas de inventario, con motivo, estado y fecha editables.
- Las mermas consumen los lotes de compra más antiguos, guardan el costo real por lote y rechazan cantidades superiores al stock disponible.
- Se extrajo la asignación FIFO a `src/lib/inventario.ts` y se cubrió con tres pruebas unitarias.
- Se validaron las consultas de disponibilidad, agrupación y stock de mermas contra el esquema real en SQLite en memoria.
- Se añadió bloqueo de doble toque en el componente `Button`: un segundo toque no dispara otra operación mientras la primera sigue en curso.
- Se separaron las recargas posteriores al guardado en tasa, producto, estado, abono y configuración; si fallan, ya no se muestran como error de guardado.
- Se movieron la limpieza y la navegación fuera del bloque de guardado en ventas, compras, gastos, conversiones, mermas y clientes.
- En onboarding, el PIN se guarda antes de crear el negocio y se verifica de nuevo que no exista otro negocio antes de tocar SecureStore.
- Se añadieron pruebas para el escape de HTML y los saltos de línea usados en el PDF.
- Se retiraron los reportes PDF de los listados: el PDF queda únicamente en el detalle de factura o compra, según el flujo solicitado.
- Se agregó la edición de cabecera de facturas y compras (persona, vencimiento y nota) sin tocar ítems, stock, caja ni abonos.
- Se corrigió el compartir PDF generándolo en base64 y escribiéndolo directamente en `Paths.cache`, evitando el error de permisos `READ` de Android.
- El PDF se comparte con el nombre `factura (cliente) (fecha).pdf`, conservando espacios y paréntesis.
- Se retiró el botón atrás de las pantallas del submenú; se mantiene en detalles y formularios secundarios.
- El dashboard incorpora ventas de los últimos 6 meses, composición de caja, ticket promedio y mermas del mes.
- Se agregaron recordatorios locales de vencimiento con permiso del sistema, reprogramación al editar y cancelación al quitar la fecha.
- `expo-notifications` se carga de forma diferida y se desactiva en Expo Go para evitar el error del módulo nativo `ExpoTopicSubscriptionModule`.
- Se agregó la anulación de mermas con doble confirmación, conservando el historial y devolviendo la cantidad al stock.
- Se validó la anulación de mermas contra el esquema real en SQLite, incluyendo filas con estado nulo.
- Los listados de facturas, compras y mermas conservan la exportación Excel/CSV; el PDF no se expone desde esos listados.
- Se separó el recibo PDF de la factura: título de estado de cuenta, datos del dueño/negocio, productos, precios, abonos con tasa histórica y saldo pendiente.
- Se agregó el filtro por persona en facturas y se mantiene visible el nombre del comprador.
- Los pagos por transferencia o pago móvil exigen y guardan los últimos 4 dígitos de la operación.
- La vista de caja distingue cobros, pagos de compra, compras, gastos y conversiones, y muestra totales de entradas y salidas.
- Se instaló `expo-file-system` y se agregó exportación Excel/CSV para facturas, compras y mermas.
- El CSV usa BOM, punto y coma y coma decimal para compatibilidad con Excel en español; se cubrió con dos pruebas unitarias.
- Se implementó la exportación real de la base SQLite usando la API de backup de `expo-sqlite` y `expo-sharing`.
- La copia se genera en un archivo `.db` consistente y se comparte con el diálogo del sistema.
- Se instaló `expo-document-picker` y se implementó la restauración: validación de integridad, tablas y columna `metodo_pago`, copia previa automática, restauración con backup de SQLite y doble confirmación.
- La restauración se validó estáticamente; queda pendiente probarla en un dispositivo real con una copia generada por la app.
- Se añadió la tasa editable por operación: `factura.tasaBsUsd` y `abono.tasaBsUsd` guardan la tasa exacta de cada venta, compra y pago.
- La tasa global sigue siendo la fuente por defecto y solo se modifica desde la pantalla de tasa; cambiar la tasa de una factura no altera la tasa global ni las operaciones futuras.
- La migración `0002` añade ambas columnas y rellena las filas históricas desde `tasa_cambio`; la secuencia `0000 → 0001 → 0002` se validó en SQLite en memoria, incluyendo el backfill y una tasa propia distinta de la global.
- El formulario de venta y el de compra muestran “TASA DE ESTA VENTA” y “TASA DE ESTA COMPRA”, con la tasa global precargada y validación de valores mayores a 0.
- El detalle de factura y el recibo PDF muestran la tasa propia de la factura y la tasa de cada abono.
- Las compras de contado descuentan caja usando la tasa propia de la compra, no la global.
- Se creó el componente reutilizable `ModalTasaGlobal` para actualizar la tasa global desde el panel, facturas, compras, venta, compra y detalle de factura.
- El modal muestra la tasa vigente, permite escribir la nueva tasa y una nota, actualiza el contexto global y ofrece un enlace al historial.
- Al cerrar el modal, la venta o compra en curso conserva la tasa que el usuario haya escrito; solo se reemplaza si el campo seguía con la tasa global.
- La pantalla `/tasa/nueva` se conserva para el registro completo con fecha y para el historial; el modal es el atajo de uso diario.
- Se añadió la vista 25 al inventario visual (`docs/vistas.html`) para documentar el modal.

---

## Revisión de cálculos, enfoque por facturas y publicación (diciembre 2026)

### Correcciones de cálculo

| Área | Hallazgo | Corrección |
|---|---|---|
| Caja · resumen por origen | Los gastos (`gasto_operativo`, `gasto_personal`) no coincidían con `'gasto'` y caían en “Otros movimientos” | Clasificación extraída a `src/lib/origenDinero.ts`; gastos, anulaciones y el resto de orígenes quedan bien agrupados |
| Caja · filtro del resumen | Mezclaba fechas UTC con locales; movimientos de 20:00 a 23:59 no coincidían con la lista | El resumen usa `date(fecha, 'localtime')`, igual que el listado |
| Caja · totales de entradas/salidas | Se sumaban solo los movimientos cargados (máx. 100 por página) | Nuevo `totalesMovimientosPeriodo` en SQL sobre todo el período; la tarjeta muestra la cantidad total de movimientos |
| Cierres por día | Agrupaba con `fecha.slice(0, 10)` (día UTC) | Usa `diaLocal` (día local); una venta de las 21:30 queda en su día real |
| Excel completo | Las hojas mensuales agrupaban por mes UTC | `claveMes` usa `diaLocal`; coherente con el filtro por fecha local |
| Anulación de venta con ajuste | Si hubo descuento con devolución, la salida de caja no se revertía al anular | `anularVenta` revierte también los movimientos `ajuste` de la factura |
| Ganancia neta | Análisis y Jornada restaban solo gastos operativos; Ganancias y Excel restaban también mermas | `calcularGananciaNeta` compartida: ganancia bruta − mermas − gastos operativos. Se muestra “Mermas” en Análisis y Jornada |
| Facturas anuladas | El saldo podía quedar igual al total | `expresionSaldoFactura` y el detalle devuelven 0 para facturas anuladas |
| Costo FIFO | El costo unitario promedio se redondeaba a 4 decimales y derivaba centavos en cantidades grandes | Se guarda con 8 decimales; cantidad × costo unitario reconstruye el costo total |
| Venta de contado en Bs | Redondeaba a 2 decimales mientras el resto usa 4 | Unificado a 4 decimales internos |
| Cartera | “Pagado” salía de los abonos y no cuadraba con Total − Saldo en facturas de contado o con ajuste | Pagado = Total − Saldo por factura; la pantalla muestra Total, Pagado y Saldo por factura |
| Referencias duplicadas en lote | No detectaba una referencia ya guardada dentro de un pago con varias referencias | Se comparan referencias separadas por `·` |
| Entradas numéricas | `0.125` con punto se interpretaba como 125 | `parsearMonto` trata `0.xxx` como decimal; las cantidades usan `parsearDecimal` |
| `gastosDelDia` | Filtro UTC sin uso | Corregido a fecha local |

### Moneda y enfoque por facturas

- El saldo pendiente en bolívares se muestra con la **tasa vigente** (precio del dólar de hoy); el total histórico conserva la tasa de su factura y cada abono la suya. Las listas de facturas, compras y cartera muestran el equivalente en Bs a la tasa vigente cuando corresponde.
- Los movimientos de caja de tipo `abono` y `compra` se consultan con su **factura y persona asociadas** (`MovimientoCajaDetallado`). En Caja y en el panel se muestra “Cobro de F-00012 · Cliente” y se puede abrir la factura; en el detalle de la factura siguen apareciendo sus abonos y pagos.
- Facturas y compras tienen búsqueda visible por **número de documento**, cliente/proveedor y **por día** (campo de fecha y botón “Hoy”), además del selector de período.

### Publicación y datos ficticios

- `app.json` sin `projectId` de EAS; `.gitignore` excluye bases SQLite, respaldos, `.env`, `.claude/` y `.vscode/`.
- `LICENSE` propio (uso de portafolio, sin licencia comercial) en lugar de la licencia de Expo.
- Nombres y bancos de ejemplo reemplazados por genéricos (“Cliente Ejemplo”, “Ana Ejemplo”, “Comercial Ejemplo”, “Banco Ejemplo”) en app, pruebas y `docs/vistas.html`.
- `README.md` actualizado con moneda, ganancia neta, caja asociada a facturas y búsquedas.

### Verificación

- `npm test`: **62/62** pruebas en verde (nuevas pruebas de ganancia neta, origen del dinero, asociación movimiento-factura, día local y parseo de decimales).
- `npm run typecheck`: sin errores.
- `npm run lint`: sin errores ni advertencias.
- `git status` limpio tras el commit local.

---

## Pendientes conocidos

1. Ampliar la suite unitaria a reglas de negocio, agregar pruebas de integración/E2E y medir cobertura.
2. Medir complejidad y duplicación con herramientas automáticas.
3. Actualizar dependencias de Expo/Expo Router cuando exista una versión compatible que reduzca las vulnerabilidades altas.
4. Probar la restauración en dispositivo real y evaluar el cifrado de SQLite.
5. Revisar accesibilidad y rendimiento en dispositivo real.
6. Documentar el 100 % de las funciones públicas.
7. Ejecutar `expo-doctor` (requiere instalar la herramienta; no se hizo por falta de autorización).
8. Probar el flujo completo en un development build, especialmente `expo-sqlite`, `expo-secure-store`, `expo-document-picker`, `expo-sharing`, la generación de PDF/CSV, las migraciones, la exportación y restauración de copias, el registro y la anulación de mermas, y el doble toque en los botones de guardado.
9. Probar el guard de PIN abriendo deep links directos a rutas internas en un dispositivo/emulador.
10. Probar las migraciones `0001` y `0002` sobre una base de datos existente en un dispositivo real, además de la validación en memoria ya realizada.
11. Implementar la edición de ítems, cantidades y precios de facturas/compras con reversión controlada de FIFO, stock, caja y abonos.
12. Anulación de ventas, compras, abonos, gastos y conversiones implementada; falta probarla en dispositivo real, especialmente la reversión FIFO y de caja.
13. Probar los recordatorios locales de vencimiento en un development build o app instalada, incluyendo permisos y reprogramación. En Expo Go se omiten a propósito.

---

## Conclusión

El **núcleo operativo** está implementado y pasa las verificaciones estáticas de TypeScript, ESLint y Prettier, además de 37 pruebas unitarias de utilidades y un empaquetado Android correcto (2.319 módulos). Los formularios bloquean dobles toques y no presentan una recarga fallida como error de guardado. El acceso a las rutas internas queda protegido por el PIN, incluido el arranque mediante deep links. La aplicación queda en condiciones de ser probada en un dispositivo, pero **no se declara una entrega con la Puerta 2 completa**: faltan pruebas de integración/E2E, medición de accesibilidad/rendimiento y la reducción de las 6 vulnerabilidades altas. Estos puntos están documentados y priorizados para la siguiente fase.
