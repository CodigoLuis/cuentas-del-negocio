import * as Sharing from 'expo-sharing';
import { requerirContexto } from './contextoService';
import { compartirXlsx } from './excelService';
import { listarCompras } from '../db/repositories/compraRepo';
import { listarGastosRango } from '../db/repositories/gastoRepo';
import {
  esEntrada,
  listarMovimientosFiltrados,
  obtenerBolsillos,
} from '../db/repositories/cajaRepo';
import { listarMermas } from '../db/repositories/mermaRepo';
import { listarPersonasConSaldo } from '../db/repositories/personaRepo';
import { obtenerItemsVentaReporte, obtenerFacturasVenta } from '../db/repositories/ventaRepo';
import { obtenerProductosConStock } from '../db/repositories/productoRepo';
import { nombreArchivoVisible } from '../lib/archivos';
import { etiquetaBolsillo, formatearFecha, formatearFechaHora } from '../lib/format';
import { etiquetaFormaPago } from '../lib/pagos';
import { etiquetaMovimiento } from '../lib/movimientosCaja';
import { calcularGananciaNeta } from '../lib/rentabilidad';
import { diaLocal, fechaEnRango, type RangoExportacion } from '../lib/rangoFechas';
import { crearXlsx, type CeldaXlsx, type ColumnaXlsx, type HojaXlsx } from '../lib/xlsx';

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function etiquetaMes(clave: string): string {
  const mes = Number(clave.slice(5, 7)) - 1;
  return `${MESES[mes] ?? clave} ${clave.slice(0, 4)}`;
}

/** Clave de mes (aaaa-mm) en fecha local, no en UTC. */
function claveMes(fecha: string): string {
  return diaLocal(fecha).slice(0, 7);
}

function redondear4(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 10000) / 10000;
}

interface ResumenMes {
  mes: string;
  ventas: number;
  costo: number;
  gananciaBruta: number;
  mermas: number;
  gastosOperativos: number;
  gananciaNeta: number;
  gastosPersonales: number;
}

/**
 * Genera un Excel completo del negocio para un rango de fechas.
 * Las transacciones se filtran por el rango; personas y productos son la foto
 * actual, porque no tienen una única fecha de corte.
 */
export async function exportarReporteCompletoExcel(rango: RangoExportacion): Promise<string> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Este dispositivo no permite compartir archivos.');
  }

  const contexto = await requerirContexto();
  const negocioId = contexto.negocio.id;
  const filtro = { desde: rango.desde, hasta: rango.hasta };

  const [
    ventas,
    compras,
    gastos,
    movimientos,
    personas,
    productos,
    mermasTodas,
    itemsVenta,
    bolsillos,
  ] = await Promise.all([
    obtenerFacturasVenta(negocioId, filtro),
    listarCompras(negocioId, filtro),
    listarGastosRango(negocioId, rango.desde, rango.hasta),
    listarMovimientosFiltrados(negocioId, {
      desde: rango.desde,
      hasta: rango.hasta,
      limite: 100000,
    }),
    listarPersonasConSaldo('todos', true),
    obtenerProductosConStock(true),
    listarMermas(negocioId),
    obtenerItemsVentaReporte(negocioId, filtro),
    obtenerBolsillos(negocioId),
  ]);

  const mermas = mermasTodas.filter((merma) => fechaEnRango(merma.fecha, rango));

  const totalVentas = redondear4(ventas.reduce((acc, venta) => acc + venta.total, 0));
  const cobradoVentas = redondear4(
    ventas.reduce((acc, venta) => acc + Math.max(0, venta.total - venta.saldo), 0)
  );
  const porCobrarVentas = redondear4(
    ventas.reduce((acc, venta) => acc + Math.max(0, venta.saldo), 0)
  );
  const costoVendido = redondear4(ventas.reduce((acc, venta) => acc + venta.costo, 0));
  const gananciaBruta = redondear4(totalVentas - costoVendido);

  const totalCompras = redondear4(compras.reduce((acc, compra) => acc + compra.total, 0));
  const pagadoCompras = redondear4(
    compras.reduce((acc, compra) => acc + Math.max(0, compra.total - compra.saldo), 0)
  );
  const porPagarCompras = redondear4(
    compras.reduce((acc, compra) => acc + Math.max(0, compra.saldo), 0)
  );

  const gastosOperativos = redondear4(
    gastos
      .filter((gasto) => gasto.tipo === 'operativo')
      .reduce((acc, gasto) => acc + gasto.montoUsd, 0)
  );
  const gastosPersonales = redondear4(
    gastos
      .filter((gasto) => gasto.tipo === 'personal')
      .reduce((acc, gasto) => acc + gasto.montoUsd, 0)
  );
  const totalMermas = redondear4(mermas.reduce((acc, merma) => acc + merma.costoTotalUsd, 0));
  const gananciaNeta = calcularGananciaNeta(gananciaBruta, totalMermas, gastosOperativos);

  const entradasCaja = redondear4(
    movimientos
      .filter((movimiento) => esEntrada(movimiento.tipo))
      .reduce((acc, movimiento) => acc + (Number(movimiento.montoUsdEquivalente) || 0), 0)
  );
  const salidasCaja = redondear4(
    movimientos
      .filter((movimiento) => !esEntrada(movimiento.tipo))
      .reduce((acc, movimiento) => acc + (Number(movimiento.montoUsdEquivalente) || 0), 0)
  );

  // Resumen por mes de ganancias y gastos.
  const mapaMeses = new Map<string, ResumenMes>();
  const obtenerMes = (clave: string): ResumenMes => {
    const actual = mapaMeses.get(clave) ?? {
      mes: clave,
      ventas: 0,
      costo: 0,
      gananciaBruta: 0,
      mermas: 0,
      gastosOperativos: 0,
      gananciaNeta: 0,
      gastosPersonales: 0,
    };
    mapaMeses.set(clave, actual);
    return actual;
  };

  for (const venta of ventas) {
    const mes = obtenerMes(claveMes(venta.fecha));
    mes.ventas += venta.total;
    mes.costo += venta.costo;
  }
  for (const merma of mermas) {
    obtenerMes(claveMes(merma.fecha)).mermas += merma.costoTotalUsd;
  }
  for (const gasto of gastos) {
    const mes = obtenerMes(claveMes(gasto.fecha));
    if (gasto.tipo === 'operativo') mes.gastosOperativos += gasto.montoUsd;
    else mes.gastosPersonales += gasto.montoUsd;
  }

  const meses = Array.from(mapaMeses.values())
    .map((mes) => {
      const gananciaBrutaMes = redondear4(mes.ventas - mes.costo);
      return {
        ...mes,
        ventas: redondear4(mes.ventas),
        costo: redondear4(mes.costo),
        gananciaBruta: gananciaBrutaMes,
        mermas: redondear4(mes.mermas),
        gastosOperativos: redondear4(mes.gastosOperativos),
        gastosPersonales: redondear4(mes.gastosPersonales),
        gananciaNeta: calcularGananciaNeta(gananciaBrutaMes, mes.mermas, mes.gastosOperativos),
      };
    })
    .sort((a, b) => a.mes.localeCompare(b.mes));

  // Hoja Resumen.
  const filasResumen: CeldaXlsx[][] = [
    ['Negocio', contexto.negocio.nombreComercial],
    ['RIF', contexto.negocio.rif ?? '—'],
    ['Teléfono', contexto.negocio.telefonoContacto ?? '—'],
    ['Reporte', 'Reporte completo del negocio'],
    ['Generado', formatearFechaHora(new Date().toISOString())],
    ['Rango', rango.etiqueta],
    ['Desde', rango.desde ? formatearFecha(rango.desde) : 'Sin límite'],
    ['Hasta', rango.hasta ? formatearFecha(rango.hasta) : 'Sin límite'],
    [],
    ['Ventas', { valor: totalVentas, tipo: 'moneda' }],
    ['Cobrado de ventas', { valor: cobradoVentas, tipo: 'moneda' }],
    ['Por cobrar de ventas', { valor: porCobrarVentas, tipo: 'moneda' }],
    ['Costo FIFO de lo vendido', { valor: costoVendido, tipo: 'moneda' }],
    ['Ganancia bruta', { valor: gananciaBruta, tipo: 'moneda' }],
    [],
    ['Compras', { valor: totalCompras, tipo: 'moneda' }],
    ['Pagado a proveedores', { valor: pagadoCompras, tipo: 'moneda' }],
    ['Por pagar a proveedores', { valor: porPagarCompras, tipo: 'moneda' }],
    [],
    ['Gastos operativos', { valor: gastosOperativos, tipo: 'moneda' }],
    ['Gastos personales', { valor: gastosPersonales, tipo: 'moneda' }],
    ['Mermas', { valor: totalMermas, tipo: 'moneda' }],
    ['Ganancia neta', { valor: gananciaNeta, tipo: 'moneda' }],
    [],
    ['Entradas de caja', { valor: entradasCaja, tipo: 'moneda' }],
    ['Salidas de caja', { valor: salidasCaja, tipo: 'moneda' }],
    [],
    ['Personas registradas', { valor: personas.length, tipo: 'entero' }],
    ['Productos activos', { valor: productos.length, tipo: 'entero' }],
    ['Facturas de venta', { valor: ventas.length, tipo: 'entero' }],
    ['Facturas de compra', { valor: compras.length, tipo: 'entero' }],
    [],
    ['Saldos actuales de caja', ''],
    ['Dólares', { valor: bolsillos.divisasUsd, tipo: 'moneda' }],
    ['Banco Bs', { valor: bolsillos.bancoVes, tipo: 'numero' }],
    ['Efectivo Bs', { valor: bolsillos.efectivoVes, tipo: 'numero' }],
    [],
    ['Nota', 'Reporte interno: incluye costos de compra y ganancias. No compartir con clientes.'],
  ];

  const hojaResumen: HojaXlsx = {
    nombre: 'Resumen',
    columnas: [
      { titulo: 'Concepto', ancho: 30 },
      { titulo: 'Valor', ancho: 36 },
    ],
    filas: filasResumen,
    congelarFila: false,
    autofiltro: false,
  };

  // Hoja Ventas.
  const columnasVentas: ColumnaXlsx[] = [
    { titulo: 'Documento', ancho: 16 },
    { titulo: 'Cliente', ancho: 26 },
    { titulo: 'Emisión', ancho: 12, tipo: 'centro' },
    { titulo: 'Vencimiento', ancho: 13, tipo: 'centro' },
    { titulo: 'Estado', ancho: 12, tipo: 'centro' },
    { titulo: 'Forma de pago', ancho: 18 },
    { titulo: 'Total USD', ancho: 14, tipo: 'moneda' },
    { titulo: 'Cobrado USD', ancho: 14, tipo: 'moneda' },
    { titulo: 'Saldo USD', ancho: 14, tipo: 'moneda' },
    { titulo: 'Costo FIFO USD', ancho: 14, tipo: 'moneda' },
    { titulo: 'Ganancia USD', ancho: 14, tipo: 'moneda' },
  ];

  const filasVentas: CeldaXlsx[][] = ventas.map((venta) => [
    venta.numeroFactura || `Factura #${venta.id}`,
    venta.cliente,
    formatearFecha(venta.fecha),
    venta.fechaVencimiento ? formatearFecha(venta.fechaVencimiento) : '—',
    venta.estadoVisual,
    etiquetaFormaPago(venta.metodoPago, venta.estadoVisual),
    venta.total,
    Math.max(0, venta.total - venta.saldo),
    venta.saldo,
    venta.costo,
    venta.ganancia,
  ]);

  const hojaVentas: HojaXlsx = {
    nombre: 'Ventas',
    columnas: columnasVentas,
    filas: filasVentas,
    total: [
      'TOTAL',
      '',
      '',
      '',
      '',
      '',
      totalVentas,
      cobradoVentas,
      porCobrarVentas,
      costoVendido,
      gananciaBruta,
    ],
    congelarFila: true,
    autofiltro: true,
  };

  // Hoja Detalle de ventas.
  const columnasDetalle: ColumnaXlsx[] = [
    { titulo: 'Documento', ancho: 16 },
    { titulo: 'Cliente', ancho: 24 },
    { titulo: 'Fecha', ancho: 12, tipo: 'centro' },
    { titulo: 'Producto', ancho: 26 },
    { titulo: 'Estado', ancho: 14 },
    { titulo: 'Cantidad', ancho: 11, tipo: 'cantidad' },
    { titulo: 'Unidad', ancho: 9, tipo: 'centro' },
    { titulo: 'Precio USD', ancho: 13, tipo: 'moneda' },
    { titulo: 'Costo USD', ancho: 13, tipo: 'moneda' },
    { titulo: 'Subtotal USD', ancho: 14, tipo: 'moneda' },
    { titulo: 'Ganancia USD', ancho: 14, tipo: 'moneda' },
  ];

  const filasDetalle: CeldaXlsx[][] = itemsVenta.map((item) => {
    const costoTotal = item.cantidad * item.costoUnitarioUsd;
    return [
      item.numeroFactura || `Factura #${item.facturaId}`,
      item.cliente,
      formatearFecha(item.fecha),
      item.producto,
      item.estado ?? '—',
      item.cantidad,
      item.unidad,
      item.precioUnitarioUsd,
      item.costoUnitarioUsd,
      item.subtotalUsd,
      redondear4(item.subtotalUsd - costoTotal),
    ];
  });

  const hojaDetalle: HojaXlsx = {
    nombre: 'Detalle ventas',
    columnas: columnasDetalle,
    filas: filasDetalle,
    congelarFila: true,
    autofiltro: true,
  };

  // Hoja Compras.
  const columnasCompras: ColumnaXlsx[] = [
    { titulo: 'Documento', ancho: 16 },
    { titulo: 'Proveedor', ancho: 26 },
    { titulo: 'Emisión', ancho: 12, tipo: 'centro' },
    { titulo: 'Vencimiento', ancho: 13, tipo: 'centro' },
    { titulo: 'Estado', ancho: 12, tipo: 'centro' },
    { titulo: 'Forma de pago', ancho: 18 },
    { titulo: 'Total USD', ancho: 14, tipo: 'moneda' },
    { titulo: 'Pagado USD', ancho: 14, tipo: 'moneda' },
    { titulo: 'Saldo USD', ancho: 14, tipo: 'moneda' },
  ];

  const filasCompras: CeldaXlsx[][] = compras.map((compra) => [
    compra.numeroFactura || `Compra #${compra.id}`,
    compra.proveedor,
    formatearFecha(compra.fecha),
    compra.fechaVencimiento ? formatearFecha(compra.fechaVencimiento) : '—',
    compra.estadoVisual,
    etiquetaFormaPago(compra.metodoPago, compra.estadoVisual),
    compra.total,
    Math.max(0, compra.total - compra.saldo),
    compra.saldo,
  ]);

  const hojaCompras: HojaXlsx = {
    nombre: 'Compras',
    columnas: columnasCompras,
    filas: filasCompras,
    total: ['TOTAL', '', '', '', '', '', totalCompras, pagadoCompras, porPagarCompras],
    congelarFila: true,
    autofiltro: true,
  };

  // Hoja Gastos.
  const columnasGastos: ColumnaXlsx[] = [
    { titulo: 'Tipo', ancho: 12, tipo: 'centro' },
    { titulo: 'Fecha', ancho: 12, tipo: 'centro' },
    { titulo: 'Categoría', ancho: 22 },
    { titulo: 'Moneda', ancho: 9, tipo: 'centro' },
    { titulo: 'Monto USD', ancho: 14, tipo: 'moneda' },
    { titulo: 'Monto Bs', ancho: 16, tipo: 'numero' },
    { titulo: 'Bolsillo', ancho: 14 },
    { titulo: 'Nota', ancho: 34 },
  ];

  const filasGastos: CeldaXlsx[][] = gastos.map((gasto) => [
    gasto.tipo === 'operativo' ? 'Operativo' : 'Personal',
    formatearFecha(gasto.fecha),
    gasto.categoria,
    gasto.moneda,
    gasto.montoUsd,
    gasto.montoBs,
    etiquetaBolsillo(gasto.ubicacionCaja),
    gasto.nota ?? '',
  ]);

  const hojaGastos: HojaXlsx = {
    nombre: 'Gastos',
    columnas: columnasGastos,
    filas: filasGastos,
    total: ['TOTAL', '', '', '', gastosOperativos + gastosPersonales, '', '', ''],
    congelarFila: true,
    autofiltro: true,
  };

  // Hoja Caja / ingresos y egresos.
  const columnasCaja: ColumnaXlsx[] = [
    { titulo: 'Fecha', ancho: 17, tipo: 'centro' },
    { titulo: 'Tipo', ancho: 10, tipo: 'centro' },
    { titulo: 'Movimiento', ancho: 28 },
    { titulo: 'Bolsillo', ancho: 14 },
    { titulo: 'Moneda', ancho: 9, tipo: 'centro' },
    { titulo: 'Monto', ancho: 14, tipo: 'numero' },
    { titulo: 'Equivalente USD', ancho: 15, tipo: 'moneda' },
    { titulo: 'Nota', ancho: 34 },
  ];

  const filasCaja: CeldaXlsx[][] = movimientos.map((movimiento) => [
    formatearFechaHora(movimiento.fecha),
    esEntrada(movimiento.tipo) ? 'Entrada' : 'Salida',
    etiquetaMovimiento(movimiento),
    etiquetaBolsillo(movimiento.ubicacion),
    movimiento.moneda,
    Number(movimiento.monto) || 0,
    Number(movimiento.montoUsdEquivalente) || 0,
    movimiento.nota ?? '',
  ]);

  const hojaCaja: HojaXlsx = {
    nombre: 'Ingresos y caja',
    columnas: columnasCaja,
    filas: filasCaja,
    total: ['NETO', '', '', '', '', '', entradasCaja - salidasCaja, ''],
    congelarFila: true,
    autofiltro: true,
  };

  // Hoja Personas.
  const columnasPersonas: ColumnaXlsx[] = [
    { titulo: 'ID', ancho: 7, tipo: 'entero' },
    { titulo: 'Nombre', ancho: 26 },
    { titulo: 'Relación', ancho: 18 },
    { titulo: 'Documento', ancho: 16 },
    { titulo: 'Teléfono', ancho: 16 },
    { titulo: 'Email', ancho: 24 },
    { titulo: 'Dirección', ancho: 30 },
    { titulo: 'Cliente', ancho: 9, tipo: 'centro' },
    { titulo: 'Proveedor', ancho: 10, tipo: 'centro' },
    { titulo: 'Dueño', ancho: 8, tipo: 'centro' },
    { titulo: 'Activo', ancho: 8, tipo: 'centro' },
    { titulo: 'Por cobrar', ancho: 14, tipo: 'moneda' },
    { titulo: 'Por pagar', ancho: 14, tipo: 'moneda' },
    { titulo: 'Facturas', ancho: 10, tipo: 'entero' },
    { titulo: 'Ventas pagadas', ancho: 13, tipo: 'entero' },
    { titulo: 'Ventas pendientes', ancho: 14, tipo: 'entero' },
    { titulo: 'Compras pagadas', ancho: 14, tipo: 'entero' },
    { titulo: 'Compras pendientes', ancho: 15, tipo: 'entero' },
    { titulo: 'Registrado', ancho: 12, tipo: 'centro' },
  ];

  const filasPersonas: CeldaXlsx[][] = personas.map((persona) => [
    persona.id,
    persona.nombre,
    persona.esDueno
      ? 'Dueño'
      : persona.esCliente && persona.esProveedor
        ? 'Cliente y proveedor'
        : persona.esCliente
          ? 'Cliente'
          : persona.esProveedor
            ? 'Proveedor'
            : 'Sin relación',
    persona.documentoId ?? '',
    persona.telefono ?? '',
    persona.email ?? '',
    persona.direccion ?? '',
    persona.esCliente ? 'Sí' : 'No',
    persona.esProveedor ? 'Sí' : 'No',
    persona.esDueno ? 'Sí' : 'No',
    persona.activo ? 'Sí' : 'No',
    persona.saldoPorCobrar,
    persona.saldoPorPagar,
    persona.cantidadFacturas,
    persona.ventasPagadas,
    persona.ventasPendientes,
    persona.comprasPagadas,
    persona.comprasPendientes,
    formatearFecha(persona.creadoEn),
  ]);

  const hojaPersonas: HojaXlsx = {
    nombre: 'Personas',
    columnas: columnasPersonas,
    filas: filasPersonas,
    congelarFila: true,
    autofiltro: true,
  };

  // Hoja Productos.
  const columnasProductos: ColumnaXlsx[] = [
    { titulo: 'ID', ancho: 7, tipo: 'entero' },
    { titulo: 'Producto', ancho: 28 },
    { titulo: 'Categoría', ancho: 18 },
    { titulo: 'Unidad', ancho: 9, tipo: 'centro' },
    { titulo: 'Stock', ancho: 12, tipo: 'cantidad' },
    { titulo: 'Precio 1', ancho: 13, tipo: 'moneda' },
    { titulo: 'Precio 2', ancho: 13, tipo: 'moneda' },
    { titulo: 'Precio 3', ancho: 13, tipo: 'moneda' },
    { titulo: 'Activo', ancho: 8, tipo: 'centro' },
    { titulo: 'Creado', ancho: 12, tipo: 'centro' },
  ];

  const filasProductos: CeldaXlsx[][] = productos.map((producto) => [
    producto.id,
    producto.nombre,
    producto.categoria ?? '',
    producto.unidadDefault ?? 'unidad',
    producto.stock,
    producto.preciosCompraUsd[0] ?? null,
    producto.preciosCompraUsd[1] ?? null,
    producto.preciosCompraUsd[2] ?? null,
    producto.activo ? 'Sí' : 'No',
    formatearFecha(producto.creadoEn),
  ]);

  const hojaProductos: HojaXlsx = {
    nombre: 'Productos',
    columnas: columnasProductos,
    filas: filasProductos,
    congelarFila: true,
    autofiltro: true,
  };

  // Hoja Ganancias por mes.
  const columnasGanancias: ColumnaXlsx[] = [
    { titulo: 'Mes', ancho: 12, tipo: 'centro' },
    { titulo: 'Ventas USD', ancho: 14, tipo: 'moneda' },
    { titulo: 'Costo FIFO USD', ancho: 14, tipo: 'moneda' },
    { titulo: 'Ganancia bruta USD', ancho: 16, tipo: 'moneda' },
    { titulo: 'Mermas USD', ancho: 14, tipo: 'moneda' },
    { titulo: 'Gastos operativos USD', ancho: 18, tipo: 'moneda' },
    { titulo: 'Ganancia neta USD', ancho: 16, tipo: 'moneda' },
  ];

  const filasGanancias: CeldaXlsx[][] = meses.map((mes) => [
    etiquetaMes(mes.mes),
    mes.ventas,
    mes.costo,
    mes.gananciaBruta,
    mes.mermas,
    mes.gastosOperativos,
    mes.gananciaNeta,
  ]);

  const hojaGanancias: HojaXlsx = {
    nombre: 'Ganancias por mes',
    columnas: columnasGanancias,
    filas: filasGanancias,
    total: [
      'TOTAL',
      totalVentas,
      costoVendido,
      gananciaBruta,
      totalMermas,
      gastosOperativos,
      gananciaNeta,
    ],
    congelarFila: true,
    autofiltro: true,
  };

  // Hoja Gastos por mes.
  const columnasGastosMes: ColumnaXlsx[] = [
    { titulo: 'Mes', ancho: 12, tipo: 'centro' },
    { titulo: 'Operativos USD', ancho: 16, tipo: 'moneda' },
    { titulo: 'Personales USD', ancho: 16, tipo: 'moneda' },
    { titulo: 'Total USD', ancho: 14, tipo: 'moneda' },
  ];

  const filasGastosMes: CeldaXlsx[][] = meses.map((mes) => [
    etiquetaMes(mes.mes),
    mes.gastosOperativos,
    mes.gastosPersonales,
    redondear4(mes.gastosOperativos + mes.gastosPersonales),
  ]);

  const hojaGastosMes: HojaXlsx = {
    nombre: 'Gastos por mes',
    columnas: columnasGastosMes,
    filas: filasGastosMes,
    total: [
      'TOTAL',
      gastosOperativos,
      gastosPersonales,
      redondear4(gastosOperativos + gastosPersonales),
    ],
    congelarFila: true,
    autofiltro: true,
  };

  const base64 = crearXlsx({
    titulo: 'Reporte completo del negocio',
    hojas: [
      hojaResumen,
      hojaVentas,
      hojaDetalle,
      hojaCompras,
      hojaGastos,
      hojaCaja,
      hojaPersonas,
      hojaProductos,
      hojaGanancias,
      hojaGastosMes,
    ],
  });

  const sufijo = rango.desde && rango.hasta ? `${rango.desde} a ${rango.hasta}` : rango.etiqueta;
  const nombre = nombreArchivoVisible(
    `reporte completo (${contexto.negocio.nombreComercial}) (${sufijo}).xlsx`
  );

  return compartirXlsx(base64, nombre, 'Compartir reporte completo');
}
