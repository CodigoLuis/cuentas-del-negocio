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
3. **Cobros y ajustes**: cobro bancario global con muchas referencias, ajustes de precio
   después de facturar y correcciones de peso/inventario.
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

**Lo que pide:** ver “toda la factura del lunes”, es decir, el total del día.

**Propuesta:**
- Nuevo filtro “Día” con selector de fecha en facturas y compras.
- Tarjeta de cierre del día: número de facturas, total vendido, cobrado, fiado, ganancia,
  compras y gastos del día.
- Acceso directo desde el panel.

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

Hay dos interpretaciones:

- **A. Reporte semanal:** ver las ventas de lunes a domingo y el acumulado.
- **B. Factura consolidada:** emitir una sola factura por cliente con todas las ventas de
  la semana.

**Propuesta:**
- Implementar primero el reporte semanal (rápido y sin riesgo).
- Si confirma la opción B, agregar “Factura consolidada” que agrupa facturas de un cliente
  en un rango y genera un documento nuevo, dejando las originales intactas.

**Esfuerzo:** reporte 1 día; factura consolidada 4–6 días.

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

### 7. Cobro bancario global con muchas referencias

**Lo que pide:** los clientes le pagan a la cuenta del usuario; a veces son cientos de
transferencias. Él suma todo y lo registra como una sola transferencia, pero quiere poder
guardar las referencias. A veces registra el mismo día y a veces días después.

**Riesgo actual:** un abono global sin detalle impide saber qué cliente pagó y puede
duplicar o perder pagos.

**Propuesta:**
- Nuevo “Cobro global”:
  - cabecera: fecha del depósito, fecha de registro, bolsillo, tasa y nota;
  - detalle: N referencias con monto, banco y fecha;
  - total de referencias vs monto del depósito (control de diferencias).
- Reparto del cobro entre facturas:
  - automático por factura más antigua, o
  - manual por persona/factura.
- Cada factura recibe su abono normal, pero todos quedan agrupados por el mismo cobro
  global para poder auditar.
- Soporte para registrar hoy un pago de la semana pasada y para dejar un saldo a favor si
  sobra dinero.
- Pantalla de conciliación: cobrado, aplicado, sobrante y facturas que siguen pendientes.

**Datos nuevos:** `cobro_global`, `cobro_global_referencia`, `abono.cobro_global_id`.

**Esfuerzo:** 8–12 días. Es el cambio más grande y el que más tiempo le ahorra al cliente.

---

### 8. PDF y recibo sin el precio del dólar

**Lo que pide:** que el cliente no vea la tasa registrada para que no pague después con
una tasa vieja.

**Propuesta:**
- Quitar del PDF la línea “Tasa aplicada” y la columna “Tasa Bs/USD” de los abonos.
- Quitar del recibo simple la línea de tasa.
- Decidir si el PDF muestra:
  - **solo dólares** (recomendado para el cliente),
  - solo bolívares, o
  - ambos importes pero con la nota “el pago en bolívares se calcula a la tasa del día de
    pago”.
- La vista interna de la app sigue mostrando la tasa y los bolívares.

**Esfuerzo:** 0,5 día.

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

### 10. Pérdida o ajuste después de facturar

**Lo que pide:** de 100 kg, 15 salieron dañados; a veces baja el precio del saco o hace un
arreglo con el cliente.

**Propuesta:**
- Nuevo “Ajuste de factura” con tipos:
  - **descuento comercial** (baja el total, no mueve inventario),
  - **pérdida reconocida** (informativa, para saber qué pasó),
  - **devolución** (si vuelve mercancía buena, sube stock; si está dañada, no sube).
- Se puede registrar al emitir o después, desde el detalle de la factura.
- Si la factura ya estaba pagada, el ajuste genera saldo a favor o nota de crédito.
- La ganancia de la factura se recalcula con el descuento.
- Informe de ajustes por fecha y motivo.

**Esfuerzo:** 5–7 días.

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

### 15. Facturas globales por varias fechas

**Lo que pide:** ver por día y la suma de los días que marque, y cuánto falta por cobrar
del día 7.

**Propuesta:**
- Pantalla “Cierre por fechas”:
  - seleccionar varios días,
  - total por día,
  - gran total,
  - cobrado, fiado y pendiente por día,
  - detalle de facturas y personas.
- Si “factura global” significa un documento consolidado, se agrega la generación de ese
  PDF después del reporte.

**Esfuerzo:** 3–4 días (reporte); 2–3 días más si incluye documento consolidado.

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

### Fase 1 · Rápida y de alto impacto (5–7 días)

| Punto | Entrega |
|---|---|
| 8 | PDF y recibo sin tasa |
| 13 | Componente único de modales con área segura |
| 1 | Ganancia por factura en el detalle |
| 2 | Filtro y cierre del día |

Resultado: el cliente ve ganancia y cierre diario, y los documentos dejan de exponer la
tasa.

### Fase 2 · Operación semanal (8–12 días)

| Punto | Entrega |
|---|---|
| 5 | Pedido → factura |
| 6 | Pedidos parciales y faltantes |
| 9 y 11 | Jornada compra/venta con inversión y ganancia |
| 15 | Cierre por varias fechas |

Resultado: el flujo viernes-pedido, domingo-compra, lunes-venta queda cubierto.

### Fase 3 · Cobros y ajustes (15–20 días)

| Punto | Entrega |
|---|---|
| 7 | Cobro global con referencias y conciliación |
| 10 | Ajustes de factura y nota de crédito |
| 14 | Ajustes de peso/inventario con auditoría |
| 12 | Cartera por fecha |
| 3 | Origen del dinero |

Resultado: se resuelve el registro de cientos de pagos y las diferencias de precio/peso.

### Fase 4 · Escalabilidad visual (3–5 días)

| Punto | Entrega |
|---|---|
| 16 | Facturas grandes y navegación inferior |
| — | Repaso de accesibilidad, textos y pruebas |

---

## 4. Decisiones que necesitamos confirmar

1. **“Factura global”**: ¿es un reporte de todas las facturas de un día o una sola factura
   consolidada para el cliente?
2. **Ganancia**: ¿la quiere ver al momento de vender (devengada) o cuando cobra
   (cobrada)? Se pueden mostrar las dos.
3. **PDF**: ¿mostramos solo dólares, solo bolívares, o ambos sin la tasa?
4. **Ajuste después de pagada**: ¿saldo a favor para la próxima compra, devolución en
   efectivo o nota de crédito?
5. **Cobro global**: ¿reparto automático a las facturas más antiguas o manual?
6. **Pedidos**: ¿deben reservar stock al crearse?
7. **Uso**: ¿la app la usa solo el dueño o también trabajadores? (define permisos y
   auditoría).
8. **Factura fiscal**: ¿los documentos son comprobantes internos o necesitan formato
   fiscal?

---

## 5. Riesgos y cuidados

- **Doble conteo de la compra:** la inversión y el costo de lo vendido son cosas distintas;
  el reporte debe explicarlo.
- **Pagos duplicados:** el cobro global debe impedir aplicar dos veces la misma referencia.
- **Ajustes sin auditoría:** todo cambio posterior a una factura debe guardar quién, cuándo
  y por qué.
- **Migraciones:** cada fase con datos nuevos necesita migración y prueba con una copia
  real de la base.
- **Respaldo antes de migrar:** exportar el `.db` antes de instalar una versión con cambios
  de estructura.
- **Rendimiento:** las facturas grandes deben usar listas virtualizadas, no mapas dentro de
  un ScrollView.

---

## 6. Orden recomendado

1. PDF sin tasa y modales (rápido, visible).
2. Ganancia por factura y cierre del día.
3. Pedido → factura y pedidos parciales.
4. Jornada con inversión y ganancia.
5. Cobro global con referencias.
6. Ajustes de factura, peso y cartera.
7. Origen del dinero y reportes multi-fecha.
8. Pantallas para facturas grandes.

Cada fase se entrega con pruebas, migración si aplica y un APK para probar en el teléfono.
