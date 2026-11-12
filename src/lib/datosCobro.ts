/** Datos de cobro que el negocio comparte con sus clientes. */
export interface DatosCobro {
  pagoMovilBanco: string;
  pagoMovilTelefono: string;
  pagoMovilCedula: string;
  pagoMovilTitular: string;
  transferenciaBanco: string;
  transferenciaCuenta: string;
  transferenciaTitular: string;
  transferenciaDocumento: string;
}

function tieneDatos(valores: string[]): boolean {
  return valores.some((valor) => valor.trim().length > 0);
}

/**
 * Arma un mensaje listo para compartir por WhatsApp o cualquier otra app.
 * Omite las secciones que no tengan datos.
 */
export function formatearDatosCobro(datos: DatosCobro, nombreNegocio: string): string {
  const lineas: string[] = [`💳 Datos de pago — ${nombreNegocio}`];

  if (
    tieneDatos([
      datos.pagoMovilBanco,
      datos.pagoMovilTelefono,
      datos.pagoMovilCedula,
      datos.pagoMovilTitular,
    ])
  ) {
    lineas.push('', '📱 Pago móvil');
    if (datos.pagoMovilBanco.trim()) lineas.push(`Banco: ${datos.pagoMovilBanco.trim()}`);
    if (datos.pagoMovilTelefono.trim()) lineas.push(`Teléfono: ${datos.pagoMovilTelefono.trim()}`);
    if (datos.pagoMovilCedula.trim()) lineas.push(`Cédula/RIF: ${datos.pagoMovilCedula.trim()}`);
    if (datos.pagoMovilTitular.trim()) lineas.push(`Titular: ${datos.pagoMovilTitular.trim()}`);
  }

  if (
    tieneDatos([
      datos.transferenciaBanco,
      datos.transferenciaCuenta,
      datos.transferenciaTitular,
      datos.transferenciaDocumento,
    ])
  ) {
    lineas.push('', '🏦 Transferencia');
    if (datos.transferenciaBanco.trim()) lineas.push(`Banco: ${datos.transferenciaBanco.trim()}`);
    if (datos.transferenciaCuenta.trim())
      lineas.push(`Cuenta: ${datos.transferenciaCuenta.trim()}`);
    if (datos.transferenciaTitular.trim()) {
      lineas.push(`Titular: ${datos.transferenciaTitular.trim()}`);
    }
    if (datos.transferenciaDocumento.trim()) {
      lineas.push(`Cédula/RIF: ${datos.transferenciaDocumento.trim()}`);
    }
  }

  if (lineas.length === 1) return '';

  lineas.push('', 'Envía el comprobante por este medio. ¡Gracias!');
  return lineas.join('\n');
}
