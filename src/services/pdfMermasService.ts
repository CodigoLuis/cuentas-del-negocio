import type { MermaListado } from '../db/repositories/mermaRepo';
import { construirHtmlReporteMermas } from '../lib/reporteMermas';
import type { ContextoNegocio } from './contextoService';
import { generarYCompartirPdf } from './compartirPdf';

function contactoNegocio(contexto: ContextoNegocio): string[] {
  return [
    contexto.negocio.rif ? `RIF: ${contexto.negocio.rif}` : '',
    contexto.negocio.telefonoContacto ? `Tel: ${contexto.negocio.telefonoContacto}` : '',
    contexto.negocio.direccionFiscal ?? '',
  ].filter(Boolean);
}

/** Genera y comparte el reporte PDF de mermas activas. */
export async function compartirReporteMermas(
  mermas: MermaListado[],
  contexto: ContextoNegocio
): Promise<string> {
  if (mermas.length === 0) {
    throw new Error('No hay mermas registradas para incluir en el reporte.');
  }

  const html = construirHtmlReporteMermas({
    nombreNegocio: contexto.negocio.nombreComercial,
    contactoNegocio: contactoNegocio(contexto),
    filas: mermas.map((merma) => ({
      producto: merma.producto,
      unidad: merma.unidad,
      estado: merma.estado,
      cantidad: merma.cantidad,
      costoTotalUsd: merma.costoTotalUsd,
      motivo: merma.motivo,
      fecha: merma.fecha,
    })),
    totalCostoUsd: mermas.reduce((acc, merma) => acc + merma.costoTotalUsd, 0),
    fechaGeneracion: new Date().toISOString(),
  });

  return generarYCompartirPdf(
    html,
    `reporte-mermas-${Date.now()}.pdf`,
    'Compartir reporte de mermas'
  );
}
