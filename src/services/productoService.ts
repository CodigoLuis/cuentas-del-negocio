import {
  actualizarCategoria,
  actualizarEstado,
  actualizarProducto,
  crearCategoriaProducto,
  crearEstado,
  crearProducto,
  desactivarCategoria,
  desactivarEstado,
  desactivarProducto,
  obtenerCategoriasProducto,
  obtenerCategoriasRegistradas,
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

export async function listarCategoriasRegistradas() {
  return obtenerCategoriasRegistradas();
}

export async function editarProducto(
  productoId: number,
  datos: { nombre: string; categoria?: string | null; unidadDefault?: string }
) {
  return actualizarProducto(productoId, datos);
}

export async function desactivarProductoCatalogo(productoId: number) {
  return desactivarProducto(productoId);
}

export async function editarEstado(estadoId: number, nombre: string) {
  return actualizarEstado(estadoId, nombre);
}

export async function desactivarEstadoCatalogo(estadoId: number) {
  return desactivarEstado(estadoId);
}

export async function editarCategoria(categoriaId: number, nombre: string) {
  return actualizarCategoria(categoriaId, nombre);
}

export async function desactivarCategoriaCatalogo(categoriaId: number) {
  return desactivarCategoria(categoriaId);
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
