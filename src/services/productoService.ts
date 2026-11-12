import {
  crearCategoriaProducto,
  crearEstado,
  crearProducto,
  obtenerCategoriasProducto,
  obtenerEstadosProducto,
  obtenerProductoPorId,
  obtenerProductosConStock,
  obtenerStockProducto,
} from '../db/repositories/productoRepo';

export async function listarCatalogo() {
  return obtenerProductosConStock();
}

export async function listarEstados() {
  return obtenerEstadosProducto();
}

export async function listarCategorias() {
  return obtenerCategoriasProducto();
}

export async function registrarCategoria(nombre: string) {
  if (!nombre.trim()) throw new Error('El nombre de la categoría es obligatorio.');
  return crearCategoriaProducto(nombre);
}

export async function registrarProducto(datos: {
  nombre: string;
  categoria?: string;
  unidadDefault?: string;
}) {
  if (!datos.nombre.trim()) throw new Error('El nombre del producto es obligatorio.');
  return crearProducto(datos);
}

export async function registrarEstado(nombre: string) {
  if (!nombre.trim()) throw new Error('El nombre del estado es obligatorio.');
  return crearEstado(nombre);
}

export async function stockDeProducto(productoId: number) {
  return obtenerStockProducto(productoId);
}

export async function productoPorId(productoId: number) {
  return obtenerProductoPorId(productoId);
}
