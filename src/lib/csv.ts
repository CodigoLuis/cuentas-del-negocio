export type CeldaCsv = string | number | null | undefined;

function numeroCsv(valor: number, decimales = 2): string {
  if (!Number.isFinite(valor)) return '0';
  return new Intl.NumberFormat('es-VE', {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  }).format(valor);
}

function celdaCsv(valor: CeldaCsv): string {
  if (typeof valor === 'number') return numeroCsv(valor);
  const texto = String(valor ?? '');
  return `"${texto.replace(/"/g, '""')}"`;
}

/**
 * Genera un CSV compatible con Excel en español.
 *
 * Usa punto y coma como separador y coma decimal. Incluye BOM para que Excel
 * reconozca correctamente los acentos.
 */
export function generarCsv(filas: CeldaCsv[][]): string {
  const contenido = filas.map((fila) => fila.map(celdaCsv).join(';')).join('\r\n');
  return `\uFEFF${contenido}`;
}
