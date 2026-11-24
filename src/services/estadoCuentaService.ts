import { Share } from 'react-native';
import { requerirContexto } from './contextoService';
import { generarYCompartirPdf } from './compartirPdf';
import { escaparHtml, textoHtml } from '../lib/html';
import {
  formatearFecha,
  formatearFechaHora,
  formatearNumero,
  formatearNumeroHtml,
} from '../lib/format';
import { etiquetaFormaPago } from '../lib/pagos';
import {
  totalesEstadoCuenta,
  type FacturaEstadoCuenta,
  type TotalesEstadoCuenta,
} from '../lib/estadoCuenta';
import type { ContextoNegocio } from './contextoService';

export type { FacturaEstadoCuenta, TotalesEstadoCuenta };

export interface PersonaEstadoCuenta {
  nombre: string;
  documentoId?: string | null;
  telefono?: string | null;
  email?: string | null;
  direccion?: string | null;
}

function contactoPersona(persona: PersonaEstadoCuenta): string {
  const partes = [
    persona.documentoId?.trim() ? `C.I./RIF: ${persona.documentoId.trim()}` : null,
    persona.telefono?.trim() ? `Tel: ${persona.telefono.trim()}` : null,
    persona.email?.trim() || null,
  ].filter(Boolean) as string[];
  return partes.length > 0 ? partes.join(' · ') : 'Sin datos de contacto';
}

function nombreFactura(factura: FacturaEstadoCuenta): string {
  return factura.numeroFactura || `Factura #${factura.id}`;
}

/** Texto listo para enviar por WhatsApp o mensaje. */
export function construirTextoEstadoCuenta(
  persona: PersonaEstadoCuenta,
  facturas: FacturaEstadoCuenta[],
  contexto: ContextoNegocio
): string {
  const totales = totalesEstadoCuenta(facturas);
  const lineas = [
    '📄 ESTADO DE CUENTA',
    `🛒 ${contexto.negocio.nombreComercial}`,
    contexto.negocio.telefonoContacto ? `☎️ ${contexto.negocio.telefonoContacto}` : null,
    '',
    `👤 ${persona.nombre}`,
    contactoPersona(persona) !== 'Sin datos de contacto' ? contactoPersona(persona) : null,
    `📅 ${formatearFecha(new Date().toISOString())}`,
    '',
    '🧾 Facturas:',
  ].filter(Boolean) as string[];

  for (const factura of facturas) {
    const total = Number(factura.totalUsd) || 0;
    const saldo = Math.max(0, Number(factura.saldoUsd) || 0);
    const estadoLinea = saldo > 0.0001 ? `Deuda $${formatearNumero(saldo, 2)}` : 'Pagada';
    lineas.push(
      `• ${nombreFactura(factura)} · ${formatearFecha(factura.fechaEmision)} · $${formatearNumero(
        total,
        2
      )} · ${estadoLinea}`
    );
  }

  lineas.push(
    '',
    `Total: $${formatearNumero(totales.totalUsd, 2)}`,
    `Pagado: $${formatearNumero(totales.pagadoUsd, 2)}`,
    `Saldo pendiente: $${formatearNumero(totales.saldoUsd, 2)}`,
    '',
    'Los montos están en dólares. El pago en bolívares se calcula a la tasa del día de pago.',
    '',
    '✨ Gracias por su preferencia.'
  );

  return lineas.join('\n');
}

/** HTML imprimible del estado de cuenta. */
export function construirHtmlEstadoCuenta(
  persona: PersonaEstadoCuenta,
  facturas: FacturaEstadoCuenta[],
  contexto: ContextoNegocio
): string {
  const totales = totalesEstadoCuenta(facturas);
  const negocio = contexto.negocio;
  const contactoNegocio = [
    negocio.rif ? `RIF: ${negocio.rif}` : null,
    negocio.telefonoContacto ? `Tel: ${negocio.telefonoContacto}` : null,
    negocio.direccionFiscal,
  ]
    .filter(Boolean)
    .map((parte) => textoHtml(String(parte)))
    .join('<br/>');

  const filas = facturas
    .map((factura) => {
      const total = Number(factura.totalUsd) || 0;
      const saldo = Math.max(0, Number(factura.saldoUsd) || 0);
      return `
        <tr>
          <td><strong>${escaparHtml(nombreFactura(factura))}</strong></td>
          <td>${formatearFecha(factura.fechaEmision)}</td>
          <td>${escaparHtml(etiquetaFormaPago(factura.metodoPago, factura.estado))}</td>
          <td class="right">$${formatearNumeroHtml(total, 2)}</td>
          <td class="right">$${formatearNumeroHtml(Math.max(0, total - saldo), 2)}</td>
          <td class="right">${
            saldo > 0.0001
              ? `<span class="debt">Deuda $${formatearNumeroHtml(saldo, 2)}</span>`
              : '<span class="ok">Pagada</span>'
          }</td>
        </tr>
      `;
    })
    .join('');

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
    .meta { display: flex; flex-wrap: wrap; gap: 14px; margin: 18px 0; }
    .meta > div { flex: 1 1 45%; background: #F4F6F9; border-radius: 8px; padding: 10px 12px; }
    .meta strong { display: block; color: #8A96A6; font-size: 9px; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 3px; }
    .meta span { line-height: 1.5; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th { background: #1B4F72; color: #FFFFFF; text-align: left; padding: 8px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; }
    td { border-bottom: 1px solid #E3E8EF; padding: 8px; vertical-align: top; }
    .right { text-align: right; white-space: nowrap; }
    .ok { color: #1E8449; font-weight: 700; }
    .debt { color: #B03A2E; font-weight: 700; }
    .totals { margin-top: 14px; margin-left: auto; width: 270px; }
    .totals div { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #E3E8EF; }
    .totals .grand { border-bottom: 0; color: #1B4F72; font-size: 16px; font-weight: 800; padding-top: 10px; }
    .footer { margin-top: 26px; padding-top: 12px; border-top: 1px solid #E3E8EF; color: #8A96A6; font-size: 10px; text-align: center; line-height: 1.6; }
  </style>
</head>
<body>
  <div class="header">
    <div class="business">
      <h1>${escaparHtml(negocio.nombreComercial)}</h1>
      <p>${contactoNegocio}</p>
    </div>
    <div class="document">
      <h2>ESTADO DE CUENTA</h2>
      <div class="subtitle">Resumen de facturas</div>
      <div style="font-size: 12px; margin-top: 6px;">${formatearFecha(new Date().toISOString())}</div>
    </div>
  </div>

  <div class="meta">
    <div>
      <strong>Persona</strong>
      <span>${escaparHtml(persona.nombre)}<br/>${escaparHtml(contactoPersona(persona))}</span>
    </div>
    <div>
      <strong>Facturas incluidas</strong>
      <span>${facturas.length}</span>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Documento</th>
        <th>Fecha</th>
        <th>Forma de pago</th>
        <th class="right">Total USD</th>
        <th class="right">Pagado</th>
        <th class="right">Estado</th>
      </tr>
    </thead>
    <tbody>${filas}</tbody>
  </table>

  <div class="totals">
    <div><span>Total en dólares</span><strong>$${formatearNumeroHtml(totales.totalUsd, 2)}</strong></div>
    <div><span>Pagado</span><strong>$${formatearNumeroHtml(totales.pagadoUsd, 2)}</strong></div>
    <div class="grand"><span>Saldo pendiente</span><strong>$${formatearNumeroHtml(totales.saldoUsd, 2)}</strong></div>
  </div>

  <div class="footer">
    Los montos están en dólares. El pago en bolívares se calcula a la tasa del día de pago.<br/>
    <strong>¡Gracias por su preferencia!</strong><br/>
    ${escaparHtml(negocio.nombreComercial)}${negocio.telefonoContacto ? ` · Tel: ${escaparHtml(negocio.telefonoContacto)}` : ''}
    <br/>Emitido el ${formatearFechaHora(new Date().toISOString())}
  </div>
</body>
</html>`;
}

/** Comparte el estado de cuenta como mensaje de texto. */
export async function compartirEstadoCuentaTexto(
  persona: PersonaEstadoCuenta,
  facturas: FacturaEstadoCuenta[]
) {
  const contexto = await requerirContexto();
  await Share.share({
    message: construirTextoEstadoCuenta(persona, facturas, contexto),
    title: 'Estado de cuenta',
  });
}

/** Genera el PDF del estado de cuenta y abre el diálogo para compartirlo. */
export async function compartirEstadoCuentaPdf(
  persona: PersonaEstadoCuenta,
  facturas: FacturaEstadoCuenta[]
) {
  const contexto = await requerirContexto();
  const html = construirHtmlEstadoCuenta(persona, facturas, contexto);
  const fecha = formatearFecha(new Date().toISOString()).replace(/\//g, '-');
  const nombre = `estado de cuenta (${persona.nombre}) (${fecha}).pdf`;
  return generarYCompartirPdf(html, nombre, 'Compartir estado de cuenta');
}
