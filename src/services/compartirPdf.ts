import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { nombreArchivoVisible } from '../lib/archivos';

/**
 * Genera un PDF desde HTML y lo comparte.
 *
 * Se genera en base64 y se escribe directamente en `Paths.cache` para evitar
 * el error de permisos `READ` que ocurre al copiar el archivo temporal de
 * `expo-print` en Android 11+.
 */
export async function generarYCompartirPdf(
  html: string,
  nombreArchivo: string,
  titulo: string
): Promise<string> {
  const { base64 } = await Print.printToFileAsync({ html, base64: true });
  if (!base64) throw new Error('No se pudo generar el PDF.');

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Este dispositivo no permite compartir archivos.');
  }

  const destino = new File(Paths.cache, nombreArchivoVisible(nombreArchivo));
  if (destino.exists) {
    await destino.delete();
  }
  await destino.write(base64, { encoding: 'base64' });

  await Sharing.shareAsync(destino.uri, {
    mimeType: 'application/pdf',
    dialogTitle: titulo,
    UTI: 'com.adobe.pdf',
  });

  return destino.uri;
}
