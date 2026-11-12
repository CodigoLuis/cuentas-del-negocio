import {
  actualizarPersona,
  crearPersona,
  listarPersonasConSaldo,
  obtenerDueno,
  obtenerFacturasPersona,
  obtenerPersona,
  obtenerSaldosPersona,
  type TipoPersonaFiltro,
} from '../db/repositories/personaRepo';

export interface DatosPersona {
  nombre: string;
  telefono?: string | null;
  documentoId?: string | null;
  email?: string | null;
  direccion?: string | null;
  esCliente: boolean;
  esProveedor: boolean;
}

export async function listarPersonas(filtro: TipoPersonaFiltro = 'todos') {
  return listarPersonasConSaldo(filtro);
}

export async function registrarPersona(datos: DatosPersona) {
  return crearPersona(datos);
}

export async function editarPersona(personaId: number, datos: DatosPersona) {
  return actualizarPersona(personaId, datos);
}

export async function personaPorId(personaId: number) {
  return obtenerPersona(personaId);
}

export async function duenoDelNegocio() {
  return obtenerDueno();
}

export async function saldosDePersona(personaId: number) {
  return obtenerSaldosPersona(personaId);
}

export async function facturasDePersona(personaId: number) {
  return obtenerFacturasPersona(personaId);
}
