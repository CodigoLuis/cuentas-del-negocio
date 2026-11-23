export interface FacturaEstadoCuenta {
  id: number;
  numeroFactura: string | null;
  tipo: string;
  fechaEmision: string;
  totalUsd: number;
  saldoUsd: number;
  estado: string;
  metodoPago: string | null;
}

export interface TotalesEstadoCuenta {
  totalUsd: number;
  pagadoUsd: number;
  saldoUsd: number;
}

function redondear4(valor: number): number {
  if (!Number.isFinite(valor)) return 0;
  return Math.round((valor + Number.EPSILON) * 10000) / 10000;
}

/** Suma los totales de las facturas seleccionadas para el estado de cuenta. */
export function totalesEstadoCuenta(facturas: FacturaEstadoCuenta[]): TotalesEstadoCuenta {
  const totalUsd = redondear4(
    facturas.reduce((acc, factura) => acc + (Number(factura.totalUsd) || 0), 0)
  );
  const saldoUsd = redondear4(
    facturas.reduce((acc, factura) => acc + Math.max(0, Number(factura.saldoUsd) || 0), 0)
  );
  return {
    totalUsd,
    saldoUsd,
    pagadoUsd: redondear4(Math.max(0, totalUsd - saldoUsd)),
  };
}
