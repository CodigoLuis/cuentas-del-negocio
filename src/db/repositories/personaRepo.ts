import { and, desc, eq, sql, type SQL } from 'drizzle-orm';
import { db } from '../client';
import { factura, persona } from '../schema';
import { expresionSaldoFactura } from './facturaSql';

export type Persona = typeof persona.$inferSelect;
export type TipoPersonaFiltro = 'todos' | 'clientes' | 'proveedores';

export interface PersonaConSaldo extends Persona {
  saldoPorCobrar: number;
  saldoPorPagar: number;
  cantidadFacturas: number;
  facturasPagadas: number;
  facturasPendientes: number;
  facturasVencidas: number;
  ventasPagadas: number;
  ventasPendientes: number;
  ventasVencidas: number;
  comprasPagadas: number;
  comprasPendientes: number;
  comprasVencidas: number;
}

export interface SaldosPersona {
  saldoPorCobrar: number;
  saldoPorPagar: number;
}

function expresionSaldo(tipo: 'venta' | 'compra') {
  return sql<number>`COALESCE((
    SELECT SUM(${expresionSaldoFactura('f')})
    FROM factura f
    WHERE f.persona_id = persona.id
      AND f.tipo = ${tipo}
      AND f.estado <> 'anulada'
  ), 0)`;
}

function expresionConteoFacturas(
  tipo: 'venta' | 'compra',
  estado: 'pagada' | 'pendiente' | 'vencida'
) {
  const filtroEstado =
    estado === 'pagada'
      ? sql`f.estado = 'pagada'`
      : estado === 'pendiente'
        ? sql`f.estado <> 'pagada' AND f.estado <> 'anulada'`
        : sql`f.estado <> 'pagada' AND f.estado <> 'anulada' AND f.fecha_vencimiento IS NOT NULL AND date(f.fecha_vencimiento, 'localtime') < date('now', 'localtime')`;

  return sql<number>`COALESCE((
    SELECT COUNT(*)
    FROM factura f
    WHERE f.persona_id = persona.id
      AND f.tipo = ${tipo}
      AND ${filtroEstado}
  ), 0)`;
}

/** Clientes activos. */
export async function obtenerClientes(): Promise<Persona[]> {
  return db
    .select()
    .from(persona)
    .where(and(eq(persona.esCliente, true), eq(persona.activo, true)))
    .orderBy(persona.nombre);
}

/** Proveedores activos. */
export async function obtenerProveedores(): Promise<Persona[]> {
  return db
    .select()
    .from(persona)
    .where(and(eq(persona.esProveedor, true), eq(persona.activo, true)))
    .orderBy(persona.nombre);
}

/** Persona dueña del negocio, aunque no sea cliente ni proveedor. */
export async function obtenerDueno(): Promise<Persona | null> {
  const filas = await db
    .select()
    .from(persona)
    .where(and(eq(persona.esDueno, true), eq(persona.activo, true)))
    .limit(1);
  return filas[0] ?? null;
}

/** Directorio de personas con sus saldos pendientes. */
export async function listarPersonasConSaldo(
  filtro: TipoPersonaFiltro = 'todos',
  incluirInactivas = false
): Promise<PersonaConSaldo[]> {
  const condiciones: SQL[] = [sql`1 = 1`];
  if (!incluirInactivas) condiciones.push(eq(persona.activo, true));
  if (filtro === 'clientes') condiciones.push(eq(persona.esCliente, true));
  if (filtro === 'proveedores') condiciones.push(eq(persona.esProveedor, true));

  const filas = await db
    .select({
      id: persona.id,
      nombre: persona.nombre,
      documentoId: persona.documentoId,
      telefono: persona.telefono,
      email: persona.email,
      direccion: persona.direccion,
      esCliente: persona.esCliente,
      esProveedor: persona.esProveedor,
      esDueno: persona.esDueno,
      activo: persona.activo,
      creadoEn: persona.creadoEn,
      saldoPorCobrar: expresionSaldo('venta'),
      saldoPorPagar: expresionSaldo('compra'),
      ventasPagadas: expresionConteoFacturas('venta', 'pagada'),
      ventasPendientes: expresionConteoFacturas('venta', 'pendiente'),
      ventasVencidas: expresionConteoFacturas('venta', 'vencida'),
      comprasPagadas: expresionConteoFacturas('compra', 'pagada'),
      comprasPendientes: expresionConteoFacturas('compra', 'pendiente'),
      comprasVencidas: expresionConteoFacturas('compra', 'vencida'),
    })
    .from(persona)
    .where(and(...condiciones))
    .orderBy(persona.nombre);

  return filas.map((fila) => {
    const ventasPagadas = Number(fila.ventasPagadas) || 0;
    const ventasPendientes = Number(fila.ventasPendientes) || 0;
    const ventasVencidas = Number(fila.ventasVencidas) || 0;
    const comprasPagadas = Number(fila.comprasPagadas) || 0;
    const comprasPendientes = Number(fila.comprasPendientes) || 0;
    const comprasVencidas = Number(fila.comprasVencidas) || 0;

    return {
      ...fila,
      saldoPorCobrar: Number(fila.saldoPorCobrar) || 0,
      saldoPorPagar: Number(fila.saldoPorPagar) || 0,
      ventasPagadas,
      ventasPendientes,
      ventasVencidas,
      comprasPagadas,
      comprasPendientes,
      comprasVencidas,
      facturasPagadas: ventasPagadas + comprasPagadas,
      facturasPendientes: ventasPendientes + comprasPendientes,
      facturasVencidas: ventasVencidas + comprasVencidas,
      cantidadFacturas: ventasPagadas + ventasPendientes + comprasPagadas + comprasPendientes,
    };
  });
}

/** Crea una persona que puede ser cliente, proveedor o ambos. */
export async function crearPersona(datos: {
  nombre: string;
  telefono?: string | null;
  documentoId?: string | null;
  email?: string | null;
  direccion?: string | null;
  esCliente: boolean;
  esProveedor: boolean;
}): Promise<Persona> {
  const nombre = datos.nombre.trim();
  if (!nombre) throw new Error('El nombre es obligatorio.');
  if (!datos.esCliente && !datos.esProveedor) {
    throw new Error('Debes indicar si la persona es cliente, proveedor o ambos.');
  }

  const [nuevaPersona] = await db
    .insert(persona)
    .values({
      nombre,
      telefono: datos.telefono?.trim() || null,
      documentoId: datos.documentoId?.trim() || null,
      email: datos.email?.trim() || null,
      direccion: datos.direccion?.trim() || null,
      esCliente: datos.esCliente,
      esProveedor: datos.esProveedor,
      esDueno: false,
      activo: true,
      creadoEn: new Date().toISOString(),
    })
    .returning();

  return nuevaPersona;
}

/** Actualiza los datos de una persona existente. */
export async function actualizarPersona(
  personaId: number,
  datos: {
    nombre: string;
    telefono?: string | null;
    documentoId?: string | null;
    email?: string | null;
    direccion?: string | null;
    esCliente: boolean;
    esProveedor: boolean;
  }
): Promise<Persona> {
  const nombre = datos.nombre.trim();
  if (!nombre) throw new Error('El nombre es obligatorio.');
  if (!datos.esCliente && !datos.esProveedor) {
    throw new Error('Debes indicar si la persona es cliente, proveedor o ambos.');
  }

  const [actualizada] = await db
    .update(persona)
    .set({
      nombre,
      telefono: datos.telefono?.trim() || null,
      documentoId: datos.documentoId?.trim() || null,
      email: datos.email?.trim() || null,
      direccion: datos.direccion?.trim() || null,
      esCliente: datos.esCliente,
      esProveedor: datos.esProveedor,
    })
    .where(eq(persona.id, personaId))
    .returning();

  if (!actualizada) throw new Error('No se encontró la persona a actualizar.');
  return actualizada;
}

/** Obtiene una persona por id. */
export async function obtenerPersona(personaId: number): Promise<Persona | null> {
  const filas = await db.select().from(persona).where(eq(persona.id, personaId)).limit(1);
  return filas[0] ?? null;
}

/** Saldos pendientes de una persona. */
export async function obtenerSaldosPersona(personaId: number): Promise<SaldosPersona> {
  const filas = await db
    .select({
      saldoPorCobrar: expresionSaldo('venta'),
      saldoPorPagar: expresionSaldo('compra'),
    })
    .from(persona)
    .where(eq(persona.id, personaId))
    .limit(1);

  return {
    saldoPorCobrar: Number(filas[0]?.saldoPorCobrar) || 0,
    saldoPorPagar: Number(filas[0]?.saldoPorPagar) || 0,
  };
}

/** Facturas de una persona con su saldo pendiente. */
export async function obtenerFacturasPersona(personaId: number) {
  return db
    .select({
      id: factura.id,
      numeroFactura: factura.numeroFactura,
      tipo: factura.tipo,
      fechaEmision: factura.fechaEmision,
      fechaVencimiento: factura.fechaVencimiento,
      totalUsd: factura.totalUsd,
      estado: factura.estado,
      metodoPago: factura.metodoPago,
      saldoUsd: expresionSaldoFactura(),
      costoUsd: sql<number>`COALESCE((
        SELECT SUM(fi.cantidad * fi.costo_unitario_usd)
        FROM factura_item fi
        WHERE fi.factura_id = factura.id
      ), 0)`,
    })
    .from(factura)
    .where(and(eq(factura.personaId, personaId), sql`factura.estado <> 'anulada'`))
    .orderBy(desc(factura.fechaEmision));
}
