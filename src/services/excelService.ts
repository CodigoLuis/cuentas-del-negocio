import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { CompraListado } from '../db/repositories/compraRepo';
import type { FacturaVentaListado } from '../db/repositories/ventaRepo';
import type { MermaListado } from '../db/repositories/mermaRepo';
import { nombreArchivoVisible } from '../lib/archivos';
import { formatearFecha, formatearFechaHora, parsearFechaInput } from '../lib/format';
import { etiquetaFormaPago } from '../lib/pagos';
import type { RangoExportacion } from '../lib/rangoFechas';
import { crearXlsx, type CeldaXlsx, type ColumnaXlsx, type HojaXlsx } from '../lib/xlsx';
import type { ContextoNegocio } from './contextoService';

const ETIQUETA_ESTADO: Record<string, string> = {
  pendiente: 'Pendiente',
  pagada: 'Pagada',
  vencida: 'Vencida',
  anulada: 'Anulada',
};

function formatearDia(valor?: string | null): string {
  if (!valor) return '—';
  return formatearFecha(valor.length === 10 ? parsearFechaInput(valor) : valor);
}

function sufijoRango(rango?: RangoExportacion): string {
  if (!rango || (!rango.desde && !rango.hasta)) return 'todo';
  if (rango.desde && rango.hasta) return `${rango.desde} a ${rango.hasta}`;
  return rango.desde ?? rango.hasta ?? 'todo';
}

/**
 * Escribe el libro en la caché y lo comparte con el diálogo del sistema.
 */
export async function compartirXlsx(
  base64: string,
  nombre: string,
  tituloDialogo: string
): Promise<string> {
  const archivo = new File(Paths.cache, nombre);

  if (archivo.exists) {
    await archivo.delete();
  }
  await archivo.write(base64, { encoding: 'base64' });

  await Sharing.shareAsync(archivo.uri, {
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    dialogTitle: tituloDialogo,
    UTI: 'com.microsoft.excel.xlsx',
  });

  return archivo.uri;
}

/**
 * Genera un archivo Excel real (`.xlsx`) con el listado de facturas y un
 * resumen del negocio, y lo comparte con el diálogo del sistema.
 */
export async function exportarFacturasExcel(
  facturas: FacturaVentaListado[],
  contexto: ContextoNegocio,
  rango?: RangoExportacion
): Promise<string> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Este dispositivo no permite compartir archivos.');
  }

  const totalUsd = facturas.reduce((acc, factura) => acc + factura.total, 0);
  const totalSaldo = facturas.reduce((acc, factura) => acc + Math.max(0, factura.saldo), 0);
  const totalAbonado = facturas.reduce(
    (acc, factura) => acc + Math.max(0, factura.total - factura.saldo),
    0
  );
  const totalBs = facturas.reduce((acc, factura) => {
    const tasa = Number(factura.tasaBsUsd) || 0;
    return acc + (tasa > 0 ? factura.total * tasa : 0);
  }, 0);

  const pendientes = facturas.filter((factura) => factura.estadoVisual === 'pendiente').length;
  const vencidas = facturas.filter((factura) => factura.estadoVisual === 'vencida').length;
  const pagadas = facturas.filter((factura) => factura.estadoVisual === 'pagada').length;

  const fechas = facturas
    .map((factura) => factura.fecha)
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));
  const desde = fechas[0];
  const hasta = fechas[fechas.length - 1];

  const resumen: CeldaXlsx[][] = [
    ['Negocio', contexto.negocio.nombreComercial],
    ['RIF', contexto.negocio.rif ?? '—'],
    ['Teléfono', contexto.negocio.telefonoContacto ?? '—'],
    ['Reporte', 'Facturas de venta'],
    ['Generado', formatearFechaHora(new Date().toISOString())],
    ['Rango', rango?.etiqueta ?? 'Todo el historial'],
    ['Desde', formatearDia(rango?.desde ?? desde)],
    ['Hasta', formatearDia(rango?.hasta ?? hasta)],
    [],
    ['Facturas registradas', { valor: facturas.length, tipo: 'entero' }],
    ['Pendientes', { valor: pendientes, tipo: 'entero' }],
    ['Vencidas', { valor: vencidas, tipo: 'entero' }],
    ['Pagadas', { valor: pagadas, tipo: 'entero' }],
    [],
    ['Total facturado USD', { valor: totalUsd, tipo: 'moneda' }],
    ['Total abonado USD', { valor: totalAbonado, tipo: 'moneda' }],
    ['Total pendiente USD', { valor: totalSaldo, tipo: 'moneda' }],
    ['Total facturado Bs', { valor: totalBs, tipo: 'moneda' }],
  ];

  const columnas: ColumnaXlsx[] = [
    { titulo: 'Documento', ancho: 16 },
    { titulo: 'Cliente', ancho: 26 },
    { titulo: 'Emisión', ancho: 12, tipo: 'centro' },
    { titulo: 'Vencimiento', ancho: 13, tipo: 'centro' },
    { titulo: 'Estado', ancho: 12, tipo: 'centro' },
    { titulo: 'Forma de pago', ancho: 18 },
    { titulo: 'Total USD', ancho: 14, tipo: 'moneda' },
    { titulo: 'Abonado USD', ancho: 14, tipo: 'moneda' },
    { titulo: 'Saldo USD', ancho: 14, tipo: 'moneda' },
    { titulo: 'Tasa Bs/USD', ancho: 12, tipo: 'numero' },
    { titulo: 'Total Bs', ancho: 16, tipo: 'moneda' },
  ];

  const filas: CeldaXlsx[][] = facturas.map((factura) => {
    const tasa = Number(factura.tasaBsUsd) || 0;
    return [
      factura.numeroFactura || `Factura #${factura.id}`,
      factura.cliente,
      formatearFecha(factura.fecha),
      factura.fechaVencimiento ? formatearFecha(factura.fechaVencimiento) : '—',
      ETIQUETA_ESTADO[factura.estadoVisual] ?? factura.estadoVisual,
      etiquetaFormaPago(factura.metodoPago, factura.estadoVisual),
      factura.total,
      Math.max(0, factura.total - factura.saldo),
      factura.saldo,
      tasa > 0 ? tasa : null,
      tasa > 0 ? factura.total * tasa : null,
    ];
  });

  const total: CeldaXlsx[] = [
    'TOTAL',
    '',
    '',
    '',
    '',
    '',
    totalUsd,
    totalAbonado,
    totalSaldo,
    null,
    totalBs,
  ];

  const hojaResumen: HojaXlsx = {
    nombre: 'Resumen',
    columnas: [
      { titulo: 'Concepto', ancho: 30 },
      { titulo: 'Valor', ancho: 24 },
    ],
    filas: resumen,
    congelarFila: false,
    autofiltro: false,
  };

  const hojaFacturas: HojaXlsx = {
    nombre: 'Facturas',
    columnas,
    filas,
    total,
    congelarFila: true,
    autofiltro: true,
  };

  const base64 = crearXlsx({
    titulo: 'Facturas de venta',
    hojas: [hojaResumen, hojaFacturas],
  });

  const nombre = nombreArchivoVisible(
    `facturas ventas (${contexto.negocio.nombreComercial}) (${sufijoRango(rango)}) (${formatearFecha(
      new Date().toISOString()
    ).replace(/\//g, '-')}).xlsx`
  );

  return compartirXlsx(base64, nombre, 'Compartir Excel');
}

/**
 * Genera un archivo Excel real (`.xlsx`) con el listado de compras y un
 * resumen del negocio, y lo comparte con el diálogo del sistema.
 */
export async function exportarComprasExcel(
  compras: CompraListado[],
  contexto: ContextoNegocio,
  rango?: RangoExportacion
): Promise<string> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Este dispositivo no permite compartir archivos.');
  }

  const totalUsd = compras.reduce((acc, compra) => acc + compra.total, 0);
  const totalSaldo = compras.reduce((acc, compra) => acc + Math.max(0, compra.saldo), 0);
  const totalPagado = compras.reduce(
    (acc, compra) => acc + Math.max(0, compra.total - compra.saldo),
    0
  );
  const totalBs = compras.reduce((acc, compra) => {
    const tasa = Number(compra.tasaBsUsd) || 0;
    return acc + (tasa > 0 ? compra.total * tasa : 0);
  }, 0);

  const pendientes = compras.filter((compra) => compra.estadoVisual === 'pendiente').length;
  const vencidas = compras.filter((compra) => compra.estadoVisual === 'vencida').length;
  const pagadas = compras.filter((compra) => compra.estadoVisual === 'pagada').length;

  const fechas = compras
    .map((compra) => compra.fecha)
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));
  const desde = fechas[0];
  const hasta = fechas[fechas.length - 1];

  const resumen: CeldaXlsx[][] = [
    ['Negocio', contexto.negocio.nombreComercial],
    ['RIF', contexto.negocio.rif ?? '—'],
    ['Teléfono', contexto.negocio.telefonoContacto ?? '—'],
    ['Reporte', 'Compras'],
    ['Generado', formatearFechaHora(new Date().toISOString())],
    ['Rango', rango?.etiqueta ?? 'Todo el historial'],
    ['Desde', formatearDia(rango?.desde ?? desde)],
    ['Hasta', formatearDia(rango?.hasta ?? hasta)],
    [],
    ['Compras registradas', { valor: compras.length, tipo: 'entero' }],
    ['Pendientes', { valor: pendientes, tipo: 'entero' }],
    ['Vencidas', { valor: vencidas, tipo: 'entero' }],
    ['Pagadas', { valor: pagadas, tipo: 'entero' }],
    [],
    ['Total comprado USD', { valor: totalUsd, tipo: 'moneda' }],
    ['Total pagado USD', { valor: totalPagado, tipo: 'moneda' }],
    ['Total por pagar USD', { valor: totalSaldo, tipo: 'moneda' }],
    ['Total comprado Bs', { valor: totalBs, tipo: 'moneda' }],
  ];

  const columnas: ColumnaXlsx[] = [
    { titulo: 'Documento', ancho: 16 },
    { titulo: 'Proveedor', ancho: 26 },
    { titulo: 'Emisión', ancho: 12, tipo: 'centro' },
    { titulo: 'Vencimiento', ancho: 13, tipo: 'centro' },
    { titulo: 'Estado', ancho: 12, tipo: 'centro' },
    { titulo: 'Forma de pago', ancho: 18 },
    { titulo: 'Total USD', ancho: 14, tipo: 'moneda' },
    { titulo: 'Pagado USD', ancho: 14, tipo: 'moneda' },
    { titulo: 'Saldo USD', ancho: 14, tipo: 'moneda' },
    { titulo: 'Tasa Bs/USD', ancho: 12, tipo: 'numero' },
    { titulo: 'Total Bs', ancho: 16, tipo: 'moneda' },
  ];

  const filas: CeldaXlsx[][] = compras.map((compra) => {
    const tasa = Number(compra.tasaBsUsd) || 0;
    return [
      compra.numeroFactura || `Compra #${compra.id}`,
      compra.proveedor,
      formatearFecha(compra.fecha),
      compra.fechaVencimiento ? formatearFecha(compra.fechaVencimiento) : '—',
      ETIQUETA_ESTADO[compra.estadoVisual] ?? compra.estadoVisual,
      etiquetaFormaPago(compra.metodoPago, compra.estadoVisual),
      compra.total,
      Math.max(0, compra.total - compra.saldo),
      compra.saldo,
      tasa > 0 ? tasa : null,
      tasa > 0 ? compra.total * tasa : null,
    ];
  });

  const total: CeldaXlsx[] = [
    'TOTAL',
    '',
    '',
    '',
    '',
    '',
    totalUsd,
    totalPagado,
    totalSaldo,
    null,
    totalBs,
  ];

  const hojaResumen: HojaXlsx = {
    nombre: 'Resumen',
    columnas: [
      { titulo: 'Concepto', ancho: 30 },
      { titulo: 'Valor', ancho: 24 },
    ],
    filas: resumen,
    congelarFila: false,
    autofiltro: false,
  };

  const hojaCompras: HojaXlsx = {
    nombre: 'Compras',
    columnas,
    filas,
    total,
    congelarFila: true,
    autofiltro: true,
  };

  const base64 = crearXlsx({
    titulo: 'Compras',
    hojas: [hojaResumen, hojaCompras],
  });

  const nombre = nombreArchivoVisible(
    `facturas compras (${contexto.negocio.nombreComercial}) (${sufijoRango(rango)}) (${formatearFecha(
      new Date().toISOString()
    ).replace(/\//g, '-')}).xlsx`
  );

  return compartirXlsx(base64, nombre, 'Compartir Excel');
}

/**
 * Genera un archivo Excel real (`.xlsx`) con el historial de mermas,
 * su costo y un resumen del negocio, y lo comparte con el sistema.
 */
export async function exportarMermasExcel(
  mermas: MermaListado[],
  contexto: ContextoNegocio,
  rango?: RangoExportacion
): Promise<string> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Este dispositivo no permite compartir archivos.');
  }

  const totalCantidad = mermas.reduce((acc, merma) => acc + merma.cantidad, 0);
  const totalCosto = mermas.reduce((acc, merma) => acc + merma.costoTotalUsd, 0);
  const fechas = mermas
    .map((merma) => merma.fecha)
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));
  const desde = fechas[0];
  const hasta = fechas[fechas.length - 1];

  const resumen: CeldaXlsx[][] = [
    ['Negocio', contexto.negocio.nombreComercial],
    ['RIF', contexto.negocio.rif ?? '—'],
    ['Teléfono', contexto.negocio.telefonoContacto ?? '—'],
    ['Reporte', 'Mermas de inventario'],
    ['Generado', formatearFechaHora(new Date().toISOString())],
    ['Rango', rango?.etiqueta ?? 'Todo el historial'],
    ['Desde', formatearDia(rango?.desde ?? desde)],
    ['Hasta', formatearDia(rango?.hasta ?? hasta)],
    [],
    ['Operaciones registradas', { valor: mermas.length, tipo: 'entero' }],
    ['Unidades perdidas', { valor: totalCantidad, tipo: 'cantidad' }],
    ['Costo total USD', { valor: totalCosto, tipo: 'moneda' }],
  ];

  const columnas: ColumnaXlsx[] = [
    { titulo: 'Producto', ancho: 28 },
    { titulo: 'Estado', ancho: 16 },
    { titulo: 'Cantidad', ancho: 12, tipo: 'cantidad' },
    { titulo: 'Unidad', ancho: 10, tipo: 'centro' },
    { titulo: 'Costo USD', ancho: 14, tipo: 'moneda' },
    { titulo: 'Motivo', ancho: 34 },
    { titulo: 'Fecha', ancho: 12, tipo: 'centro' },
  ];

  const filas: CeldaXlsx[][] = mermas.map((merma) => [
    merma.producto,
    merma.estado ?? '—',
    merma.cantidad,
    merma.unidad,
    merma.costoTotalUsd,
    merma.motivo,
    formatearFecha(merma.fecha),
  ]);

  const total: CeldaXlsx[] = ['TOTAL', '', totalCantidad, '', totalCosto, '', ''];

  const hojaResumen: HojaXlsx = {
    nombre: 'Resumen',
    columnas: [
      { titulo: 'Concepto', ancho: 30 },
      { titulo: 'Valor', ancho: 24 },
    ],
    filas: resumen,
    congelarFila: false,
    autofiltro: false,
  };

  const hojaMermas: HojaXlsx = {
    nombre: 'Mermas',
    columnas,
    filas,
    total,
    congelarFila: true,
    autofiltro: true,
  };

  const base64 = crearXlsx({
    titulo: 'Mermas de inventario',
    hojas: [hojaResumen, hojaMermas],
  });

  const nombre = nombreArchivoVisible(
    `mermas (${contexto.negocio.nombreComercial}) (${sufijoRango(rango)}).xlsx`
  );

  return compartirXlsx(base64, nombre, 'Compartir Excel');
}
