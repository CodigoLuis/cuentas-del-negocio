/**
 * Generador mínimo de archivos XLSX (Excel) sin dependencias externas.
 *
 * Construye el paquete OOXML y lo empaqueta en un ZIP con entradas "stored"
 * (sin compresión). El resultado se devuelve en base64 para escribirlo con
 * `expo-file-system` y compartirlo con `expo-sharing`.
 *
 * Soporta varias hojas, encabezados con estilo, fila de totales, congelado de
 * la fila de encabezado, autofiltro y formatos de moneda/número.
 */

export type TipoCelda = 'texto' | 'moneda' | 'numero' | 'cantidad' | 'entero' | 'centro';

export interface CeldaEspecial {
  valor: string | number;
  tipo: TipoCelda;
}

export type CeldaXlsx = string | number | null | undefined | CeldaEspecial;

export interface ColumnaXlsx {
  titulo: string;
  ancho?: number;
  tipo?: TipoCelda;
}

export interface HojaXlsx {
  nombre: string;
  columnas: ColumnaXlsx[];
  filas: CeldaXlsx[][];
  /** Fila de totales al final, con el mismo orden de columnas. */
  total?: CeldaXlsx[];
  congelarFila?: boolean;
  autofiltro?: boolean;
}

export interface LibroXlsx {
  titulo?: string;
  hojas: HojaXlsx[];
}

const XML_DECLARACION = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const ALFABETO_BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const ESTILOS_CELDA: Record<TipoCelda, [number, number]> = {
  texto: [2, 6],
  centro: [5, 6],
  moneda: [3, 7],
  numero: [4, 8],
  cantidad: [11, 12],
  entero: [9, 10],
};

function escaparXml(valor: string): string {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function limpiarTexto(valor: string): string {
  return valor.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

function normalizarCelda(
  celda: CeldaXlsx,
  tipoColumna: TipoCelda
): { valor: string | number; tipo: TipoCelda } {
  if (celda === null || celda === undefined) return { valor: '', tipo: 'texto' };

  if (typeof celda === 'object') {
    const tipo = celda.tipo;
    if (tipo === 'moneda' || tipo === 'numero' || tipo === 'cantidad' || tipo === 'entero') {
      const numero = Number(celda.valor);
      if (Number.isFinite(numero)) return { valor: numero, tipo };
    }
    return {
      valor: limpiarTexto(String(celda.valor)),
      tipo: tipo === 'centro' ? 'centro' : 'texto',
    };
  }

  if (
    tipoColumna === 'moneda' ||
    tipoColumna === 'numero' ||
    tipoColumna === 'cantidad' ||
    tipoColumna === 'entero'
  ) {
    const numero = Number(celda);
    if (Number.isFinite(numero)) return { valor: numero, tipo: tipoColumna };
  }

  return {
    valor: limpiarTexto(String(celda)),
    tipo: tipoColumna === 'centro' ? 'centro' : 'texto',
  };
}

function longitudCelda(celda: CeldaXlsx, tipoColumna: TipoCelda): number {
  if (celda === null || celda === undefined) return 0;
  const { valor, tipo } = normalizarCelda(celda, tipoColumna);
  if (typeof valor === 'number') {
    if (tipo === 'moneda') return valor.toFixed(4).length + 2;
    if (tipo === 'cantidad') return valor.toFixed(2).length;
    return String(valor).length;
  }
  return String(valor).length;
}

/** Convierte un índice de columna (0) a letra de Excel: 0 → A, 26 → AA. */
function letraColumna(indice: number): string {
  let numero = indice + 1;
  let letra = '';
  while (numero > 0) {
    const resto = (numero - 1) % 26;
    letra = String.fromCharCode(65 + resto) + letra;
    numero = Math.floor((numero - 1) / 26);
  }
  return letra;
}

function nombreHojaValido(nombre: string, usados: Set<string>): string {
  const base =
    nombre
      .replace(/[\\/?*[\]:]/g, ' ')
      .trim()
      .slice(0, 31) || 'Hoja';
  let candidato = base;
  let indice = 2;
  while (usados.has(candidato.toLowerCase())) {
    const sufijo = ` (${indice})`;
    candidato = `${base.slice(0, 31 - sufijo.length)}${sufijo}`;
    indice += 1;
  }
  usados.add(candidato.toLowerCase());
  return candidato;
}

function celdaXml(
  referencia: string,
  celda: CeldaXlsx,
  tipoColumna: TipoCelda,
  esTotal: boolean
): string {
  const { valor, tipo } = normalizarCelda(celda, tipoColumna);
  if (valor === '' || valor === null || valor === undefined) return '';

  const estilo = ESTILOS_CELDA[tipo][esTotal ? 1 : 0];

  if (typeof valor === 'number') {
    return `<c r="${referencia}" s="${estilo}"><v>${valor}</v></c>`;
  }

  return `<c r="${referencia}" s="${estilo}" t="inlineStr"><is><t xml:space="preserve">${escaparXml(
    valor
  )}</t></is></c>`;
}

function filaEncabezadoXml(columnas: ColumnaXlsx[]): string {
  const celdas = columnas
    .map((columna, indice) => {
      const referencia = `${letraColumna(indice)}1`;
      return `<c r="${referencia}" s="1" t="inlineStr"><is><t xml:space="preserve">${escaparXml(
        columna.titulo
      )}</t></is></c>`;
    })
    .join('');
  return `<row r="1" ht="24" customHeight="1">${celdas}</row>`;
}

function filaXml(
  numeroFila: number,
  celdas: CeldaXlsx[],
  columnas: ColumnaXlsx[],
  esTotal: boolean
): string {
  const partes: string[] = [];
  for (let indice = 0; indice < celdas.length; indice += 1) {
    const columna = columnas[indice];
    if (!columna) continue;
    const referencia = `${letraColumna(indice)}${numeroFila}`;
    const celda = celdaXml(referencia, celdas[indice], columna.tipo ?? 'texto', esTotal);
    if (celda) partes.push(celda);
  }
  const altura = esTotal ? ' ht="22" customHeight="1"' : '';
  return `<row r="${numeroFila}"${altura}>${partes.join('')}</row>`;
}

function construirHoja(hoja: HojaXlsx): string {
  const filas = hoja.filas;
  const total = hoja.total;
  const numeroFilas = 1 + filas.length + (total ? 1 : 0);
  const ultimaColumna = letraColumna(Math.max(0, hoja.columnas.length - 1));
  const dimension = `A1:${ultimaColumna}${Math.max(1, numeroFilas)}`;

  const anchos = hoja.columnas.map((columna, indice) => {
    let maximo = columna.titulo.length;
    for (const fila of filas) {
      maximo = Math.max(maximo, longitudCelda(fila[indice], columna.tipo ?? 'texto'));
    }
    if (total) {
      maximo = Math.max(maximo, longitudCelda(total[indice], columna.tipo ?? 'texto'));
    }
    return Math.min(60, Math.max(columna.ancho ?? 12, maximo + 2));
  });

  const cols = anchos
    .map(
      (ancho, indice) =>
        `<col min="${indice + 1}" max="${indice + 1}" width="${ancho}" customWidth="1"/>`
    )
    .join('');

  const encabezado = filaEncabezadoXml(hoja.columnas);
  const cuerpo = filas.map((fila, indice) => filaXml(indice + 2, fila, hoja.columnas, false));
  const filaTotal = total ? filaXml(numeroFilas, total, hoja.columnas, true) : '';

  const congelar = hoja.congelarFila !== false;
  const vistas = congelar
    ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>'
    : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';

  const autofiltro =
    hoja.autofiltro && filas.length > 0
      ? `<autoFilter ref="A1:${ultimaColumna}${filas.length + 1}"/>`
      : '';

  return `${XML_DECLARACION}
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<dimension ref="${dimension}"/>
${vistas}
<sheetFormatPr defaultRowHeight="15"/>
<cols>${cols}</cols>
<sheetData>${[encabezado, ...cuerpo, filaTotal].filter(Boolean).join('')}</sheetData>
${autofiltro}
<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>
</worksheet>`;
}

function construirEstilos(): string {
  return `${XML_DECLARACION}
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="4">
<numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.0000"/>
<numFmt numFmtId="165" formatCode="#,##0.0000"/>
<numFmt numFmtId="166" formatCode="#,##0"/>
<numFmt numFmtId="167" formatCode="#,##0.00"/>
</numFmts>
<fonts count="3">
<font><sz val="11"/><color rgb="FF1A2433"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="11"/><color rgb="FF1A2433"/><name val="Calibri"/><family val="2"/></font>
</fonts>
<fills count="4">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF1B4F72"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFEAF2F8"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="2">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color rgb="FFD0D7DE"/></left><right style="thin"><color rgb="FFD0D7DE"/></right><top style="thin"><color rgb="FFD0D7DE"/></top><bottom style="thin"><color rgb="FFD0D7DE"/></bottom><diagonal/></border>
</borders>
<cellStyleXfs count="1">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
</cellStyleXfs>
<cellXfs count="13">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="164" fontId="2" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="165" fontId="2" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="166" fontId="2" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="167" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="167" fontId="2" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
</cellXfs>
<cellStyles count="1">
<cellStyle name="Normal" xfId="0" builtinId="0"/>
</cellStyles>
</styleSheet>`;
}

function construirLibro(nombresHojas: string[]): string {
  const hojas = nombresHojas
    .map(
      (nombre, indice) =>
        `<sheet name="${escaparXml(nombre)}" sheetId="${indice + 1}" r:id="rId${indice + 1}"/>`
    )
    .join('');

  return `${XML_DECLARACION}
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="12000"/></bookViews>
<sheets>${hojas}</sheets>
<calcPr calcId="191029"/>
</workbook>`;
}

function construirRelacionesLibro(cantidadHojas: number): string {
  const hojas = Array.from(
    { length: cantidadHojas },
    (_, indice) =>
      `<Relationship Id="rId${indice + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${
        indice + 1
      }.xml"/>`
  ).join('');

  return `${XML_DECLARACION}
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${hojas}
<Relationship Id="rId${cantidadHojas + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;
}

function construirTiposContenido(cantidadHojas: number): string {
  const hojas = Array.from(
    { length: cantidadHojas },
    (_, indice) =>
      `<Override PartName="/xl/worksheets/sheet${
        indice + 1
      }.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
  ).join('');

  return `${XML_DECLARACION}
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${hojas}
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`;
}

function construirRelacionesRaiz(): string {
  return `${XML_DECLARACION}
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;
}

function construirPropiedades(titulo: string, fechaIso: string): { core: string; app: string } {
  const core = `${XML_DECLARACION}
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<dc:title>${escaparXml(titulo)}</dc:title>
<dc:creator>Cuentas del Negocio</dc:creator>
<cp:lastModifiedBy>Cuentas del Negocio</cp:lastModifiedBy>
<dcterms:created xsi:type="dcterms:W3CDTF">${fechaIso}</dcterms:created>
<dcterms:modified xsi:type="dcterms:W3CDTF">${fechaIso}</dcterms:modified>
</cp:coreProperties>`;

  const app = `${XML_DECLARACION}
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
<Application>Cuentas del Negocio</Application>
</Properties>`;

  return { core, app };
}

function utf8(texto: string): number[] {
  const bytes: number[] = [];
  for (let indice = 0; indice < texto.length; indice += 1) {
    let codigo = texto.charCodeAt(indice);
    if (codigo >= 0xd800 && codigo <= 0xdbff && indice + 1 < texto.length) {
      const siguiente = texto.charCodeAt(indice + 1);
      if (siguiente >= 0xdc00 && siguiente <= 0xdfff) {
        codigo = 0x10000 + ((codigo - 0xd800) << 10) + (siguiente - 0xdc00);
        indice += 1;
      }
    }
    if (codigo < 0x80) bytes.push(codigo);
    else if (codigo < 0x800) bytes.push(0xc0 | (codigo >> 6), 0x80 | (codigo & 0x3f));
    else if (codigo < 0x10000)
      bytes.push(0xe0 | (codigo >> 12), 0x80 | ((codigo >> 6) & 0x3f), 0x80 | (codigo & 0x3f));
    else
      bytes.push(
        0xf0 | (codigo >> 18),
        0x80 | ((codigo >> 12) & 0x3f),
        0x80 | ((codigo >> 6) & 0x3f),
        0x80 | (codigo & 0x3f)
      );
  }
  return bytes;
}

const TABLA_CRC = (() => {
  const tabla = new Uint32Array(256);
  for (let indice = 0; indice < 256; indice += 1) {
    let valor = indice;
    for (let bit = 0; bit < 8; bit += 1) {
      valor = valor & 1 ? 0xedb88320 ^ (valor >>> 1) : valor >>> 1;
    }
    tabla[indice] = valor >>> 0;
  }
  return tabla;
})();

function crc32(datos: number[]): number {
  let crc = 0xffffffff;
  for (const byte of datos) {
    crc = (crc >>> 8) ^ TABLA_CRC[(crc ^ byte) & 0xff];
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function concatenar(partes: number[][]): number[] {
  const total = partes.reduce((acc, parte) => acc + parte.length, 0);
  const salida = new Array<number>(total);
  let posicion = 0;
  for (const parte of partes) {
    for (const byte of parte) {
      salida[posicion] = byte;
      posicion += 1;
    }
  }
  return salida;
}

function base64(bytes: number[]): string {
  let salida = '';
  for (let indice = 0; indice < bytes.length; indice += 3) {
    const b0 = bytes[indice];
    const b1 = indice + 1 < bytes.length ? bytes[indice + 1] : 0;
    const b2 = indice + 2 < bytes.length ? bytes[indice + 2] : 0;

    salida += ALFABETO_BASE64[b0 >> 2];
    salida += ALFABETO_BASE64[((b0 & 0x03) << 4) | (b1 >> 4)];
    salida += indice + 1 < bytes.length ? ALFABETO_BASE64[((b1 & 0x0f) << 2) | (b2 >> 6)] : '=';
    salida += indice + 2 < bytes.length ? ALFABETO_BASE64[b2 & 0x3f] : '=';
  }
  return salida;
}

interface EntradaZip {
  nombre: string;
  datos: number[];
}

function crearZip(entradas: EntradaZip[]): number[] {
  const ahora = new Date();
  const hora =
    ((ahora.getHours() << 11) | (ahora.getMinutes() << 5) | Math.floor(ahora.getSeconds() / 2)) &
    0xffff;
  const fecha =
    (((ahora.getFullYear() - 1980) << 9) | ((ahora.getMonth() + 1) << 5) | ahora.getDate()) &
    0xffff;

  const locales: number[][] = [];
  const centrales: number[][] = [];
  let desplazamiento = 0;

  for (const entrada of entradas) {
    const nombre = utf8(entrada.nombre);
    const datos = entrada.datos;
    const crc = crc32(datos);

    const local: number[] = [];
    escribir32(local, 0x04034b50);
    escribir16(local, 20);
    escribir16(local, 0x0800);
    escribir16(local, 0);
    escribir16(local, hora);
    escribir16(local, fecha);
    escribir32(local, crc);
    escribir32(local, datos.length);
    escribir32(local, datos.length);
    escribir16(local, nombre.length);
    escribir16(local, 0);

    locales.push(local, nombre, datos);

    const central: number[] = [];
    escribir32(central, 0x02014b50);
    escribir16(central, 20);
    escribir16(central, 20);
    escribir16(central, 0x0800);
    escribir16(central, 0);
    escribir16(central, hora);
    escribir16(central, fecha);
    escribir32(central, crc);
    escribir32(central, datos.length);
    escribir32(central, datos.length);
    escribir16(central, nombre.length);
    escribir16(central, 0);
    escribir16(central, 0);
    escribir16(central, 0);
    escribir16(central, 0);
    escribir32(central, 0);
    escribir32(central, desplazamiento);

    centrales.push(central, nombre);
    desplazamiento += local.length + nombre.length + datos.length;
  }

  const tamanoCentral = centrales.reduce((acc, parte) => acc + parte.length, 0);
  const fin: number[] = [];
  escribir32(fin, 0x06054b50);
  escribir16(fin, 0);
  escribir16(fin, 0);
  escribir16(fin, entradas.length);
  escribir16(fin, entradas.length);
  escribir32(fin, tamanoCentral);
  escribir32(fin, desplazamiento);
  escribir16(fin, 0);

  return concatenar([...locales, ...centrales, fin]);
}

function escribir16(destino: number[], valor: number): void {
  destino.push(valor & 0xff, (valor >>> 8) & 0xff);
}

function escribir32(destino: number[], valor: number): void {
  destino.push(valor & 0xff, (valor >>> 8) & 0xff, (valor >>> 16) & 0xff, (valor >>> 24) & 0xff);
}

/**
 * Genera un libro XLSX y devuelve su contenido en base64.
 *
 * @param libro Hojas, columnas, filas y totales del reporte.
 * @returns Archivo `.xlsx` codificado en base64.
 */
export function crearXlsx(libro: LibroXlsx): string {
  if (libro.hojas.length === 0) {
    throw new Error('El libro debe tener al menos una hoja.');
  }

  const usados = new Set<string>();
  const nombres = libro.hojas.map((hoja) => nombreHojaValido(hoja.nombre, usados));
  const titulo = libro.titulo?.trim() || nombres[0];
  const fechaIso = new Date().toISOString();
  const propiedades = construirPropiedades(titulo, fechaIso);

  const entradas: EntradaZip[] = [
    { nombre: '[Content_Types].xml', datos: utf8(construirTiposContenido(nombres.length)) },
    { nombre: '_rels/.rels', datos: utf8(construirRelacionesRaiz()) },
    { nombre: 'docProps/core.xml', datos: utf8(propiedades.core) },
    { nombre: 'docProps/app.xml', datos: utf8(propiedades.app) },
    { nombre: 'xl/workbook.xml', datos: utf8(construirLibro(nombres)) },
    { nombre: 'xl/_rels/workbook.xml.rels', datos: utf8(construirRelacionesLibro(nombres.length)) },
    { nombre: 'xl/styles.xml', datos: utf8(construirEstilos()) },
    ...libro.hojas.map((hoja, indice) => ({
      nombre: `xl/worksheets/sheet${indice + 1}.xml`,
      datos: utf8(construirHoja(hoja)),
    })),
  ];

  return base64(crearZip(entradas));
}
