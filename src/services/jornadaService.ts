import { listarCompras } from '../db/repositories/compraRepo';
import { listarGastosRango } from '../db/repositories/gastoRepo';
import { listarMermas } from '../db/repositories/mermaRepo';
import { obtenerFacturasVenta } from '../db/repositories/ventaRepo';
import { calcularGananciaNeta } from '../lib/rentabilidad';
import { diaLocal } from '../lib/rangoFechas';
import { requerirContexto } from './contextoService';

export interface JornadaResumen {
  desde: string;
  hasta: string;
  comprasCantidad: number;
  comprasTotalUsd: number;
  comprasPagadasUsd: number;
  comprasPorPagarUsd: number;
  gastosOperativosUsd: number;
  gastosPersonalesUsd: number;
  mermasUsd: number;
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
 * Resume compras, ventas y gastos de un rango de fechas.
 * La compra no se resta dos veces: para la ganancia se usa el costo FIFO de
 * lo vendido, no el total comprado.
 */
export async function calcularJornada(desde: string, hasta: string): Promise<JornadaResumen> {
  const contexto = await requerirContexto();
  const [compras, ventas, gastos, mermas] = await Promise.all([
    listarCompras(contexto.negocio.id, { desde, hasta }),
    obtenerFacturasVenta(contexto.negocio.id, { desde, hasta }),
    listarGastosRango(contexto.negocio.id, desde, hasta),
    listarMermas(contexto.negocio.id),
  ]);

  const comprasTotalUsd = redondear4(
    compras.reduce((acc, compra) => acc + (Number(compra.total) || 0), 0)
  );
  const comprasPagadasUsd = redondear4(
    compras.reduce(
      (acc, compra) => acc + Math.max(0, (Number(compra.total) || 0) - (Number(compra.saldo) || 0)),
      0
    )
  );
  const comprasPorPagarUsd = redondear4(
    compras.reduce((acc, compra) => acc + Math.max(0, Number(compra.saldo) || 0), 0)
  );

  const ventasTotalUsd = redondear4(
    ventas.reduce((acc, venta) => acc + (Number(venta.total) || 0), 0)
  );
  const ventasPorCobrarUsd = redondear4(
    ventas.reduce((acc, venta) => acc + Math.max(0, Number(venta.saldo) || 0), 0)
  );
  const ventasCobradasUsd = redondear4(Math.max(0, ventasTotalUsd - ventasPorCobrarUsd));
  const costoVendidoUsd = redondear4(
    ventas.reduce((acc, venta) => acc + (Number(venta.costo) || 0), 0)
  );
  const gananciaBrutaUsd = redondear4(ventasTotalUsd - costoVendidoUsd);

  const gastosOperativosUsd = redondear4(
    gastos
      .filter((gasto) => gasto.tipo === 'operativo')
      .reduce((acc, gasto) => acc + gasto.montoUsd, 0)
  );
  const gastosPersonalesUsd = redondear4(
    gastos
      .filter((gasto) => gasto.tipo === 'personal')
      .reduce((acc, gasto) => acc + gasto.montoUsd, 0)
  );

  const mermasUsd = redondear4(
    mermas
      .filter((merma) => {
        const dia = diaLocal(merma.fecha);
        return dia >= desde && dia <= hasta;
      })
      .reduce((acc, merma) => acc + merma.costoTotalUsd, 0)
  );

  const inversionUsd = redondear4(comprasTotalUsd + gastosOperativosUsd);
  const gananciaNetaUsd = calcularGananciaNeta(gananciaBrutaUsd, mermasUsd, gastosOperativosUsd);
  const margenPct =
    ventasTotalUsd > 0 ? Math.round((gananciaNetaUsd / ventasTotalUsd) * 10000) / 100 : 0;

  return {
    desde,
    hasta,
    comprasCantidad: compras.length,
    comprasTotalUsd,
    comprasPagadasUsd,
    comprasPorPagarUsd,
    gastosOperativosUsd,
    gastosPersonalesUsd,
    mermasUsd,
    inversionUsd,
    ventasCantidad: ventas.length,
    ventasTotalUsd,
    ventasCobradasUsd,
    ventasPorCobrarUsd,
    costoVendidoUsd,
    gananciaBrutaUsd,
    gananciaNetaUsd,
    margenPct,
  };
}
