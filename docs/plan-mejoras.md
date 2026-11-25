# Plan de mejoras · Cuentas del Negocio

Documento de trabajo con la revisión de los 16 puntos anotados por el cliente y una
propuesta de implementación por fases.

> Las estimaciones son días de trabajo de una persona, incluyendo pruebas y compilación.
> Antes de empezar cada fase conviene confirmar las decisiones marcadas al final.

---

## 1. Resumen ejecutivo

La app ya tiene la base para casi todo lo que pide el cliente:

- Cada línea de venta guarda su **costo FIFO**, así que la ganancia por factura se puede
  calcular sin cambios de datos.
- Los **abonos** ya guardan fecha, método, referencia, monto en dólares y bolívares, y la
  tasa usada.
- La **caja** registra el origen de cada movimiento (venta, abono, gasto, conversión,
  ingreso).
- Los **pedidos** existen, pero no se convierten en factura ni manejan cantidades parciales.
- Las **mermas** existen, pero están separadas de la factura de venta.
- Los **gastos** tienen categoría libre, así que se pueden crear “Trabajadores”,
  “Combustible” y “Transporte” sin cambiar la base.

Lo que falta se agrupa en cuatro bloques:

1. **Información para decidir**: ganancia por factura, cierre del día, origen del dinero,
   cartera por fecha y reporte de varias fechas.
2. **Operación semanal**: pedido → factura, pedidos incompletos y jornada
   compra-domingo/venta-lunes.
3. **Cobros y ajustes**: varios pagos para una misma factura, ajustes de precio después de
   facturar y correcciones de peso/inventario.
4. **Pulido de interfaz**: modales, facturas grandes y PDFs sin tasa.

---

## 2. Revisión punto por punto

### 1. Ganancia de cada factura

**Lo que pide:** ver cuánto ganó en cada factura.

**Lo que ya existe:** cada ítem de venta guarda `costo_unitario_usd` calculado por FIFO.

**Propuesta:**
- Calcular en el detalle: costo de lo vendido, ganancia bruta, margen y ganancia después
  de ajustes.
- Mostrar una tarjeta “Ganancia de esta factura” en el detalle.
- Agregar columnas opcionales en la lista de facturas: total, costo, ganancia.
- Distinguir **ganancia devengada** (al vender, aunque sea fiado) de **ganancia cobrada**
  (cuando entra el dinero).

**Esfuerzo:** 1–2 días.

---

### 2. Facturas globales por día

**Lo que pide:** ver “toda la factura del lunes”, es decir, el total del día, y saber
**cuánto ganó ese día** y **cuánto le deben de las facturas de ese día**.

**Propuesta:**
- Nuevo filtro “Día” con selector de fecha en facturas y compras.
- Tarjeta de cierre del día:
  - número de facturas,
  - total vendido,
  - **ganancia del día** (ventas − costo FIFO − ajustes − gastos de la jornada),
  - **cobrado del día** (pagos recibidos ese día, sin importar de qué factura),
  - **por cobrar de ese día** (saldo de las facturas emitidas ese día),
  - compras y gastos del día.
- Acceso directo desde el panel y desde la lista de facturas.

Así el cliente ve tres cosas distintas que hoy se mezclan: lo que vendió, lo que ganó y lo
que todavía le deben de esa fecha.

**Esfuerzo:** 2–3 días (se comparte con los puntos 11 y 15).

---

### 3. Saber de dónde viene el dinero

**Lo que pide:** identificar el origen de los ingresos.

**Lo que ya existe:** cada movimiento de caja tiene `referencia_tipo` y bolsillo.

**Propuesta:**
- Reporte “Origen del dinero” por rango de fechas:
  - ventas de contado,
  - cobros de facturas fiadas,
  - ingresos manuales,
  - conversiones (no son ingreso, solo cambio de bolsillo),
  - por método: efectivo USD, efectivo Bs, banco Bs, divisas.
- Total por bolsillo y total general.

**Esfuerzo:** 2–3 días.

---

### 4. Factura por semana

**Lo que pide:** normalmente saca la factura por semana.

Con la aclaración del punto 15, lo que necesita es **ver y compartir** el conjunto de
facturas de la semana, no emitir una factura nueva que las reemplace.

**Propuesta:**
- Reporte semanal (lunes a domingo) con ventas, ganancia, cobrado y pendiente.
- Desde la ficha de la persona, compartir el estado de cuenta de la semana como texto o
  PDF.
- No se crea una factura consolidada: se conservan las facturas originales y se comparte
  un resumen.

**Esfuerzo:** 1–2 días (se comparte con los puntos 2 y 15).

---

### 5. Pedido → factura rápida

**Lo que pide:** desde un pedido, generar la venta sin volver a cargar todo.

**Propuesta:**
- Botón “Facturar pedido” en la lista y el detalle del pedido.
- Abre la pantalla de venta con cliente, productos, cantidades y precio estimado ya
  cargados; el usuario ajusta y confirma.
- Al guardar, el pedido queda como “entregado” y se enlaza con la factura.
- Campo nuevo `pedido.factura_id`.

**Esfuerzo:** 3–4 días.

---

### 6. Pedido incompleto (10 zanahorias → 8)

**Lo que pide:** el cliente pidió 10, pero solo se consiguieron 8.

**Propuesta:**
- Agregar `cantidad_entregada` a cada ítem del pedido.
- Estado “parcial” cuando la entrega es menor.
- Al facturar, cobrar solo lo entregado y dejar el faltante como pendiente o cerrar el
  pedido con una nota.
- Mostrar “faltan 2 kg” en la lista de pedidos.

**Esfuerzo:** 2–3 días.

---

### 7. Varios pagos para una misma factura

**Lo que pide:** una persona se llevó productos fiados y hace varios pagos móviles durante
el día o la semana. El usuario no quiere registrarlos uno por uno, sino **todos de una vez**,
dejando los códigos de cada pago bancario.

**Aclaración importante:** no es un cobro global entre clientes distintos. Todos los pagos
pertenecen a **una sola factura de una sola persona**. Eso simplifica mucho el diseño.

**Regla de tasas:** cada pago conserva la tasa del día en que se hizo. Un lote corresponde
a **un solo día**: todos sus pagos usan la misma tasa. Si la persona pagó el martes y el
viernes, se cargan dos lotes, uno por día, cada uno con su tasa.

**Propuesta:**
- Botón “Registrar varios pagos” en el detalle de la factura.
- En la cabecera del lote:
  - fecha de los pagos (un solo día),
  - tasa Bs/USD de ese día, sugerida desde el historial de tasas y editable,
  - aviso claro: “Todos los pagos de este grupo se registrarán a la tasa del 23/11/2026:
    Bs. X por dólar”.
- Filas para agregar cada pago:
  - método (pago móvil, transferencia, efectivo, divisas),
  - código o referencia,
  - monto (en bolívares o en dólares),
  - nota opcional.
- Total del lote en Bs y USD, y saldo que quedaría pendiente.
- Validaciones:
  - que la suma no supere el saldo, salvo confirmación expresa;
  - que no se repita una referencia ya registrada en esa factura;
  - que cada pago bancario tenga su código;
  - que todos los pagos del lote tengan la misma fecha y tasa.
- Al guardar se crea **un abono por cada pago**, todos enlazados con un mismo grupo
  (`abono.grupo_pago`), con la fecha y la tasa del lote.
- El detalle de la factura muestra el grupo: “3 pagos · 23/11/2026 · Bs. 1.200,00 ·
  tasa Bs. 36,50 / $ · registrado el 25/11/2026”.
- Si hay pagos de varios días, se repite la operación por cada día.

**Datos nuevos:** un campo de grupo en `abono` (texto o identificador). No hacen falta
tablas nuevas.

**Esfuerzo:** 3–5 días. Es mucho más simple y seguro que el cobro global entre facturas.

---

### 8. PDF y recibo: dólares como base, bolívares solo cuando haga falta

**Lo que pide:** que el cliente no vea la tasa registrada para que no pague después con
una tasa vieja. El dinero se muestra en dólares y solo en bolívares cuando sea necesario.

**Regla propuesta:**
- **App interna:** dólares como moneda principal; bolívares a la vista cuando el movimiento
  sea en bolívares (pago móvil, caja en Bs, gasto en Bs).
- **PDF del cliente:**
  - totales en dólares;
  - se quita la línea “Tasa aplicada”;
  - se quita la columna “Tasa Bs/USD” de los abonos;
  - los pagos hechos en bolívares se muestran en Bs, sin publicar la tasa;
  - el “Total en bolívares” solo aparece si la factura o sus pagos son en bolívares.
- **Recibo simple:** igual criterio; se elimina la línea de la tasa.
- **Excel y reportes internos:** pueden seguir mostrando USD y Bs porque son de uso del
  dueño.

Con esto el cliente ve lo que pagó sin poder calcular una tasa vieja para pagar después.

**Esfuerzo:** 0,5–1 día.

---

### 9. Inversión y ganancia de la fecha

**Lo que pide:** compra el domingo, vende el lunes y quiere saber la inversión de esa
jornada y la ganancia, incluyendo trabajadores, combustible y otros gastos.

**Concepto importante para no duplicar números:**
- **Inversión de la jornada** = dinero que salió para comprar mercancía + gastos
  (trabajadores, combustible, transporte).
- **Costo de lo vendido** = costo FIFO de los productos que se vendieron.
- **Ganancia** = ventas − costo de lo vendido − gastos de la jornada.
- La compra no se resta dos veces: una vez como salida de caja y otra como costo.

**Propuesta:**
- Pantalla “Jornada” con dos fechas: fecha de compra y fecha de venta.
- Totales: compras, gastos, ventas, cobros, pendiente, costo de lo vendido, ganancia.
- Categorías sugeridas de gasto: Trabajadores, Combustible, Transporte, Alquiler,
  Servicios, Otros.
- Vista “Semana” que suma varias jornadas.

**Esfuerzo:** 4–6 días.

---

### 10. Ajustes y corrección de facturas

**Lo que pide:** de 100 kg, 15 salieron dañados y el cliente avisa días después. El usuario
hace un arreglo: baja el precio o descuenta dólares. Vende todo el mismo día y no recupera
mercancía, así que no necesita restar ni agregar productos como ajuste permanente. Pero sí
quiere poder **corregir la factura durante las primeras 2 horas** (cantidad, precio o
producto equivocado) y, después de ese plazo, si quiere más producto, hacer otra factura.

**Propuesta: dos herramientas separadas**

**A. Corregir factura (primeras 2 horas)**
- Botón “Corregir factura” visible solo dentro de las 2 horas siguientes a su creación.
- La **fecha y la tasa de la factura no cambian**: la corrección es para el mismo día.
- Permite cambiar:
  - cliente,
  - nota,
  - cantidades y precios de las líneas,
  - agregar o quitar una línea.
- Recalcula stock, FIFO, total y saldo.
- Si la factura no está pagada: solo cambia la deuda.
- Si ya tiene pagos:
  - si el nuevo total es menor, se registra la **devolución** de la diferencia;
  - si es mayor, se registra el pago adicional o queda el saldo pendiente.
- Guarda un registro con el antes y el después, la hora y el motivo. No es una edición
  silenciosa.
- Pasadas las 2 horas, el botón desaparece y solo queda el ajuste por descuento o emitir
  otra factura.

**B. Ajuste por descuento (siempre)**
- Botón “Ajustar factura” disponible en cualquier momento.
- Solo descuenta dólares del total, con un comentario/motivo.
- Baja la ganancia de la factura y la del día.
- No mueve inventario.
- Si la factura tiene saldo, reduce la deuda.
- Si ya está pagada, genera una **devolución** por la diferencia.
- **Sin saldo a favor automático.**

**Por qué me parece bien el límite de 2 horas:** mantiene intactos la fecha y la tasa de la
factura, que es justo lo que se quiere. La corrección queda para el error inmediato, no para
reabrir ventas de días anteriores. Se muestra la hora límite: “Editable hasta las 18:30”.

**Recomendación adicional:** en esta primera etapa, la corrección de 2 horas se aplica
solo a **facturas de venta**. Las compras tienen su propio ajuste de peso/cantidad (punto
14), porque ahí también entra el proveedor y el costo FIFO.

**Esfuerzo:** corrección 2 h: 3–4 días; ajuste por descuento: 2 días.

---

### 11. General de compras/gastos del domingo y ventas del lunes

**Lo que pide:** ver el domingo 15-11 (compras y gastos) y el lunes 16-11 (ventas),
sabiendo que parte es fiado y se cobra después.

**Propuesta:**
- Es la misma pantalla “Jornada” del punto 9, con dos columnas:
  - inversión del domingo,
  - ventas del lunes,
  - cobros de la semana,
  - pendiente por cobrar.
- Botón para abrir el detalle de cada factura.

**Esfuerzo:** incluido en el punto 9.

---

### 12. Deudores por fecha

**Lo que pide:** cuántas personas le deben y qué facturas, por ejemplo del día 7, con
montos pagados en dólares y bolívares a la tasa del día.

**Propuesta:**
- Pantalla “Cartera” con filtro por fecha de factura, persona y estado.
- Por persona: facturas, total, pagado en USD, pagado en Bs, saldo.
- Usar la tasa guardada en cada abono para los bolívares y la tasa de la factura para el
  saldo.
- Exportar a Excel.

**Esfuerzo:** 3–4 días.

---

### 13. Modales pegadas al borde inferior

**Lo que pide:** las hojas se ven muy pegadas abajo y el contenido puede crecer.

**Propuesta:**
- Crear un componente único `ModalHoja`:
  - respeta el área segura inferior,
  - altura máxima 88 %,
  - contenido desplazable,
  - botones fijos abajo,
  - título, cierre y manija visual.
- Aplicarlo a selectores, categorías, estados, productos, filtros, rango de Excel, tasa y
  modales de factura.
- Revisar teclado y contenido largo en el mismo componente.

**Esfuerzo:** 2 días.

---

### 14. Ajustes por precio y por peso

**Lo que pide:** el saco que decía 50 kg traía 55, o se vendieron 30 kg más de lo comprado;
también baja el precio después de una queja.

**Propuesta:**
- La baja de precio se resuelve con el punto 10.
- Para el peso:
  - Permitir vender por encima del stock con confirmación (ya existe).
  - Agregar “Ajustar cantidad comprada” en el detalle de la compra, con motivo y registro
    de auditoría: “el saco traía 55 kg, no 50”.
  - Ese ajuste cambia la cantidad del lote y recalcula stock y FIFO sin alterar el costo
    unitario.
  - Informe de ajustes de inventario.
- Alternativa más amplia: tabla `ajuste_inventario` con entradas y salidas independientes.
  Se decide según cuánto quiera auditar el cliente.

**Esfuerzo:** 4–6 días.

---

### 15. Cierre por varias fechas y estado de cuenta por persona

**Lo que pide:** ver por día y la suma de los días que marque, y cuánto falta por cobrar
del día 7. Además, desde la ficha de una persona, poder compartirle la lista de facturas
que elija, como texto o PDF.

**Propuesta:**
- Pantalla “Cierre por fechas”:
  - seleccionar varios días,
  - total por día,
  - gran total,
  - cobrado, fiado y pendiente por día,
  - detalle de facturas y personas.
- En la ficha de la persona, botón “Compartir estado de cuenta”:
  - elegir qué facturas incluir (todas, pendientes o seleccionadas),
  - mostrar total, pagado y saldo antes de compartir,
  - compartir como mensaje de texto o como PDF.
- No se modifica ninguna factura: solo se genera un resumen para enviar.

Me parece bien la idea: es más simple y útil que una “factura consolidada”, y no toca la
contabilidad.

**Esfuerzo:** 3–4 días (cierre); 2 días (estado de cuenta por persona).

---

### 16. Facturas grandes y parte inferior de la pantalla

**Lo que pide:** las facturas pueden ser grandes y la información choca con la parte de
abajo.

**Propuesta:**
- En el detalle: resumen fijo arriba, lista de ítems virtualizada y totales en una hoja
  inferior o tarjeta fija.
- En venta/compra: secciones plegables y barra inferior fija con total y botón guardar.
- Respetar área segura en listas, barras y modales.
- Tipografía y columnas adaptables; evitar tablas anchas en el teléfono.
- En PDF y Excel no hay problema por cantidad de ítems.

**Esfuerzo:** 3–5 días.

---

## 3. Fases propuestas

### Fase 1 · Rápida y de alto impacto (7–9 días)

| Punto | Entrega |
|---|---|
| 8 | PDF y recibo con dólares como base y bolívares solo cuando haga falta; sin tasa |
| 13 | Componente único de modales con área segura |
| 1 | Ganancia por factura en el detalle |
| 2 | Filtro, ganancia y deuda del día |

Resultado: el cliente ve ganancia y cierre diario, y los documentos dejan de exponer la
tasa.

### Fase 2 · Operación semanal (9–12 días)

| Punto | Entrega |
|---|---|
| 7 | Varios pagos con referencias para una misma factura |
| 5 | Pedido → factura |
| 6 | Pedidos parciales y faltantes |
| 10a | Ajuste por descuento (siempre) |
| 15 | Cierre por varias fechas y estado de cuenta por persona |

Resultado: carga los pagos de la semana de una vez, factura pedidos, descuenta facturas con
problemas y comparte el estado de cuenta del cliente sin tocar la contabilidad.

### Fase 3 · Jornada y correcciones (10–14 días)

| Punto | Entrega |
|---|---|
| 9 y 11 | Jornada compra/venta con inversión, gastos y ganancia |
| 10b | Corrección de factura de venta dentro de 2 h (fecha y tasa fijas) |
| 14 | Ajustes de peso/inventario con auditoría |

Resultado: se resuelve la inversión del domingo, la ganancia del lunes y las correcciones
del día siguiente sin abrir la puerta a editar facturas viejas.

### Fase 4 · Cartera y visibilidad (6–8 días)

| Punto | Entrega |
|---|---|
| 12 | Cartera por fecha y deudores |
| 3 | Origen del dinero |
| 16 | Facturas grandes y navegación inferior |

Resultado: control de quién debe, de dónde entra el dinero y pantallas cómodas para
facturas grandes.

---

## 4. Decisiones que necesitamos confirmar

Ya quedaron definidos:

- **Punto 7:** son varios pagos de una sola factura, no un cobro entre clientes.
- **Tasas:** cada lote de pagos corresponde a un día y usa una sola tasa; si hay pagos en
  varios días, se cargan lotes separados. Cada abono guarda la tasa de su día.
- **Punto 8:** dólares como base; bolívares solo cuando el movimiento sea en bolívares; sin
  publicar la tasa en el PDF del cliente.
- **Puntos 2 y 15:** el cierre es un reporte para el usuario; el estado de cuenta por
  persona se comparte como texto o PDF.
- **Punto 10:** el ajuste por descuento reduce la deuda si la factura no está pagada; si ya
  está pagada, genera devolución. **No se implementará saldo a favor.** Los ítems solo se
  pueden corregir en facturas de venta durante las primeras 2 horas (sin cambiar fecha ni
  tasa); después se emite otra factura.

Falta confirmar:

1. **Pedidos:** ¿deben reservar stock al crearse o solo al facturarse?
2. **Uso:** ¿la app la usa solo el dueño o también trabajadores? Define permisos y
   auditoría.
3. **Comprobantes:** ¿los PDF son comprobantes internos o necesitan formato fiscal?

---

## 5. Cómo evitar romper el negocio

Cada fase se implementará con estas reglas:

- **Cambios aditivos:** tablas y campos nuevos con valor por defecto; no se renombra ni se
  borra nada existente.
- **Migraciones probadas:** primero con una copia real de la base del cliente, no con datos
  inventados.
- **Respaldo obligatorio:** exportar el `.db` antes de instalar una versión con cambios de
  estructura.
- **Flujos intactos:** venta, compra, abono, caja y merma siguen funcionando igual; las
  novedades se agregan como botones, tarjetas o pantallas nuevas.
- **Totales y saldos:** cualquier cambio en una factura pasa por un ajuste explícito y
  auditado; nunca por edición silenciosa.
- **Tasas:** las facturas y los abonos conservan la tasa de su día; no se recalculan con la
  tasa global. La valoración actual de los bolsillos en caja sí usa la tasa global, porque
  es una foto del dinero de hoy.
- **Pruebas de regresión:** FIFO, saldo, caja, abonos y reportes deben seguir dando los
  mismos números antes y después.
- **Entrega por fases:** un APK por fase, con una lista corta de qué probar.
- **Rendimiento:** listas virtualizadas e índices en las consultas nuevas; nada de cargar
  todo el historial en cada pantalla.
- **Vuelta atrás:** se conserva el APK anterior y el respaldo para poder volver si algo
  falla.

---

## 6. Riesgos y cuidados

- **Doble conteo de la compra:** la inversión y el costo de lo vendido son cosas distintas;
  el reporte debe explicarlo.
- **Pagos duplicados:** el registro de varios pagos debe impedir repetir una referencia en
  la misma factura.
- **Ajustes sin auditoría:** todo cambio posterior a una factura debe guardar quién, cuándo
  y por qué.
- **Migraciones:** cada fase con datos nuevos necesita migración y prueba con una copia
  real de la base.
- **Respaldo antes de migrar:** exportar el `.db` antes de instalar una versión con cambios
  de estructura.
- **Rendimiento:** las facturas grandes deben usar listas virtualizadas, no mapas dentro de
  un ScrollView.

---

## 7. Orden recomendado

1. PDF con dólares como base y modales (rápido, visible).
2. Ganancia por factura y cierre del día (ganancia y deuda de esa fecha).
3. Varios pagos con referencias para una factura.
4. Pedido → factura y pedidos parciales.
5. Estado de cuenta por persona y cierre por varias fechas.
6. Jornada con inversión, gastos y ganancia.
7. Ajustes de factura y ajustes de peso.
8. Cartera, origen del dinero y pantallas para facturas grandes.

Cada fase se entrega con pruebas, migración si aplica y un APK para probar en el teléfono.

---

## 8. Estado de implementación

Actualizado el 24/11/2026.

**Fase 1 · completa**
- PDF y recibo sin tasa, con dólares como base.
- Modales con área segura.
- Ganancia por factura.
- Cierre del día con facturado, ganancia, pagado y por cobrar.

**Fase 2 · completa**
- Varios pagos por factura, con un monto y varias referencias.
- Ajuste por descuento, con reducción de deuda o devolución.
- Estado de cuenta por persona, por texto o PDF.
- Facturar un pedido con modal de precios y cantidades entregadas.
- Pedidos parciales: se guarda la cantidad entregada y se muestra “Parcial” con el faltante.

**Fase 3 · parcial**
- Jornada con inversión, gastos operativos, ventas, cobros y ganancia. **Completa.**
- Corrección de factura dentro de 2 h. **Pendiente:** toca stock, FIFO y caja.
- Ajuste de peso/inventario. **Pendiente:** toca lotes FIFO y auditoría.

**Fase 4 · parcial**
- Cartera por rango de fechas con pagos en dólares y bolívares, y selector de días con facturas. **Completa.**
- Origen del dinero por fuente y bolsillo. **Completa e integrada** como pestaña “Resumen”
  dentro de Caja y Bolsillos.
- Cierre por fechas: total por día y suma del período. **Completa.**
- Pantallas para facturas grandes. **Parcial:** se mejoraron áreas seguras y espacio inferior;
  falta virtualizar listas y fijar totales.

**Pantallas nuevas**
- `app/jornada.tsx`
- `app/cartera.tsx`
- `app/cierres.tsx`

**Revisión final previa al APK · 24/11/2026**
- Textos con codificación rota corregidos en compras, ventas, factura, inventario y Excel.
- Submenú del drawer corregido para Jornada, Cartera, Origen del dinero y Cierre por fechas.
- Al vender, se preselecciona el estado con el que se compró el producto; se puede cambiar.
- Detalle de factura: “Precio de venta”, “Precio de compra”, “Ganancia bruta”, “Margen” y
  costo FIFO por unidad.
- Modal de precios del pedido: muestra hasta dos precios de compra con existencia.
- Ganancia del panel ahora usa el total con descuentos aplicados, igual que el resto de reportes.
- Cartera, cierre por fechas, jornada y las listas de facturas/compras filtran por fecha en SQL
  en lugar de cargar todo el historial y filtrar en memoria. La exportación a Excel consulta el
  rango elegido directamente a la base.
- Pruebas ampliadas a 55 casos (incluye navegación y formato compacto); lint y tipos sin errores.
- La cuenta de la persona muestra solo lo que corresponde a su relación: cliente, proveedor o
  ambos. La ganancia se reconoce sobre lo efectivamente cobrado.
- El estado de cuenta muestra “Deuda $X” o “Pagada”, tanto en texto como en PDF.
- El cierre por fechas permite abrir el detalle de cada día y entrar a sus facturas.
- Los totales grandes se muestran como `1,25 M` y se pueden tocar para ver el valor completo.
- Reporte completo en Excel por rango: resumen, ventas, detalle de ventas, compras, gastos, caja,
  personas, productos, ganancias por mes y gastos por mes.
- Listas grandes en bloques de 100 con “Ver más”, búsqueda en clientes/productos y reinicio al
  cambiar filtros. No se elimina ningún dato.

**Ajustes de uso · 25/11/2026**
- Los formularios se limpian al guardar. Ingresos, gastos y pedidos ofrecen “Registrar otro”
  para quedarse en la pantalla sin arrastrar los datos anteriores.
- Los archivos de ventas por cobrar y los Excel incluyen el nombre del reporte y la fecha de
  generación.
- Ganancias y Análisis explican qué es el ticket promedio y qué significa FIFO.
- Jornada y Cartera trabajan por rango de fechas, con una modal para elegir entre los días que
  tienen movimientos.
- En Catálogo y estados, los elementos desactivados quedan al final de su lista y se pueden
  activar de nuevo. También se pueden eliminar del catálogo con doble confirmación: dejan de
  aparecer, pero su historial se conserva. No se puede eliminar una categoría que todavía usan
  productos activos.
- Migración `0012_catalogo_eliminado.sql`: agrega el estado de eliminado sin borrar datos.
- Los títulos de las pantallas tienen más separación del botón del menú.

**Consolidación de pantallas · opción A · 24/11/2026**
- Se mantienen el resumen diario de Ventas y Cierre por fechas, con un enlace directo entre ambos.
- Se mantienen Análisis del negocio y Ganancias con roles separados; Análisis enlaza al reporte
  por período.
- Se mantienen Jornada, Cartera, la ficha del cliente y los tres accesos a bolsillos.
- Origen del dinero se movió a Caja y Bolsillos como pestaña “Resumen”. Se eliminó la pantalla
  independiente y su entrada del menú.
- La creación de productos y estados se hace solo con los modales existentes. Se eliminaron las
  pantallas `producto/nuevo` y `estado/nuevo`.
- Se conectaron los PDF de cuentas por cobrar y por pagar a las listas de ventas y compras.
- Se eliminaron los servicios sin uso: `pdfMermasService`, `csvService` y `clienteService`.

**Pendiente para después del APK**
- Corrección de factura dentro de 2 h (stock, FIFO y caja).
- Ajuste de peso/cantidad comprada con auditoría.
- Virtualizar listas de facturas grandes y fijar totales en pantalla.
- Configurar OTA y compilar el APK final (requiere autorización).
