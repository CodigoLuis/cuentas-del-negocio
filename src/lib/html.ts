/** Escapa texto para insertarlo dentro de HTML sin romper etiquetas. */
export function escaparHtml(valor: unknown): string {
  return String(valor ?? '').replace(/[&<>"']/g, (caracter) => {
    switch (caracter) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      case "'":
        return '&#39;';
      default:
        return caracter;
    }
  });
}

/** Escapa texto y conserva los saltos de línea como `<br/>`. */
export function textoHtml(valor: unknown): string {
  return escaparHtml(valor).replace(/\r?\n/g, '<br/>');
}
