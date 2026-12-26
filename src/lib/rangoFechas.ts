/** Rango de fechas seleccionado para exportar un reporte. */
export interface RangoExportacion {
  /** Fecha inicial en `aaaa-mm-dd`, o `null` para sin límite. */
  desde: string | null;
  /** Fecha final en `aaaa-mm-dd`, o `null` para sin límite. */
  hasta: string | null;
  /** Nombre legible del rango: “Este mes”, “Personalizado”, etc. */
  etiqueta: string;
}

function fechaLocal(fecha: Date): string {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

/** Convierte ISO con hora o `aaaa-mm-dd` a la fecha local `aaaa-mm-dd`. */
export function diaLocal(fecha: string): string {
  if (fecha.length === 10) return fecha;
  const valor = new Date(fecha);
  if (Number.isNaN(valor.getTime())) return '';
  return fechaLocal(valor);
}

/** Rango sin límites: todo el historial. */
export function rangoTodo(): RangoExportacion {
  return { desde: null, hasta: null, etiqueta: 'Todo el historial' };
}

/** Desde el 1 de enero del año actual hasta hoy. */
export function rangoAnioActual(hoy = new Date()): RangoExportacion {
  return {
    desde: `${hoy.getFullYear()}-01-01`,
    hasta: fechaLocal(hoy),
    etiqueta: 'Este año',
  };
}

/** Desde el día 1 del mes actual hasta hoy. */
export function rangoMesActual(hoy = new Date()): RangoExportacion {
  const mes = String(hoy.getMonth() + 1).padStart(2, '0');
  return {
    desde: `${hoy.getFullYear()}-${mes}-01`,
    hasta: fechaLocal(hoy),
    etiqueta: 'Este mes',
  };
}

/** Desde el lunes de la semana actual hasta hoy. */
export function rangoSemanaActual(hoy = new Date()): RangoExportacion {
  const diaSemana = hoy.getDay();
  const desplazamiento = diaSemana === 0 ? 6 : diaSemana - 1;
  const lunes = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - desplazamiento);
  return {
    desde: fechaLocal(lunes),
    hasta: fechaLocal(hoy),
    etiqueta: 'Esta semana',
  };
}

/** Desde el primer día del trimestre actual hasta hoy. */
export function rangoTrimestreActual(hoy = new Date()): RangoExportacion {
  const trimestre = Math.floor(hoy.getMonth() / 3);
  const inicio = new Date(hoy.getFullYear(), trimestre * 3, 1);
  return {
    desde: fechaLocal(inicio),
    hasta: fechaLocal(hoy),
    etiqueta: 'Este trimestre',
  };
}

/** Rango definido por el usuario. */
export function rangoPersonalizado(desde: string, hasta: string): RangoExportacion {
  return { desde, hasta, etiqueta: 'Personalizado' };
}

/** Un solo día: desde y hasta la misma fecha. */
export function rangoDia(fecha: string): RangoExportacion {
  return { desde: fecha, hasta: fecha, etiqueta: 'Día seleccionado' };
}

/**
 * Indica si una fecha cae dentro del rango.
 * Acepta ISO con hora o una fecha simple `aaaa-mm-dd`.
 */
export function fechaEnRango(fecha: string | null | undefined, rango: RangoExportacion): boolean {
  if (!fecha) return false;

  const dia = diaLocal(fecha);
  if (!dia) return false;
  if (rango.desde && dia < rango.desde) return false;
  if (rango.hasta && dia > rango.hasta) return false;
  return true;
}

/** Texto corto con los límites del rango, en formato `aaaa-mm-dd`. */
export function descripcionRango(rango: RangoExportacion): string {
  if (!rango.desde && !rango.hasta) return 'Sin límite de fechas';
  if (rango.desde && rango.hasta) return `${rango.desde} a ${rango.hasta}`;
  if (rango.desde) return `Desde ${rango.desde}`;
  return `Hasta ${rango.hasta}`;
}
