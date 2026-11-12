/** Limpia un nombre de archivo para usarlo en la caché de la app. */
export function nombreSeguro(valor: string, fallback = 'archivo'): string {
  const limpio = valor
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100);

  return limpio || fallback;
}

/**
 * Limpia solo los caracteres inválidos de un nombre visible.
 * Conserva espacios, paréntesis, acentos y puntos para que el archivo
 * compartido tenga un nombre legible.
 */
export function nombreArchivoVisible(valor: string, fallback = 'archivo'): string {
  const limpio = valor
    .replace(/[\\/:*?"<>|\u0000-\u001F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);

  return limpio || fallback;
}
