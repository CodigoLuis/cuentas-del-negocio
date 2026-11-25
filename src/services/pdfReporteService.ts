import type { CompraListado } from '../db/repositories/compraRepo';
import type { FacturaVentaListado } from '../db/repositories/ventaRepo';
import {
  construirHtmlReporteCuentas,
  type DatosReporteCuentas,
  type FilaReporteCuenta,
} from '../lib/reporteCuentas';
import type { ContextoNegocio } from './contextoService';
import { generarYCompartirPdf } from './compartirPdf';
import { nombreArchivoVisible } from '../lib/archivos';
import { formatearFecha } from '../lib/format';

function fechaArchivo(): string {
  return formatearFecha(new Date().toISOString()).replace(/\//g, '-');
}

function contactoNegocio(contexto: ContextoNegocio): string[] {
  return [
    contexto.negocio.rif ? `RIF: ${contexto.negocio.rif}` : '',
    contexto.negocio.telefonoContacto ? `Tel: ${contexto.negocio.telefonoContacto}` : '',
    contexto.negocio.direccionFiscal ?? '',
  ].filter(Boolean);
}

async function compartirReporte(
  datos: DatosReporteCuentas,
  nombre: string,
  tituloDialogo: string
): Promise<string> {
  const html = construirHtmlReporteCuentas(datos);
  return generarYCompartirPdf(html, nombreArchivoVisible(nombre), tituloDialogo);
}

function filaVenta(factura: FacturaVentaListado): FilaReporteCuenta {
  return {
    documento: factura.numeroFactura || `Factura #${factura.id}`,
    persona: factura.cliente,
    fecha: factura.fecha,
    vencimiento: factura.fechaVencimiento,
    estado: factura.estadoVisual,
    total: factura.total,
    saldo: factura.saldo,
  };
}

function filaCompra(compra: CompraListado): FilaReporteCuenta {
  return {
    documento: compra.numeroFactura || `Compra #${compra.id}`,
    persona: compra.proveedor,
    fecha: compra.fecha,
    vencimiento: compra.fechaVencimiento,
    estado: compra.estadoVisual,
    total: compra.total,
    saldo: compra.saldo,
  };
}

/** Genera el PDF de las facturas de venta con saldo pendiente. */
export async function compartirReporteCuentasPorCobrar(
  facturas: FacturaVentaListado[],
  contexto: ContextoNegocio
): Promise<string> {
  const pendientes = facturas.filter(
    (factura) => factura.estadoVisual !== 'anulada' && factura.saldo > 0.0001
  );
  if (pendientes.length === 0) {
    throw new Error('No hay facturas pendientes por cobrar.');
  }

  return compartirReporte(
    {
      titulo: 'VENTAS POR COBRAR',
      subtitulo: 'Facturas de venta pendientes',
      nombreNegocio: contexto.negocio.nombreComercial,
      contactoNegocio: contactoNegocio(contexto),
      filas: pendientes.map(filaVenta),
      totalPendiente: pendientes.reduce((acc, factura) => acc + factura.saldo, 0),
      tasa: Number(contexto.tasa?.tasaBsUsd) || 0,
      fechaGeneracion: new Date().toISOString(),
    },
    `ventas por cobrar (${contexto.negocio.nombreComercial}) (${fechaArchivo()}).pdf`,
    'Compartir ventas por cobrar'
  );
}

/** Genera el PDF de las compras con saldo pendiente. */
export async function compartirReporteCuentasPorPagar(
  compras: CompraListado[],
  contexto: ContextoNegocio
): Promise<string> {
  const pendientes = compras.filter(
    (compra) => compra.estadoVisual !== 'anulada' && compra.saldo > 0.0001
  );
  if (pendientes.length === 0) {
    throw new Error('No hay compras pendientes por pagar.');
  }

  return compartirReporte(
    {
      titulo: 'COMPRAS POR PAGAR',
      subtitulo: 'Compras pendientes con proveedores',
      nombreNegocio: contexto.negocio.nombreComercial,
      contactoNegocio: contactoNegocio(contexto),
      filas: pendientes.map(filaCompra),
      totalPendiente: pendientes.reduce((acc, compra) => acc + compra.saldo, 0),
      tasa: Number(contexto.tasa?.tasaBsUsd) || 0,
      fechaGeneracion: new Date().toISOString(),
    },
    `compras por pagar (${contexto.negocio.nombreComercial}) (${fechaArchivo()}).pdf`,
    'Compartir compras por pagar'
  );
}
