/**
 * Utilidades de parseo numérico para entradas de usuario.
 *
 * En Venezuela se usa coma decimal y punto de miles (`1.234,56`), pero los
 * teclados móviles suelen escribir punto decimal. Estas funciones aceptan
 * ambos formatos y evitan que un valor inválido termine como `NaN` en la
 * base de datos.
 */

/** Redondea a un número fijo de decimales sin arrastrar errores binarios. */
export function redondear(valor: number, decimales = 4): number {
  if (!Number.isFinite(valor)) return 0;
  const factor = 10 ** decimales;
  return Math.round((valor + Number.EPSILON) * factor) / factor;
}

/**
 * Convierte texto a número aceptando `1.234,56`, `1,234.56`, `36,50` o `36.50`.
 * Devuelve `null` cuando el texto no representa un número.
 */
export function parsearMonto(valor: string | number | null | undefined): number | null {
  if (typeof valor === 'number') {
    return Number.isFinite(valor) ? valor : null;
  }
  if (valor == null) return null;

  let limpio = String(valor).trim();
  if (!limpio) return null;

  limpio = limpio.replace(/[^\d.,-]/g, '');
  if (!limpio || limpio === '-' || limpio === '.' || limpio === ',') return null;

  const negativo = limpio.startsWith('-');
  limpio = limpio.replace(/-/g, '');

  const tienePunto = limpio.includes('.');
  const tieneComa = limpio.includes(',');
  let normalizado: string;

  if (tienePunto && tieneComa) {
    const ultimoPunto = limpio.lastIndexOf('.');
    const ultimaComa = limpio.lastIndexOf(',');
    normalizado =
      ultimaComa > ultimoPunto
        ? limpio.replace(/\./g, '').replace(',', '.')
        : limpio.replace(/,/g, '');
  } else if (tieneComa) {
    const partes = limpio.split(',');
    normalizado =
      partes.length === 2
        ? `${partes[0]}.${partes[1]}`
        : `${partes.slice(0, -1).join('')}.${partes[partes.length - 1]}`;
  } else if (tienePunto) {
    const partes = limpio.split('.');
    if (partes.length === 2) {
      // "1.234" se interpreta como miles; "36.50" o "0.125" como decimal.
      // Un entero que empieza en 0 (0.xxx) siempre es decimal.
      const enteroValido = partes[0].length >= 1 && partes[0].length <= 3;
      const esMiles = partes[1].length === 3 && enteroValido && !partes[0].startsWith('0');
      normalizado = esMiles ? `${partes[0]}${partes[1]}` : `${partes[0]}.${partes[1]}`;
    } else {
      normalizado = partes.join('');
    }
  } else {
    normalizado = limpio;
  }

  const numero = Number(normalizado);
  if (!Number.isFinite(numero)) return null;
  return negativo ? -numero : numero;
}

/**
 * Convierte texto a número tratando el último separador como decimal.
 * Se usa para tasas de cambio, donde `1.234` significa 1,234 y no 1234.
 */
export function parsearDecimal(valor: string | number | null | undefined): number | null {
  if (typeof valor === 'number') {
    return Number.isFinite(valor) ? valor : null;
  }
  if (valor == null) return null;

  let limpio = String(valor)
    .trim()
    .replace(/[^\d.,-]/g, '');
  if (!limpio || limpio === '-' || limpio === '.' || limpio === ',') return null;

  const negativo = limpio.startsWith('-');
  limpio = limpio.replace(/-/g, '');

  const ultimoPunto = limpio.lastIndexOf('.');
  const ultimaComa = limpio.lastIndexOf(',');
  const ultimoSeparador = Math.max(ultimoPunto, ultimaComa);

  if (ultimoSeparador === -1) {
    const numero = Number(limpio);
    if (!Number.isFinite(numero)) return null;
    return negativo ? -numero : numero;
  }

  const entero = limpio.slice(0, ultimoSeparador).replace(/[.,]/g, '');
  const decimales = limpio.slice(ultimoSeparador + 1).replace(/[.,]/g, '');
  const numero = Number(`${entero || '0'}.${decimales}`);
  if (!Number.isFinite(numero)) return null;
  return negativo ? -numero : numero;
}

/** Valida que un monto sea un número finito mayor o igual a cero. */
export function esMontoValido(valor: number | null): valor is number {
  return valor !== null && Number.isFinite(valor) && valor >= 0;
}
