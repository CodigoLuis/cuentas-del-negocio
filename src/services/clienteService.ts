import { obtenerClientes, crearPersona } from '../db/repositories/personaRepo';

export async function listarClientes() {
  return await obtenerClientes();
}

export async function registrarCliente(nombre: string, telefono?: string, documentoId?: string) {
  if (!nombre.trim()) {
    throw new Error('El nombre es obligatorio');
  }

  return await crearPersona({
    nombre,
    telefono,
    documentoId,
    esCliente: true,
    esProveedor: false,
  });
}
