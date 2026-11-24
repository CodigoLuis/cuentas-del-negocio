/**
 * Formato de números, monedas y fechas para Venezuela.
 * Punto para miles y coma para decimales: `1.234,56`.
 */

/** Formatea un número con la cantidad de decimales indicada. */
export function formatearNumero(valor: number, decimales = 2): string {
  if (!Number.isFinite(valor)) return (0).toFixed(decimales).replace('.', ',');
  return new Intl.NumberFormat('es-VE', {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  }).format(valor);
}

/** Formatea un monto de dinero con dos decimales: `1.234,56`. */
export function formatearMoneda(monto: number): string {
  return formatearNumero(monto, 2);
}

/**
 * Formato compacto para totales grandes: desde un millón usa `1,25 M`.
 * Devuelve también si el valor fue contraído para poder ofrecer el detalle.
 */
export function formatearCompacto(
  valor: number,
  decimales = 2
): { texto: string; compacto: boolean } {
  if (!Number.isFinite(valor)) {
    return { texto: formatearNumero(0, decimales), compacto: false };
  }
  if (Math.abs(valor) < 1_000_000) {
    return { texto: formatearNumero(valor, decimales), compacto: false };
  }

  const millones = valor / 1_000_000;
  const texto = formatearNumero(millones, 2)
    .replace(/(,\d*?)0+$/, '$1')
    .replace(/,$/, '');
  return { texto: `${texto} M`, compacto: true };
}

/** Formatea una tasa de cambio con hasta cuatro decimales. */
export function formatearTasa(tasa: number): string {
  return formatearNumero(tasa, 4);
}

/** Formatea un número para HTML/PDF marcando los decimales en gris. */
export function formatearNumeroHtml(valor: number, decimales: number): string {
  const texto = formatearNumero(valor, decimales);
  const separador = texto.lastIndexOf(',');
  if (separador < 0) return texto;
  return `${texto.slice(0, separador)},<span class="decimal">${texto.slice(separador + 1)}</span>`;
}

/** Igual que `formatearTasa`, pero marca los decimales para HTML/PDF. */
export function formatearTasaHtml(tasa: number): string {
  return formatearNumeroHtml(tasa, 4);
}

/** Igual que `formatearMoneda`, pero marca los decimales para HTML/PDF. */
export function formatearMonedaHtml(monto: number, decimales = 2): string {
  return formatearNumeroHtml(monto, decimales);
}

/** Convierte una tasa a texto editable con coma decimal: `36,5`. */
export function tasaParaInput(tasa: number | null | undefined): string {
  const valor = Number(tasa);
  if (!Number.isFinite(valor) || valor <= 0) return '';
  return String(valor).replace('.', ',');
}

/** Formatea un número entero (sin decimales), ej: 1.500. */
export function formatearEntero(monto: number): string {
  return formatearNumero(monto, 0);
}

/** Devuelve la fecha en formato `dd/mm/aaaa`. */
export function formatearFecha(fechaIso?: string | null): string {
  if (!fechaIso) return '—';
  const fecha = new Date(fechaIso);
  if (Number.isNaN(fecha.getTime())) return '—';
  return fecha.toLocaleDateString('es-VE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/** Devuelve la fecha y hora en formato `dd/mm/aaaa hh:mm`. */
export function formatearFechaHora(fechaIso?: string | null): string {
  if (!fechaIso) return '—';
  const fecha = new Date(fechaIso);
  if (Number.isNaN(fecha.getTime())) return '—';
  return `${formatearFecha(fechaIso)} ${fecha.toLocaleTimeString('es-VE', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

/** Fecha de hoy en ISO 8601. */
export function hoyISO(): string {
  return new Date().toISOString();
}

/** Fecha de hoy en formato `aaaa-mm-dd` para inputs de texto, en hora local. */
export function hoyFechaInput(): string {
  const fecha = new Date();
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

/** Convierte una fecha ISO al formato `aaaa-mm-dd` usado por los inputs. */
export function isoAFechaInput(fechaIso?: string | null): string {
  if (!fechaIso) return '';
  const fecha = new Date(fechaIso);
  if (Number.isNaN(fecha.getTime())) return '';
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

/**
 * Convierte `aaaa-mm-dd` en ISO 8601 sin perder el día local.
 * Devuelve `null` si la fecha no existe o no tiene el formato esperado.
 */
export function parsearFechaInput(fecha: string): string | null {
  const limpia = fecha.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(limpia)) return null;

  const [anio, mes, dia] = limpia.split('-').map(Number);
  const fechaDate = new Date(anio, mes - 1, dia, 12, 0, 0, 0);
  if (
    fechaDate.getFullYear() !== anio ||
    fechaDate.getMonth() !== mes - 1 ||
    fechaDate.getDate() !== dia
  ) {
    return null;
  }
  return fechaDate.toISOString();
}

/**
 * Convierte `aaaa-mm-dd` en ISO 8601. Se conserva para compatibilidad;
 * los formularios deben usar `parsearFechaInput` para validar antes de guardar.
 */
export function fechaInputAIso(fecha: string): string {
  return parsearFechaInput(fecha) ?? hoyISO();
}

/**
 * Valida una fecha de vencimiento en ISO 8601 contra la fecha de emisión.
 * Devuelve un mensaje de error o `null` si la combinación es válida.
 */
export function validarVencimientoIso(
  fechaVencimiento?: string | null,
  fechaEmision?: string | null
): string | null {
  if (!fechaVencimiento) return null;

  const vencimiento = new Date(fechaVencimiento);
  if (Number.isNaN(vencimiento.getTime())) {
    return 'La fecha de vencimiento no es válida.';
  }
  if (!fechaEmision) return null;

  const emision = new Date(fechaEmision);
  if (Number.isNaN(emision.getTime())) return null;
  emision.setHours(0, 0, 0, 0);

  if (vencimiento.getTime() < emision.getTime()) {
    return 'El vencimiento no puede ser anterior a la emisión.';
  }
  return null;
}

/** Indica si una fecha de vencimiento ya pasó. */
export function esVencida(fechaVencimiento?: string | null): boolean {
  if (!fechaVencimiento) return false;
  const vencimiento = new Date(fechaVencimiento);
  if (Number.isNaN(vencimiento.getTime())) return false;
  return vencimiento.getTime() < new Date().setHours(0, 0, 0, 0);
}

/** Etiqueta legible de un bolsillo de caja. */
export function etiquetaBolsillo(ubicacion?: string | null): string {
  switch (ubicacion) {
    case 'divisas':
      return 'Dólares';
    case 'banco':
      return 'Banco Bs';
    case 'efectivo':
      return 'Efectivo Bs';
    default:
      return 'Sin bolsillo';
  }
}

/** Etiqueta legible de un método de pago. */
export function etiquetaMetodo(metodo?: string | null): string {
  switch (metodo) {
    case 'efectivo':
      return 'Efectivo Bs';
    case 'banco':
      return 'Banco / Pago móvil';
    case 'pago_movil':
      return 'Pago móvil';
    case 'divisas':
      return 'Dólares';
    default:
      return metodo ?? '—';
  }
}
