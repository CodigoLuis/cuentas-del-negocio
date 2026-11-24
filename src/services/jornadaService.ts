import { listarCompras } from '../db/repositories/compraRepo';
import { gastosDelDia } from '../db/repositories/gastoRepo';
import { obtenerFacturasVenta } from '../db/repositories/ventaRepo';
import { requerirContexto } from './contextoService';
import { fechaEnRango, rangoDia } from '../lib/rangoFechas';

export interface JornadaResumen {
  fechaCompra: string;
  fechaVenta: string;
  comprasCantidad: number;
  comprasTotalUsd: number;
  comprasPagadasUsd: number;
  comprasPorPagarUsd: number;
  gastosOperativosUsd: number;
  gastosPersonalesUsd: number;
  inversionUsd: number;
  ventasCantidad: number;
  ventasTotalUsd: number;
  ventasCobradasUsd: number;
  ventasPorCobrarUsd: number;
  costoVendidoUsd: number;
  gananciaBrutaUsd: number;
  gananciaNetaUsd: number;
  margenPct: number;
}

function redondear4(valor: number): number {
  if (!Number.isFinite(valor)) return 0;
  return Math.round((valor + Number.EPSILON) * 10000) / 10000;
}

/**
 * Compara la inversión de la fecha de compra con las ventas de la fecha de
 * venta. La compra no se resta dos veces: para la ganancia se usa el costo
 * FIFO de lo vendido, no el total comprado.
 */
export async function calcularJornada(
  fechaCompra: string,
  fechaVenta: string
): Promise<JornadaResumen> {
  const contexto = await requerirContexto();
  const [compras, ventas, gastosCompra, gastosVenta] = await Promise.all([
    listarCompras(contexto.negocio.id),
    obtenerFacturasVenta(contexto.negocio.id),
    gastosDelDia(contexto.negocio.id, fechaCompra),
    gastosDelDia(contexto.negocio.id, fechaVenta),
  ]);

  const comprasDia = compras.filter((compra) => fechaEnRango(compra.fecha, rangoDia(fechaCompra)));
  const ventasDia = ventas.filter((venta) => fechaEnRango(venta.fecha, rangoDia(fechaVenta)));

  const comprasTotalUsd = redondear4(
    comprasDia.reduce((acc, compra) => acc + (Number(compra.total) || 0), 0)
  );
  const comprasPagadasUsd = redondear4(
    comprasDia.reduce(
      (acc, compra) => acc + Math.max(0, (Number(compra.total) || 0) - (Number(compra.saldo) || 0)),
      0
    )
  );
  const comprasPorPagarUsd = redondear4(
    comprasDia.reduce((acc, compra) => acc + Math.max(0, Number(compra.saldo) || 0), 0)
  );

  const ventasTotalUsd = redondear4(
    ventasDia.reduce((acc, venta) => acc + (Number(venta.total) || 0), 0)
  );
  const ventasPorCobrarUsd = redondear4(
    ventasDia.reduce((acc, venta) => acc + Math.max(0, Number(venta.saldo) || 0), 0)
  );
  const ventasCobradasUsd = redondear4(Math.max(0, ventasTotalUsd - ventasPorCobrarUsd));
  const costoVendidoUsd = redondear4(
    ventasDia.reduce((acc, venta) => acc + (Number(venta.costo) || 0), 0)
  );
  const gananciaBrutaUsd = redondear4(ventasTotalUsd - costoVendidoUsd);

  const mismoDia = fechaCompra === fechaVenta;
  const gastosOperativosUsd = redondear4(
    mismoDia ? gastosCompra.operativosUsd : gastosCompra.operativosUsd + gastosVenta.operativosUsd
  );
  const gastosPersonalesUsd = redondear4(
    mismoDia ? gastosCompra.personalesUsd : gastosCompra.personalesUsd + gastosVenta.personalesUsd
  );

  const inversionUsd = redondear4(comprasTotalUsd + gastosOperativosUsd);
  const gananciaNetaUsd = redondear4(gananciaBrutaUsd - gastosOperativosUsd);
  const margenPct =
    ventasTotalUsd > 0 ? Math.round((gananciaNetaUsd / ventasTotalUsd) * 10000) / 100 : 0;

  return {
    fechaCompra,
    fechaVenta,
    comprasCantidad: comprasDia.length,
    comprasTotalUsd,
    comprasPagadasUsd,
    comprasPorPagarUsd,
    gastosOperativosUsd,
    gastosPersonalesUsd,
    inversionUsd,
    ventasCantidad: ventasDia.length,
    ventasTotalUsd,
    ventasCobradasUsd,
    ventasPorCobrarUsd,
    costoVendidoUsd,
    gananciaBrutaUsd,
    gananciaNetaUsd,
    margenPct,
  };
}
