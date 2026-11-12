import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { CompraListado } from '../db/repositories/compraRepo';
import type { MermaListado } from '../db/repositories/mermaRepo';
import type { FacturaVentaListado } from '../db/repositories/ventaRepo';
import { nombreSeguro } from '../lib/archivos';
import { generarCsv, type CeldaCsv } from '../lib/csv';
import { formatearFecha, formatearFechaHora } from '../lib/format';
import { etiquetaFormaPago } from '../lib/pagos';
import type { ContextoNegocio } from './contextoService';

async function compartirCsv(nombre: string, filas: CeldaCsv[][]): Promise<string> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Este dispositivo no permite compartir archivos.');
  }

  const archivo = new File(Paths.cache, `${nombreSeguro(nombre)}.csv`);
  archivo.create({ overwrite: true, intermediates: true });
  archivo.write(generarCsv(filas));

  await Sharing.shareAsync(archivo.uri, {
    mimeType: 'text/csv',
    dialogTitle: 'Compartir Excel/CSV',
    UTI: 'public.comma-separated-values-text',
  });

  return archivo.uri;
}

/** Exporta el listado de facturas de venta para Excel. */
export async function exportarFacturasCsv(
  facturas: FacturaVentaListado[],
  contexto: ContextoNegocio
): Promise<string> {
  const total = facturas.reduce((acc, factura) => acc + Math.max(0, factura.saldo), 0);
  const filas: CeldaCsv[][] = [
    ['Negocio', contexto.negocio.nombreComercial],
    ['Reporte', 'Facturas de venta'],
    ['Generado', formatearFechaHora(new Date().toISOString())],
    [],
    [
      'Documento',
      'Cliente',
      'Emisión',
      'Vencimiento',
      'Estado',
      'Forma de pago',
      'Total USD',
      'Saldo USD',
    ],
    ...facturas.map((factura) => [
      factura.numeroFactura || `Factura #${factura.id}`,
      factura.cliente,
      formatearFecha(factura.fecha),
      factura.fechaVencimiento ? formatearFecha(factura.fechaVencimiento) : '',
      factura.estadoVisual,
      etiquetaFormaPago(factura.metodoPago, factura.estadoVisual),
      factura.total,
      factura.saldo,
    ]),
    [],
    ['Total pendiente USD', total],
  ];

  return compartirCsv('facturas-venta', filas);
}

/** Exporta el listado de compras para Excel. */
export async function exportarComprasCsv(
  compras: CompraListado[],
  contexto: ContextoNegocio
): Promise<string> {
  const total = compras.reduce((acc, compra) => acc + Math.max(0, compra.saldo), 0);
  const filas: CeldaCsv[][] = [
    ['Negocio', contexto.negocio.nombreComercial],
    ['Reporte', 'Compras'],
    ['Generado', formatearFechaHora(new Date().toISOString())],
    [],
    [
      'Documento',
      'Proveedor',
      'Emisión',
      'Vencimiento',
      'Estado',
      'Forma de pago',
      'Total USD',
      'Saldo USD',
    ],
    ...compras.map((compra) => [
      compra.numeroFactura || `Compra #${compra.id}`,
      compra.proveedor,
      formatearFecha(compra.fecha),
      compra.fechaVencimiento ? formatearFecha(compra.fechaVencimiento) : '',
      compra.estadoVisual,
      etiquetaFormaPago(compra.metodoPago, compra.estadoVisual),
      compra.total,
      compra.saldo,
    ]),
    [],
    ['Total pendiente USD', total],
  ];

  return compartirCsv('compras', filas);
}

/** Exporta el historial de mermas para Excel. */
export async function exportarMermasCsv(
  mermas: MermaListado[],
  contexto: ContextoNegocio
): Promise<string> {
  const total = mermas.reduce((acc, merma) => acc + merma.costoTotalUsd, 0);
  const filas: CeldaCsv[][] = [
    ['Negocio', contexto.negocio.nombreComercial],
    ['Reporte', 'Mermas de inventario'],
    ['Generado', formatearFechaHora(new Date().toISOString())],
    [],
    ['Fecha', 'Producto', 'Estado', 'Cantidad', 'Unidad', 'Motivo', 'Costo USD'],
    ...mermas.map((merma) => [
      formatearFecha(merma.fecha),
      merma.producto,
      merma.estado || '',
      merma.cantidad,
      merma.unidad,
      merma.motivo,
      merma.costoTotalUsd,
    ]),
    [],
    ['Costo total de mermas USD', total],
  ];

  return compartirCsv('mermas', filas);
}
