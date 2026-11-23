# Checklist de pruebas en el teléfono

APK de referencia: Fase 2 (23/11/2026).
Marcá cada punto cuando lo pruebes. Si algo falla, anotá el número y la pantalla.

## Antes de instalar

- [ ] Exportar un respaldo `.db` desde la app actual (Configuración → Respaldo).
- [ ] Guardar el respaldo fuera del teléfono o en una carpeta segura.
- [ ] Instalar el APK nuevo sobre la app existente (misma firma; no debería borrar datos).
- [ ] Abrir la app y confirmar que NO pide configuración inicial de nuevo.
- [ ] Revisar que sigan los clientes, productos, facturas y tasas de antes.

## Icono y visuales

- [ ] El icono del launcher muestra el camión azul con frutas sobre fondo naranja.
- [ ] Si sigue el icono viejo: reiniciar el teléfono. Si persiste, desinstalar e instalar (solo después del respaldo).
- [ ] Los selectores de cliente/producto/estado no quedan tapados por la barra del sistema.
- [ ] Los botones de los modales de pago y ajuste quedan por encima de la barra del sistema.

## Datos de cliente y proveedor

- [ ] Nueva venta → Cliente: cada opción muestra cédula/RIF y teléfono debajo del nombre.
- [ ] Al seleccionar, el campo muestra el nombre y los datos debajo.
- [ ] Buscar en el selector por cédula o teléfono filtra correctamente.
- [ ] Nueva compra → Proveedor: mismo comportamiento.
- [ ] Pedido → Cliente: mismo comportamiento.
- [ ] La confirmación de venta/compra muestra “Cédula / Teléfono”.

## Ganancia por factura

- [ ] Abrir una factura de venta nueva (con costo FIFO registrado).
- [ ] La tarjeta “Ganancia de esta factura” muestra costo, ganancia y margen.
- [ ] Verificar el cálculo con un producto de costo conocido.
- [ ] La lista de facturas muestra la línea “Ganancia” en cada tarjeta.
- [ ] Una factura vieja sin costo muestra “no se puede calcular”, no una ganancia falsa.
- [ ] Una factura a crédito muestra “Ganancia devengada” y el saldo pendiente.

## Cierre del día

- [ ] Facturas → Filtros → Período → **Un día** → elegir una fecha con ventas.
- [ ] Aparece la tarjeta “Cierre del día” con facturado, ganancia, pagado y por cobrar.
- [ ] “Facturado” coincide con la suma de las facturas de ese día.
- [ ] “Ganancia” coincide con la suma de ganancias de esas facturas.
- [ ] “Por cobrar” coincide con la suma de saldos de esas facturas.
- [ ] “Pagado” coincide con lo ya pagado de esas facturas.
- [ ] Probar un día con facturas fiadas y otro con todo pagado.
- [ ] El mismo filtro “Un día” funciona en compras, gastos, mermas y pedidos.

## PDF y recibo

- [ ] Compartir el PDF de una venta a crédito sin pagos:
  - [ ] No aparece “Tasa aplicada”.
  - [ ] No aparece la columna “Tasa Bs/USD”.
  - [ ] Solo se muestran totales en dólares; no hay total en bolívares.
- [ ] Compartir el PDF de una venta pagada en bolívares:
  - [ ] Se ven los montos en Bs de los pagos.
  - [ ] No se publica la tasa.
- [ ] El PDF muestra 4 decimales en precios y montos.
- [ ] El PDF muestra el monto “Pagado” real (no $0 cuando se pagó completo).
- [ ] El recibo simple no muestra la tasa.
- [ ] El recibo simple de una compra termina con “¡Gracias por su apoyo!”.
- [ ] La pantalla interna de la factura sigue mostrando la tasa y el total en Bs.

## Varios pagos por factura

- [ ] Abrir una factura de venta fiada con saldo.
- [ ] Tocar “Registrar varios pagos”.
- [ ] Elegir fecha y tasa del día; leer el aviso de que todo el lote usa esa tasa.
- [ ] Agregar 2 o 3 pagos con métodos distintos y sus referencias.
- [ ] El resumen muestra total USD, total Bs y lo que quedaría pendiente.
- [ ] Guardar y verificar:
  - [ ] Se crearon todos los abonos.
  - [ ] Cada uno muestra “Pago cargado en lote”.
  - [ ] El saldo bajó por la suma de todos.
  - [ ] La caja registró un ingreso por cada pago.
  - [ ] Si se completó el saldo, la factura quedó pagada.
- [ ] Probar una referencia repetida: debe rechazarla.
- [ ] Probar una suma mayor al saldo: debe rechazarla.
- [ ] Probar un pago de otro día: cargar otro lote con otra tasa.
- [ ] Verificar que el pago individual (“Registrar un abono”) sigue funcionando.

## Ajuste por descuento

- [ ] Abrir una factura de venta fiada con saldo.
- [ ] Tocar “Ajustar factura”.
- [ ] Escribir un descuento y un motivo; ver el nuevo total y el nuevo saldo.
- [ ] Aplicar y verificar:
  - [ ] El total de la factura bajó.
  - [ ] El saldo bajó por el descuento.
  - [ ] La ganancia de la factura bajó.
  - [ ] Aparece “Ajustes aplicados” con monto, fecha y motivo.
- [ ] Abrir el PDF: debe mostrar subtotal, descuento y total; sin tasa.
- [ ] Probar en una factura ya pagada:
  - [ ] El modal avisa que hay sobrepago.
  - [ ] Elegir “Efectivo USD” o “Efectivo Bs” y aplicar.
  - [ ] La caja registra un egreso por la devolución.
  - [ ] La factura queda pagada.
- [ ] Probar “No devolver” en una factura pagada: la factura queda pagada y no se crea saldo a favor.

## Estado de cuenta por persona

- [ ] Abrir un cliente con varias facturas.
- [ ] Tocar “Compartir estado de cuenta”.
- [ ] Se seleccionan por defecto las pendientes.
- [ ] Probar “Seleccionar todas” y “Quitar todas”.
- [ ] El resumen cambia con la selección.
- [ ] Compartir texto: debe incluir facturas, total, pagado y saldo.
- [ ] Compartir PDF: debe verse ordenado y sin tasa.
- [ ] Deseleccionar una factura y confirmar que no aparece.

## Facturar un pedido

- [ ] Crear un pedido con cliente, productos, cantidades y precios estimados.
- [ ] En la lista de pedidos, tocar “Facturar pedido”.
- [ ] La venta abre con el cliente y las líneas ya cargadas.
- [ ] Ajustar cantidades o precios si hace falta.
- [ ] Emitir la factura.
- [ ] Verificar:
  - [ ] La factura se crea correctamente.
  - [ ] El pedido queda como “Entregado”.
  - [ ] Aparece “Ver factura” y abre la factura correcta.
  - [ ] El stock y la caja se movieron como una venta normal.
- [ ] Si se cancela la venta, el pedido sigue pendiente.

## Regresión del negocio

- [ ] Registrar una venta de contado en dólares: caja, stock y PDF correctos.
- [ ] Registrar una venta a crédito: saldo correcto.
- [ ] Registrar un abono individual: saldo y caja correctos.
- [ ] Registrar una compra: stock, costo FIFO y deuda correctos.
- [ ] Registrar un gasto: caja y reporte correctos.
- [ ] Registrar una merma: stock correcto.
- [ ] Anular una venta: stock, caja y abonos revertidos.
- [ ] Exportar facturas a Excel: montos con 4 decimales.
- [ ] Exportar un respaldo `.db` y confirmar que pesa y se comparte.
- [ ] Abrir el respaldo en la app (si se prueba, hacerlo con una copia).

## Limitaciones conocidas de esta entrega

- Los pedidos parciales (entregar 8 de 10 y dejar faltante) **no** están implementados todavía.
- El ajuste por descuento aplica a ventas; las compras tienen su ajuste de peso pendiente.
- El estado de cuenta mezcla ventas y compras si se seleccionan ambas; para un cliente conviene dejar solo ventas.
- La devolución en bolívares usa la tasa de la factura.
