import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { backupDatabaseAsync, deleteDatabaseAsync, openDatabaseAsync } from 'expo-sqlite';
import * as Sharing from 'expo-sharing';
import { db } from '../db/client';

const NOMBRE_COPIA_PREVIA = 'cuentas_del_negocio_antes_restaurar.db';

const TABLAS_REQUERIDAS = [
  'negocio',
  'persona',
  'tasa_cambio',
  'producto_base',
  'estado_producto',
  'categoria_producto',
  'factura',
  'factura_item',
  'lote_consumo',
  'abono',
  'pedido',
  'pedido_item',
  'merma',
  'gasto_operativo',
  'gasto_personal',
  'caja_movimiento',
  'conversion_moneda',
];

type BaseDatos = Awaited<ReturnType<typeof openDatabaseAsync>>;

export interface CopiaSeleccionada {
  uri: string;
  nombre: string;
  tamano?: number;
}

export type DestinoCopia = 'compartir' | 'carpeta';

export interface ResultadoCopia {
  uri: string;
  destino: DestinoCopia;
  nombre: string;
}

/**
 * Crea una copia consistente de la base SQLite y la guarda en una carpeta
 * elegida por el usuario o la comparte con el sistema.
 */
export async function exportarCopiaBaseDatos(
  destino: DestinoCopia = 'compartir'
): Promise<ResultadoCopia> {
  const directorio = Paths.cache.uri.replace(/^file:\/\//, '');
  const nombre = `cuentas-del-negocio-${Date.now()}.db`;
  const baseDestino = await openDatabaseAsync(nombre, { useNewConnection: true }, directorio);

  try {
    await backupDatabaseAsync({
      sourceDatabase: db.$client,
      destDatabase: baseDestino,
    });
  } catch (error) {
    await baseDestino.closeAsync().catch(() => {});
    throw error;
  }

  await baseDestino.closeAsync();
  const uri = baseDestino.databasePath.startsWith('file://')
    ? baseDestino.databasePath
    : `file://${baseDestino.databasePath}`;

  if (destino === 'carpeta') {
    const carpeta = await Directory.pickDirectoryAsync();
    const archivoOrigen = new File(uri);
    const nombreAlternativo = `${nombre.replace(/\.db$/i, '')}-${Date.now()}.db`;

    let archivoDestino: File | null = null;
    for (const candidato of [nombre, nombreAlternativo]) {
      try {
        archivoDestino = carpeta.createFile(candidato, 'application/octet-stream');
        break;
      } catch {
        // Si ya existe una carpeta o archivo con ese nombre, se intenta otro.
      }
    }

    if (!archivoDestino) {
      throw new Error('No se pudo crear el archivo en la carpeta seleccionada.');
    }

    const contenido = await archivoOrigen.bytes();
    archivoDestino.write(contenido);

    return { uri: archivoDestino.uri, destino, nombre: archivoDestino.name };
  }

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Este dispositivo no permite compartir archivos.');
  }

  await Sharing.shareAsync(uri, {
    mimeType: 'application/octet-stream',
    dialogTitle: 'Guardar copia de seguridad',
    UTI: 'public.database',
  });

  return { uri, destino, nombre };
}

/** Abre el selector del sistema para elegir un archivo `.db` de respaldo. */
export async function seleccionarCopiaBaseDatos(): Promise<CopiaSeleccionada | null> {
  const resultado = await DocumentPicker.getDocumentAsync({
    type: '*/*',
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (resultado.canceled) return null;

  const asset = resultado.assets?.[0];
  if (!asset) throw new Error('No se seleccionó ningún archivo.');
  if (asset.size !== undefined && asset.size <= 0) {
    throw new Error('El archivo seleccionado está vacío.');
  }

  return { uri: asset.uri, nombre: asset.name, tamano: asset.size };
}

/**
 * Restaura una copia seleccionada.
 *
 * Antes de reemplazar la base actual se crea una copia interna de seguridad.
 * Si la restauración falla, se intenta volver a la copia previa.
 */
export async function restaurarCopiaBaseDatos(
  copia: CopiaSeleccionada
): Promise<{ copiaPrevia: string }> {
  const { directorio, nombre } = separarRutaLocal(copia.uri);
  const origen = await openDatabaseAsync(nombre, { useNewConnection: true }, directorio);

  try {
    await validarCopia(origen);

    if (await db.$client.isInTransactionAsync()) {
      throw new Error('Hay una operación en curso. Espera un momento e inténtalo de nuevo.');
    }

    const copiaPrevia = await crearCopiaInterna(NOMBRE_COPIA_PREVIA);

    try {
      await backupDatabaseAsync({
        sourceDatabase: origen,
        destDatabase: db.$client,
      });

      const integridad = await db.$client.getFirstAsync<{ integrity_check: string }>(
        'PRAGMA integrity_check'
      );
      if (integridad?.integrity_check !== 'ok') {
        throw new Error('La restauración dejó la base de datos inconsistente.');
      }
    } catch (error) {
      try {
        await restaurarCopiaInterna(NOMBRE_COPIA_PREVIA);
      } catch (errorRecuperacion) {
        console.error('No se pudo recuperar la copia previa:', errorRecuperacion);
      }
      throw error;
    }

    return { copiaPrevia };
  } finally {
    await origen.closeAsync().catch(() => {});
  }
}

async function crearCopiaInterna(nombre: string): Promise<string> {
  try {
    await deleteDatabaseAsync(nombre);
  } catch {
    // La copia anterior no existe o no se puede borrar; se intenta crear igual.
  }

  const destino = await openDatabaseAsync(nombre, { useNewConnection: true });
  try {
    await backupDatabaseAsync({
      sourceDatabase: db.$client,
      destDatabase: destino,
    });
  } catch (error) {
    await destino.closeAsync().catch(() => {});
    await deleteDatabaseAsync(nombre).catch(() => {});
    throw error;
  }

  await destino.closeAsync();
  return destino.databasePath;
}

async function restaurarCopiaInterna(nombre: string) {
  const previa = await openDatabaseAsync(nombre, { useNewConnection: true });
  try {
    await backupDatabaseAsync({
      sourceDatabase: previa,
      destDatabase: db.$client,
    });
  } finally {
    await previa.closeAsync().catch(() => {});
  }
}

async function validarCopia(origen: BaseDatos) {
  const integridad = await origen.getFirstAsync<{ integrity_check: string }>(
    'PRAGMA integrity_check'
  );
  if (integridad?.integrity_check !== 'ok') {
    throw new Error('El archivo no es una base SQLite válida o está dañado.');
  }

  const tablas = await origen.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table'"
  );
  const nombres = new Set(tablas.map((tabla) => tabla.name));
  const faltantes = TABLAS_REQUERIDAS.filter((tabla) => !nombres.has(tabla));
  if (faltantes.length > 0) {
    throw new Error(
      `La copia no parece ser de Cuentas del Negocio. Faltan tablas: ${faltantes.join(', ')}.`
    );
  }

  const columnas = await origen.getAllAsync<{ name: string }>('PRAGMA table_info(factura)');
  if (!columnas.some((columna) => columna.name === 'metodo_pago')) {
    throw new Error(
      'La copia es de una versión anterior de la app. Actualiza la app y vuelve a generar el respaldo.'
    );
  }
}

function separarRutaLocal(uri: string): { directorio: string; nombre: string } {
  if (!uri.startsWith('file://')) {
    throw new Error('No se pudo preparar el archivo seleccionado.');
  }

  let ruta: string;
  try {
    ruta = decodeURIComponent(uri.replace(/^file:\/\//, ''));
  } catch {
    ruta = uri.replace(/^file:\/\//, '');
  }

  const corte = ruta.lastIndexOf('/');
  if (corte <= 0) throw new Error('No se pudo leer la ruta del archivo seleccionado.');

  return {
    directorio: ruta.slice(0, corte),
    nombre: ruta.slice(corte + 1),
  };
}
