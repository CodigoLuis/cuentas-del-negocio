import { formatearFecha, formatearMonedaHtml, formatearNumeroHtml } from './format';
import { escaparHtml, textoHtml } from './html';

export interface FilaReporteMerma {
  producto: string;
  unidad: string;
  estado: string | null;
  cantidad: number;
  costoTotalUsd: number;
  motivo: string;
  fecha: string;
}

export interface DatosReporteMermas {
  nombreNegocio: string;
  contactoNegocio: string[];
  filas: FilaReporteMerma[];
  totalCostoUsd: number;
  fechaGeneracion: string;
}

/** Construye el HTML imprimible del historial de mermas. */
export function construirHtmlReporteMermas(datos: DatosReporteMermas): string {
  const filas = datos.filas
    .map(
      (fila) => `
        <tr>
          <td>${formatearFecha(fila.fecha)}</td>
          <td><strong>${escaparHtml(fila.producto)}</strong></td>
          <td>${fila.estado ? escaparHtml(fila.estado) : '—'}</td>
          <td class="right">${formatearNumeroHtml(fila.cantidad, 2)} ${escaparHtml(fila.unidad)}</td>
          <td>${textoHtml(fila.motivo)}</td>
          <td class="right strong">$${formatearMonedaHtml(fila.costoTotalUsd)}</td>
        </tr>
      `
    )
    .join('');

  const contacto =
    datos.contactoNegocio.length > 0 ? datos.contactoNegocio.map(textoHtml).join('<br/>') : '—';

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <style>
    @page { margin: 28px; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif; color: #1A2433; margin: 0; font-size: 11px; }
    h1, h2, p { margin: 0; }
    .header { display: flex; justify-content: space-between; gap: 24px; border-bottom: 3px solid #1B4F72; padding-bottom: 14px; }
    .business h1 { color: #1B4F72; font-size: 21px; }
    .business p { color: #5A6878; margin-top: 4px; line-height: 1.5; }
    .report { text-align: right; min-width: 210px; }
    .report h2 { color: #1B4F72; font-size: 16px; letter-spacing: 0.8px; }
    .report p { color: #5A6878; margin-top: 4px; }
    .summary { display: flex; gap: 12px; margin: 18px 0; }
    .summary > div { flex: 1; background: #F4F6F9; border-radius: 8px; padding: 10px 12px; }
    .summary strong { display: block; color: #8A96A6; font-size: 9px; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 3px; }
    .summary .value { font-size: 17px; font-weight: 800; color: #1B4F72; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th { background: #1B4F72; color: #FFFFFF; text-align: left; padding: 7px 6px; font-size: 9px; text-transform: uppercase; letter-spacing: 0.4px; }
    td { border-bottom: 1px solid #E3E8EF; padding: 7px 6px; vertical-align: top; }
    .right { text-align: right; white-space: nowrap; }
    .strong { font-weight: 800; color: #B03A2E; }
    .totals { margin-top: 12px; margin-left: auto; width: 260px; display: flex; justify-content: space-between; padding: 10px 12px; background: #FDEDEB; border-radius: 8px; color: #B03A2E; font-size: 14px; font-weight: 800; }
    .decimal { color: #8A96A6; }
    .footer { margin-top: 24px; padding-top: 12px; border-top: 1px solid #E3E8EF; color: #8A96A6; font-size: 9px; text-align: center; line-height: 1.6; }
  </style>
</head>
<body>
  <div class="header">
    <div class="business">
      <h1>${escaparHtml(datos.nombreNegocio)}</h1>
      <p>${contacto}</p>
    </div>
    <div class="report">
      <h2>REPORTE DE MERMAS</h2>
      <p>Pérdidas de inventario registradas</p>
      <p>Generado el ${formatearFecha(datos.fechaGeneracion)}</p>
    </div>
  </div>

  <div class="summary">
    <div>
      <strong>Operaciones</strong>
      <span class="value">${datos.filas.length}</span>
    </div>
    <div>
      <strong>Costo total</strong>
      <span class="value">$${formatearMonedaHtml(datos.totalCostoUsd)}</span>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Fecha</th>
        <th>Producto</th>
        <th>Estado</th>
        <th class="right">Cantidad</th>
        <th>Motivo</th>
        <th class="right">Costo</th>
      </tr>
    </thead>
    <tbody>${filas}</tbody>
  </table>

  <div class="totals">
    <span>Costo total de mermas</span>
    <span>$${formatearMonedaHtml(datos.totalCostoUsd)}</span>
  </div>

  <div class="footer">
    Reporte generado desde Cuentas del Negocio · Información local del negocio<br/>
    Solo se incluyen mermas activas; las anuladas se conservan en el historial interno.
  </div>
</body>
</html>`;
}
