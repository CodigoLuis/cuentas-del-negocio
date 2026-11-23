import type { obtenerDetalleFactura } from '../db/repositories/ventaRepo';
import {
  etiquetaMetodo,
  formatearFecha,
  formatearFechaHora,
  formatearMonedaHtml,
  formatearNumeroHtml,
} from '../lib/format';
import { escaparHtml, textoHtml } from '../lib/html';
import { etiquetaFormaPago, documentoEnBolivares } from '../lib/pagos';
import type { ContextoNegocio } from './contextoService';
import { generarYCompartirPdf } from './compartirPdf';

type DetalleFactura = NonNullable<Awaited<ReturnType<typeof obtenerDetalleFactura>>>;

function datosContacto(partes: (string | null | undefined)[]): string {
  const limpios = partes.map((parte) => parte?.trim()).filter(Boolean) as string[];
  return limpios.length > 0 ? limpios.map(textoHtml).join('<br/>') : '—';
}

/** Genera el HTML imprimible de una factura, compra o recibo de estado de cuenta. */
export function construirHtmlFactura(
  detalle: DetalleFactura,
  contexto: ContextoNegocio,
  recibo = false
): string {
  const { factura, persona, items, abonos, ajustes, saldoUsd } = detalle;
  const esCompra = factura.tipo === 'compra';
  const tasa =
    Number(factura.tasaBsUsd) ||
    Number(detalle.tasa?.tasaBsUsd) ||
    Number(contexto.tasa?.tasaBsUsd) ||
    0;
  const totalUsd = Number(factura.totalUsd) || 0;
  // Lo efectivamente pagado sale del saldo: así también cuenta el pago de
  // contado de las compras, que no genera una fila de abono.
  const pagadoUsd = Math.max(0, totalUsd - (Number(saldoUsd) || 0));
  const descuentoUsd = ajustes.reduce((acc, ajuste) => acc + (Number(ajuste.montoUsd) || 0), 0);
  const subtotalUsd = totalUsd + descuentoUsd;
  // Los bolívares solo se muestran cuando la factura o algún pago fue en Bs.
  const mostrarBs = documentoEnBolivares(
    factura.metodoPago,
    abonos.map((fila) => fila.moneda)
  );
  const columnasPago = mostrarBs ? 5 : 4;
  const numero = factura.numeroFactura || `${esCompra ? 'Compra' : 'Factura'} #${factura.id}`;
  const titulo = recibo
    ? esCompra
      ? 'RECIBO DE COMPRA'
      : 'RECIBO DE VENTA'
    : esCompra
      ? 'COMPRA'
      : 'FACTURA';
  const subtitulo = recibo
    ? esCompra
      ? 'Comprobante de pago al proveedor'
      : 'Comprobante de pago'
    : esCompra
      ? 'Comprobante de compra'
      : 'Gracias por su compra';
  const negocio = contexto.negocio;
  const dueno = contexto.dueno;
  const nombrePrincipal = negocio.nombreComercial;
  const nombreSecundario =
    dueno?.nombre && dueno.nombre !== negocio.nombreComercial ? `Atendido por ${dueno.nombre}` : '';
  const contactoNegocio = datosContacto([
    nombreSecundario,
    negocio.rif ? `RIF: ${negocio.rif}` : null,
    negocio.telefonoContacto ? `Tel: ${negocio.telefonoContacto}` : null,
    negocio.direccionFiscal,
  ]);
  const contactoPersona = datosContacto([
    persona.documentoId ? `C.I./RIF: ${persona.documentoId}` : null,
    persona.telefono ? `Tel: ${persona.telefono}` : null,
    persona.direccion,
  ]);

  const filas = items
    .map(
      (item) => `
        <tr>
          <td>
            <strong>${escaparHtml(item.producto)}</strong>
            ${item.estado ? `<span class="muted"> · ${escaparHtml(item.estado)}</span>` : ''}
          </td>
          <td class="right">${formatearNumeroHtml(Number(item.cantidad) || 0, 2)} ${escaparHtml(item.unidad || '')}</td>
          <td class="right">$${formatearMonedaHtml(Number(item.precioUnitarioUsd) || 0, 4)}</td>
          <td class="right">$${formatearMonedaHtml(Number(item.subtotalUsd) || 0, 4)}</td>
        </tr>
      `
    )
    .join('');

  const filasAbonos =
    abonos.length > 0
      ? abonos
          .map(
            (abono) => `
              <tr>
                <td>${formatearFechaHora(abono.fecha)}</td>
                <td>${escaparHtml(etiquetaMetodo(abono.metodo))}</td>
                <td>${abono.referencia ? escaparHtml(abono.referencia) : '—'}</td>
                <td class="right">$${formatearMonedaHtml(Number(abono.montoUsd) || 0, 4)}</td>
                ${mostrarBs ? `<td class="right">${Number(abono.montoBs) > 0 ? `Bs. ${formatearMonedaHtml(Number(abono.montoBs) || 0, 4)}` : '—'}</td>` : ''}
              </tr>
            `
          )
          .join('')
      : pagadoUsd > 0.0001
        ? `<tr>
            <td>${formatearFecha(factura.fechaEmision)}</td>
            <td>${escaparHtml(etiquetaFormaPago(factura.metodoPago, factura.estado))}</td>
            <td>—</td>
            <td class="right">$${formatearMonedaHtml(pagadoUsd, 4)}</td>
            ${mostrarBs ? `<td class="right">Bs. ${formatearMonedaHtml(pagadoUsd * tasa, 4)}</td>` : ''}
          </tr>`
        : `<tr><td colspan="${columnasPago}" class="muted">Sin movimientos registrados.</td></tr>`;

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <style>
    @page { margin: 28px; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif; color: #1A2433; margin: 0; font-size: 12px; }
    h1, h2, h3, p { margin: 0; }
    .header { display: flex; justify-content: space-between; gap: 24px; border-bottom: 3px solid #1B4F72; padding-bottom: 16px; }
    .business h1 { color: #1B4F72; font-size: 22px; }
    .business p { color: #5A6878; margin-top: 4px; line-height: 1.5; }
    .document { text-align: right; min-width: 190px; }
    .document h2 { color: #1B4F72; font-size: 16px; letter-spacing: 1px; }
    .document .subtitle { color: #5A6878; font-size: 10px; margin-top: 3px; }
    .document .number { font-size: 18px; font-weight: 800; margin-top: 4px; }
    .badge { display: inline-block; margin-top: 8px; padding: 4px 9px; border-radius: 12px; background: #EAF2F8; color: #1B4F72; font-weight: 700; text-transform: uppercase; font-size: 10px; }
    .meta { display: flex; flex-wrap: wrap; gap: 14px; margin: 18px 0; }
    .meta > div { flex: 1 1 45%; background: #F4F6F9; border-radius: 8px; padding: 10px 12px; }
    .meta strong { display: block; color: #8A96A6; font-size: 9px; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 3px; }
    .meta span { line-height: 1.5; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; table-layout: fixed; }
    th { background: #1B4F72; color: #FFFFFF; text-align: left; padding: 8px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; overflow-wrap: anywhere; }
    td { border-bottom: 1px solid #E3E8EF; padding: 8px; vertical-align: top; overflow-wrap: anywhere; }
    .productos th:nth-child(1) { width: 42%; }
    .productos th:nth-child(2) { width: 18%; }
    .productos th:nth-child(3) { width: 20%; }
    .productos th:nth-child(4) { width: 20%; }
    .section table { table-layout: auto; }
    .section table th { white-space: nowrap; }
    .right { text-align: right; white-space: nowrap; }
    .muted { color: #8A96A6; }
    .decimal { color: #8A96A6; }
    .totals { margin-top: 14px; margin-left: auto; width: 270px; }
    .totals div { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #E3E8EF; }
    .totals .grand { border-bottom: 0; color: #1B4F72; font-size: 16px; font-weight: 800; padding-top: 10px; }
    .section { margin-top: 22px; }
    .section h3 { color: #1B4F72; font-size: 13px; margin-bottom: 8px; }
    .note { background: #FEF5E7; border-left: 3px solid #F39C12; padding: 10px 12px; margin-top: 14px; line-height: 1.5; }
    .footer { margin-top: 26px; padding-top: 12px; border-top: 1px solid #E3E8EF; color: #8A96A6; font-size: 10px; text-align: center; line-height: 1.6; }
  </style>
</head>
<body>
  <div class="header">
    <div class="business">
      <h1>${escaparHtml(nombrePrincipal)}</h1>
      <p>${nombreSecundario ? `${escaparHtml(nombreSecundario)}<br/>` : ''}${contactoNegocio}</p>
    </div>
    <div class="document">
      <h2>${titulo}</h2>
      <div class="subtitle">${subtitulo}</div>
      <div class="number">${escaparHtml(numero)}</div>
      <div class="badge">${escaparHtml(detalle.estadoVisual)}</div>
    </div>
  </div>

  <div class="meta">
    <div>
      <strong>${esCompra ? 'Proveedor' : 'Cliente'}</strong>
      <span>${escaparHtml(persona.nombre)}<br/>${contactoPersona}</span>
    </div>
    <div>
      <strong>Fecha de emisión</strong>
      <span>${formatearFecha(factura.fechaEmision)}</span>
    </div>
    <div>
      <strong>Vence</strong>
      <span>${factura.fechaVencimiento ? formatearFecha(factura.fechaVencimiento) : 'Sin vencimiento'}</span>
    </div>
    <div>
      <strong>Forma de pago</strong>
      <span>${escaparHtml(etiquetaFormaPago(factura.metodoPago, factura.estado))}</span>
    </div>
  </div>

  <table class="productos">
    <thead>
      <tr>
        <th>Producto</th>
        <th class="right">Cantidad</th>
        <th class="right">Precio unitario</th>
        <th class="right">Subtotal</th>
      </tr>
    </thead>
    <tbody>${filas}</tbody>
  </table>

  <div class="totals">
    ${
      descuentoUsd > 0.0001
        ? `<div><span>Subtotal productos</span><strong>$${formatearMonedaHtml(subtotalUsd, 4)}</strong></div>
    <div><span>Descuento</span><strong>-$${formatearMonedaHtml(descuentoUsd, 4)}</strong></div>`
        : ''
    }
    <div><span>Total en dólares</span><strong>$${formatearMonedaHtml(totalUsd, 4)}</strong></div>
    <div><span>Pagado</span><strong>$${formatearMonedaHtml(pagadoUsd, 4)}</strong></div>
    <div class="grand"><span>Saldo pendiente</span><strong>$${formatearMonedaHtml(saldoUsd, 4)}</strong></div>
  </div>

  ${factura.nota ? `<div class="note"><strong>Nota:</strong> ${textoHtml(factura.nota)}</div>` : ''}

  <div class="section">
    <h3>${esCompra ? 'Pagos realizados' : 'Pagos y abonos'}</h3>
    <table class="pagos">
      <thead>
        <tr>
          <th>Fecha</th>
          <th>Método</th>
          <th>Referencia</th>
          <th class="right">Monto USD</th>
          ${mostrarBs ? '<th class="right">Monto Bs</th>' : ''}
        </tr>
      </thead>
      <tbody>${filasAbonos}</tbody>
    </table>
  </div>

  <div class="footer">
    <strong>${esCompra ? '¡Gracias por su apoyo!' : '¡Gracias por su compra!'}</strong><br/>
    ${mostrarBs ? 'Los pagos en bolívares se muestran por el monto efectivamente recibido.<br/>' : ''}
    Emitido el ${formatearFechaHora(new Date().toISOString())}<br/>
    ${escaparHtml(nombrePrincipal)}${negocio.telefonoContacto ? ` · Tel: ${escaparHtml(negocio.telefonoContacto)}` : ''}
  </div>
</body>
</html>`;
}

/** Genera el PDF y abre el diálogo para compartirlo o guardarlo. */
export async function compartirPdfFactura(
  detalle: DetalleFactura,
  contexto: ContextoNegocio,
  recibo = false
): Promise<string> {
  const html = construirHtmlFactura(detalle, contexto, recibo);
  const tipo = detalle.factura.tipo === 'compra' ? 'compra' : 'factura';
  const fecha = formatearFecha(new Date().toISOString()).replace(/\//g, '-');
  const nombre = `${tipo} (${detalle.persona.nombre}) (${fecha}).pdf`;

  return generarYCompartirPdf(html, nombre, recibo ? 'Compartir recibo' : 'Compartir factura');
}
