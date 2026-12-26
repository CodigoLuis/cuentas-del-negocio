import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parsearDecimal, parsearMonto, redondear } from '../src/lib/numeros.ts';
import {
  esVencida,
  etiquetaBolsillo,
  etiquetaMetodo,
  fechaInputAIso,
  formatearCompacto,
  formatearMoneda,
  formatearTasaHtml,
  isoAFechaInput,
  parsearFechaInput,
  tasaParaInput,
  validarVencimientoIso,
} from '../src/lib/format.ts';
import { etiquetaFormaPago, resolverFormaPago, documentoEnBolivares } from '../src/lib/pagos.ts';
import { calcularGananciaNeta, calcularRentabilidad } from '../src/lib/rentabilidad.ts';
import { totalesEstadoCuenta } from '../src/lib/estadoCuenta.ts';
import { calcularAsignacionFifo, ultimosPreciosDeLotes } from '../src/lib/inventario.ts';
import { categoriaOrigenDinero } from '../src/lib/origenDinero.ts';
import { etiquetaMovimiento, facturaDeMovimiento } from '../src/lib/movimientosCaja.ts';
import { escaparHtml, textoHtml } from '../src/lib/html.ts';
import { generarCsv } from '../src/lib/csv.ts';
import { nombreArchivoVisible } from '../src/lib/archivos.ts';
import { formatearDatosCobro } from '../src/lib/datosCobro.ts';
import { descripcionPersona } from '../src/lib/personas.ts';
import { crearXlsx } from '../src/lib/xlsx.ts';
import {
  diaLocal,
  fechaEnRango,
  rangoAnioActual,
  rangoDia,
  rangoMesActual,
  rangoSemanaActual,
  rangoTodo,
} from '../src/lib/rangoFechas.ts';
import { esOpcionActiva, obtenerSeccion } from '../src/lib/navegacion.ts';

describe('redondear', () => {
  it('redondea a 4 decimales por defecto', () => {
    assert.equal(redondear(1.234567), 1.2346);
  });

  it('evita el arrastre binario en valores de dinero', () => {
    assert.equal(redondear(1.005, 2), 1.01);
  });
});

describe('parsearMonto', () => {
  it('acepta coma decimal y punto de miles', () => {
    assert.equal(parsearMonto('1.234,56'), 1234.56);
  });

  it('acepta punto decimal y coma de miles', () => {
    assert.equal(parsearMonto('1,234.56'), 1234.56);
  });

  it('acepta ambos separadores simples', () => {
    assert.equal(parsearMonto('36,50'), 36.5);
    assert.equal(parsearMonto('36.50'), 36.5);
  });

  it('interpreta el punto de tres dígitos como miles', () => {
    assert.equal(parsearMonto('1.234'), 1234);
  });

  it('trata como decimales los valores que empiezan en cero', () => {
    assert.equal(parsearMonto('0.125'), 0.125);
    assert.equal(parsearMonto('0.500'), 0.5);
  });

  it('devuelve null para textos sin número', () => {
    assert.equal(parsearMonto('abc'), null);
    assert.equal(parsearMonto(''), null);
  });
});

describe('parsearDecimal', () => {
  it('trata el último separador como decimal', () => {
    assert.equal(parsearDecimal('1.234'), 1.234);
    assert.equal(parsearDecimal('1.234,56'), 1234.56);
    assert.equal(parsearDecimal('36,50'), 36.5);
  });

  it('devuelve null para textos sin número', () => {
    assert.equal(parsearDecimal('abc'), null);
  });
});

describe('formatos', () => {
  it('formatea moneda con coma decimal', () => {
    assert.equal(formatearMoneda(0), '0,00');
    assert.equal(formatearMoneda(1234.56), '1.234,56');
  });

  it('etiqueta los bolsillos y métodos de pago', () => {
    assert.equal(etiquetaBolsillo('divisas'), 'Dólares');
    assert.equal(etiquetaBolsillo('banco'), 'Banco Bs');
    assert.equal(etiquetaBolsillo('efectivo'), 'Efectivo Bs');
    assert.equal(etiquetaMetodo('pago_movil'), 'Pago móvil');
  });

  it('prepara la tasa para un campo editable con coma decimal', () => {
    assert.equal(tasaParaInput(36.5), '36,5');
    assert.equal(tasaParaInput(36.5432), '36,5432');
    assert.equal(tasaParaInput(0), '');
    assert.equal(tasaParaInput(null), '');
    assert.equal(tasaParaInput(Number.NaN), '');
  });

  it('marca los decimales de la tasa para HTML sin perder el valor', () => {
    assert.equal(formatearTasaHtml(36.5), '36,<span class="decimal">5000</span>');
    assert.equal(formatearTasaHtml(1234.5), '1.234,<span class="decimal">5000</span>');
  });
});

describe('formato compacto de millones', () => {
  it('deja intactos los montos menores a un millón', () => {
    assert.deepEqual(formatearCompacto(999999), {
      texto: '999.999,00',
      compacto: false,
    });
  });

  it('contrae desde un millón sin ceros innecesarios', () => {
    assert.deepEqual(formatearCompacto(1000000), { texto: '1 M', compacto: true });
    assert.deepEqual(formatearCompacto(1250000), { texto: '1,25 M', compacto: true });
    assert.deepEqual(formatearCompacto(1250000000), { texto: '1.250 M', compacto: true });
  });

  it('conserva el signo en montos negativos', () => {
    assert.deepEqual(formatearCompacto(-1250000), { texto: '-1,25 M', compacto: true });
  });
});

describe('fechas', () => {
  it('conserva el día local al convertir un input aaaa-mm-dd', () => {
    const iso = fechaInputAIso('2026-10-28');
    const fecha = new Date(iso);
    assert.equal(fecha.getFullYear(), 2026);
    assert.equal(fecha.getMonth(), 9);
    assert.equal(fecha.getDate(), 28);
  });

  it('detecta vencimientos sin fallar con valores vacíos', () => {
    assert.equal(esVencida(null), false);
    assert.equal(esVencida('2000-01-01T12:00:00.000Z'), true);
    assert.equal(esVencida('2999-01-01T12:00:00.000Z'), false);
  });

  it('rechaza fechas inválidas en lugar de usar la fecha de hoy', () => {
    assert.equal(parsearFechaInput('2026-02-30'), null);
    assert.equal(parsearFechaInput('31/10/2026'), null);
    assert.equal(parsearFechaInput(''), null);
    assert.ok(parsearFechaInput('2026-10-31'));
  });

  it('convierte una fecha ISO al formato de input local', () => {
    const iso = parsearFechaInput('2026-11-02');
    assert.ok(iso);
    assert.equal(isoAFechaInput(iso), '2026-11-02');
    assert.equal(isoAFechaInput(null), '');
    assert.equal(isoAFechaInput('fecha-invalida'), '');
  });

  it('acepta un vencimiento igual o posterior a la emisión', () => {
    const emision = parsearFechaInput('2026-11-01');
    assert.ok(emision);
    assert.equal(validarVencimientoIso(parsearFechaInput('2026-11-01'), emision), null);
    assert.equal(validarVencimientoIso(parsearFechaInput('2026-11-30'), emision), null);
    assert.equal(validarVencimientoIso(null, emision), null);
  });

  it('rechaza un vencimiento anterior a la emisión o inválido', () => {
    const emision = parsearFechaInput('2026-11-01');
    assert.ok(emision);
    assert.equal(
      validarVencimientoIso(parsearFechaInput('2026-10-31'), emision),
      'El vencimiento no puede ser anterior a la emisión.'
    );
    assert.equal(
      validarVencimientoIso('fecha-invalida', emision),
      'La fecha de vencimiento no es válida.'
    );
  });
});

describe('escape de HTML para PDF', () => {
  it('escapa etiquetas y comillas de los datos del usuario', () => {
    assert.equal(
      escaparHtml('<script>alert("x")</script>'),
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;'
    );
    assert.equal(escaparHtml("Tomate & cebolla 'fresca'"), 'Tomate &amp; cebolla &#39;fresca&#39;');
  });

  it('conserva los saltos de línea como etiquetas br', () => {
    assert.equal(textoHtml('Calle 1\nLocal 2'), 'Calle 1<br/>Local 2');
    assert.equal(textoHtml('a\r\nb'), 'a<br/>b');
  });
});

describe('nombres de archivos para compartir', () => {
  it('conserva espacios y paréntesis en el nombre visible', () => {
    assert.equal(
      nombreArchivoVisible('factura (Cliente Ejemplo) (02-11-2026).pdf'),
      'factura (Cliente Ejemplo) (02-11-2026).pdf'
    );
  });

  it('reemplaza caracteres inválidos sin perder legibilidad', () => {
    assert.equal(
      nombreArchivoVisible('factura/Cliente Ejemplo.pdf'),
      'factura Cliente Ejemplo.pdf'
    );
    assert.equal(nombreArchivoVisible('   '), 'archivo');
  });
});

describe('CSV para Excel', () => {
  it('incluye BOM, separador punto y coma y escapa comillas', () => {
    const csv = generarCsv([
      ['Nombre', 'Monto'],
      ['Tomate "pera"', 1234.5],
    ]);

    assert.ok(csv.startsWith('\uFEFF'));
    assert.ok(csv.includes('"Nombre";"Monto"'));
    assert.ok(csv.includes('"Tomate ""pera""";1.234,50'));
  });

  it('mantiene números sin comillas y filas vacías', () => {
    const csv = generarCsv([['Cantidad', 2], []]);
    assert.ok(csv.includes('"Cantidad";2'));
    assert.ok(csv.endsWith('\r\n'));
  });
});

describe('asignación FIFO de inventario', () => {
  it('consume los lotes más antiguos primero y calcula el costo', () => {
    const resultado = calcularAsignacionFifo(7, [
      { id: 1, disponible: 5, costoUnitarioUsd: 2 },
      { id: 2, disponible: 4, costoUnitarioUsd: 3 },
    ]);

    assert.deepEqual(resultado.asignaciones, [
      { loteId: 1, cantidad: 5, costoUnitarioUsd: 2, costoTotalUsd: 10 },
      { loteId: 2, cantidad: 2, costoUnitarioUsd: 3, costoTotalUsd: 6 },
    ]);
    assert.equal(resultado.faltante, 0);
    assert.equal(resultado.costoTotalUsd, 16);
  });

  it('informa el faltante cuando el stock no alcanza', () => {
    const resultado = calcularAsignacionFifo(5, [
      { id: 1, disponible: 2, costoUnitarioUsd: 2 },
      { id: 2, disponible: 1, costoUnitarioUsd: 3 },
    ]);

    assert.equal(resultado.totalDisponible, 3);
    assert.equal(resultado.faltante, 2);
    assert.equal(resultado.costoTotalUsd, 7);
  });

  it('ignora lotes sin existencia', () => {
    const resultado = calcularAsignacionFifo(1, [
      { id: 1, disponible: 0, costoUnitarioUsd: 9 },
      { id: 2, disponible: 1, costoUnitarioUsd: 4 },
    ]);

    assert.deepEqual(resultado.asignaciones, [
      { loteId: 2, cantidad: 1, costoUnitarioUsd: 4, costoTotalUsd: 4 },
    ]);
  });
});

describe('precios de compra en existencia', () => {
  it('devuelve solo el último precio cuando todos los lotes valen igual', () => {
    assert.deepEqual(
      ultimosPreciosDeLotes([{ costoUnitarioUsd: 2.5 }, { costoUnitarioUsd: 2.5 }]),
      [2.5]
    );
  });

  it('devuelve hasta tres precios distintos, del más nuevo al más antiguo', () => {
    assert.deepEqual(
      ultimosPreciosDeLotes([
        { costoUnitarioUsd: 3.1 },
        { costoUnitarioUsd: 3.1 },
        { costoUnitarioUsd: 2.8 },
        { costoUnitarioUsd: 2.4 },
        { costoUnitarioUsd: 2.1 },
      ]),
      [3.1, 2.8, 2.4]
    );
  });

  it('ignora lotes sin costo y devuelve una lista vacía si no hay precios', () => {
    assert.deepEqual(ultimosPreciosDeLotes([{ costoUnitarioUsd: 0 }]), []);
    assert.deepEqual(ultimosPreciosDeLotes([]), []);
  });
});

describe('descripción de personas', () => {
  it('combina cédula y teléfono cuando existen', () => {
    assert.equal(
      descripcionPersona({ documentoId: 'V-12345678', telefono: '0414-1234567' }),
      'C.I./RIF: V-12345678 · Tel: 0414-1234567'
    );
  });

  it('usa solo los datos disponibles', () => {
    assert.equal(
      descripcionPersona({ documentoId: null, telefono: '0414-1234567' }),
      'Tel: 0414-1234567'
    );
    assert.equal(descripcionPersona({ documentoId: 'V-1', telefono: null }), 'C.I./RIF: V-1');
    assert.equal(
      descripcionPersona({ documentoId: null, telefono: null }),
      'Sin cédula ni teléfono'
    );
  });
});

describe('rentabilidad de una venta', () => {
  it('calcula ganancia y margen a partir del costo FIFO', () => {
    assert.deepEqual(calcularRentabilidad(100, 60), {
      costoUsd: 60,
      gananciaUsd: 40,
      margenPct: 40,
    });
  });

  it('evita división por cero cuando la venta es cero', () => {
    assert.deepEqual(calcularRentabilidad(0, 0), {
      costoUsd: 0,
      gananciaUsd: 0,
      margenPct: 0,
    });
  });

  it('calcula la ganancia neta restando mermas y gastos operativos', () => {
    assert.equal(calcularGananciaNeta(100, 10, 25), 65);
    assert.equal(calcularGananciaNeta(20, 0, 0), 20);
    assert.equal(calcularGananciaNeta(0, 0, 15), -15);
  });
});

describe('origen del dinero en caja', () => {
  it('agrupa gastos operativos y personales en Gastos', () => {
    assert.equal(categoriaOrigenDinero('egreso', 'gasto_operativo', null), 'Gastos');
    assert.equal(categoriaOrigenDinero('egreso', 'gasto_personal', null), 'Gastos');
  });

  it('separa cobros de ventas y pagos a proveedores según la factura', () => {
    assert.equal(categoriaOrigenDinero('ingreso', 'abono', 'venta'), 'Cobros de ventas');
    assert.equal(categoriaOrigenDinero('egreso', 'abono', 'compra'), 'Pagos a proveedores');
  });

  it('clasifica conversiones, compras, ajustes, anulaciones y otros', () => {
    assert.equal(categoriaOrigenDinero('conversion_entrada', 'conversion', null), 'Conversiones');
    assert.equal(categoriaOrigenDinero('conversion_salida', 'conversion', null), 'Conversiones');
    assert.equal(categoriaOrigenDinero('egreso', 'compra', 'compra'), 'Compras de mercancía');
    assert.equal(categoriaOrigenDinero('egreso', 'ajuste', 'venta'), 'Ajustes y devoluciones');
    assert.equal(categoriaOrigenDinero('ingreso', 'anulacion', null), 'Anulaciones');
    assert.equal(categoriaOrigenDinero('ingreso', 'ingreso_manual', null), 'Ingresos manuales');
    assert.equal(categoriaOrigenDinero('ingreso', 'otro', null), 'Otros movimientos');
  });

  it('asocia los cobros y abonos a su factura', () => {
    const base = {
      id: 1,
      negocioId: 1,
      fecha: '2026-11-16T15:00:00.000Z',
      moneda: 'VES',
      ubicacion: 'efectivo',
      tipo: 'ingreso',
      monto: 365,
      tasaId: 1,
      montoUsdEquivalente: 10,
      referenciaTipo: 'abono',
      referenciaId: 2,
      nota: null,
      creadoEn: '2026-11-16T15:00:00.000Z',
    };
    const cobro = {
      ...base,
      facturaId: 12,
      facturaNumero: 'F-00012',
      facturaTipo: 'venta',
      personaNombre: 'Cliente Ejemplo',
    };
    assert.equal(etiquetaMovimiento(cobro), 'Cobro de F-00012');
    assert.deepEqual(facturaDeMovimiento(cobro), { id: 12, etiqueta: 'Factura F-00012' });
    assert.equal(etiquetaMovimiento({ ...base, facturaId: null }), 'Cobro de factura');
    assert.equal(
      etiquetaMovimiento({ ...base, tipo: 'egreso', facturaId: null }),
      'Pago de compra'
    );
    assert.equal(facturaDeMovimiento({ ...base, facturaId: null }), null);
  });
});

describe('totales del estado de cuenta', () => {
  it('suma total, pagado y saldo de las facturas elegidas', () => {
    assert.deepEqual(
      totalesEstadoCuenta([
        {
          id: 1,
          numeroFactura: 'F-1',
          tipo: 'venta',
          fechaEmision: '2026-11-16',
          totalUsd: 100,
          saldoUsd: 40,
          estado: 'pendiente',
          metodoPago: 'credito',
        },
        {
          id: 2,
          numeroFactura: 'F-2',
          tipo: 'venta',
          fechaEmision: '2026-11-17',
          totalUsd: 50,
          saldoUsd: 0,
          estado: 'pagada',
          metodoPago: 'efectivo_usd',
        },
      ]),
      { totalUsd: 150, pagadoUsd: 110, saldoUsd: 40 }
    );
  });

  it('devuelve ceros si no hay facturas', () => {
    assert.deepEqual(totalesEstadoCuenta([]), {
      totalUsd: 0,
      pagadoUsd: 0,
      saldoUsd: 0,
    });
  });
});

describe('mostrar bolívares en documentos', () => {
  it('muestra bolívares cuando la factura o un abono son en Bs', () => {
    assert.equal(documentoEnBolivares('efectivo_bs'), true);
    assert.equal(documentoEnBolivares('transferencia'), true);
    assert.equal(documentoEnBolivares('credito', ['USD', 'VES']), true);
  });

  it('no muestra bolívares en facturas solo en dólares', () => {
    assert.equal(documentoEnBolivares('efectivo_usd', ['USD']), false);
    assert.equal(documentoEnBolivares('credito'), false);
    assert.equal(documentoEnBolivares(null), false);
  });
});

describe('formas de pago de factura', () => {
  it('traduce la forma de pago a un bolsillo de caja', () => {
    assert.deepEqual(resolverFormaPago('efectivo_bs'), {
      metodo: 'efectivo',
      moneda: 'VES',
      ubicacion: 'efectivo',
    });
    assert.deepEqual(resolverFormaPago('transferencia'), {
      metodo: 'banco',
      moneda: 'VES',
      ubicacion: 'banco',
    });
    assert.deepEqual(resolverFormaPago('efectivo_usd'), {
      metodo: 'divisas',
      moneda: 'USD',
      ubicacion: 'divisas',
    });
    assert.equal(resolverFormaPago('credito'), null);
  });

  it('muestra etiquetas claras en la factura', () => {
    assert.equal(etiquetaFormaPago('efectivo_bs'), 'Efectivo Bs');
    assert.equal(etiquetaFormaPago('efectivo_usd'), 'Efectivo USD');
    assert.equal(etiquetaFormaPago('transferencia'), 'Transferencia');
    assert.equal(etiquetaFormaPago(null), 'Crédito');
    assert.equal(etiquetaFormaPago(null, 'pagada'), 'Pago registrado');
  });
});

function extraerEntradasXlsx(bytes: Buffer): Map<string, Buffer> {
  const entradas = new Map<string, Buffer>();
  let offset = 0;

  while (offset + 30 <= bytes.length && bytes.readUInt32LE(offset) === 0x04034b50) {
    const nombreLen = bytes.readUInt16LE(offset + 26);
    const extraLen = bytes.readUInt16LE(offset + 28);
    const tamano = bytes.readUInt32LE(offset + 18);
    const nombre = bytes.subarray(offset + 30, offset + 30 + nombreLen).toString('utf8');
    const inicio = offset + 30 + nombreLen + extraLen;
    entradas.set(nombre, bytes.subarray(inicio, inicio + tamano));
    offset = inicio + tamano;
  }

  return entradas;
}

describe('Excel XLSX', () => {
  it('genera un paquete ZIP con hojas, encabezados, totales y formato', () => {
    const base64 = crearXlsx({
      titulo: 'Facturas de venta',
      hojas: [
        {
          nombre: 'Facturas',
          columnas: [{ titulo: 'Documento' }, { titulo: 'Total USD', tipo: 'moneda' }],
          filas: [
            ['F-00001', 100.5],
            ['F-00002', 20],
          ],
          total: ['TOTAL', 120.5],
          autofiltro: true,
        },
      ],
    });

    const bytes = Buffer.from(base64, 'base64');
    assert.equal(bytes.subarray(0, 2).toString('latin1'), 'PK');

    const entradas = extraerEntradasXlsx(bytes);
    assert.ok(entradas.has('xl/workbook.xml'));
    assert.ok(entradas.has('xl/styles.xml'));
    assert.ok(entradas.has('xl/worksheets/sheet1.xml'));

    const hoja = entradas.get('xl/worksheets/sheet1.xml')!.toString('utf8');
    assert.match(hoja, /F-00001/);
    assert.match(hoja, /TOTAL/);
    assert.match(hoja, /<v>120.5<\/v>/);
    assert.match(hoja, /state="frozen"/);
    assert.match(hoja, /<autoFilter/);
    assert.match(hoja, /s="1"/);
  });

  it('escapa caracteres especiales y conserva acentos', () => {
    const base64 = crearXlsx({
      hojas: [
        {
          nombre: 'Resumen',
          columnas: [{ titulo: 'Concepto' }, { titulo: 'Valor' }],
          filas: [['Cliente & Cía <principal>', 'José Pérez']],
        },
      ],
    });

    const entradas = extraerEntradasXlsx(Buffer.from(base64, 'base64'));
    const hoja = entradas.get('xl/worksheets/sheet1.xml')!.toString('utf8');
    assert.match(hoja, /Cliente &amp; Cía &lt;principal&gt;/);
    assert.match(hoja, /José Pérez/);
  });
});

describe('rangos de exportación', () => {
  const hoy = new Date(2026, 10, 4); // miércoles 4 de noviembre de 2026

  it('calcula este año, este mes y esta semana', () => {
    assert.deepEqual(rangoAnioActual(hoy), {
      desde: '2026-01-01',
      hasta: '2026-11-04',
      etiqueta: 'Este año',
    });
    assert.deepEqual(rangoMesActual(hoy), {
      desde: '2026-11-01',
      hasta: '2026-11-04',
      etiqueta: 'Este mes',
    });
    assert.deepEqual(rangoSemanaActual(hoy), {
      desde: '2026-11-02',
      hasta: '2026-11-04',
      etiqueta: 'Esta semana',
    });
  });

  it('calcula el lunes cuando hoy es domingo', () => {
    const domingo = new Date(2026, 10, 8);
    assert.deepEqual(rangoSemanaActual(domingo), {
      desde: '2026-11-02',
      hasta: '2026-11-08',
      etiqueta: 'Esta semana',
    });
  });

  it('arma un rango de un solo día', () => {
    assert.deepEqual(rangoDia('2026-11-16'), {
      desde: '2026-11-16',
      hasta: '2026-11-16',
      etiqueta: 'Día seleccionado',
    });
  });

  it('convierte un ISO al día local aunque en UTC ya sea el día siguiente', () => {
    const instante = new Date(2026, 11, 25, 21, 30).toISOString();
    assert.equal(diaLocal(instante), '2026-12-25');
    assert.equal(diaLocal('2026-12-26'), '2026-12-26');
    assert.equal(diaLocal('fecha-invalida'), '');
  });

  it('filtra fechas dentro y fuera del rango', () => {
    const rango = rangoMesActual(hoy);
    assert.equal(fechaEnRango('2026-11-01', rango), true);
    assert.equal(fechaEnRango('2026-11-03T12:00:00.000Z', rango), true);
    assert.equal(fechaEnRango('2026-10-31', rango), false);
    assert.equal(fechaEnRango('2026-11-05', rango), false);
    assert.equal(fechaEnRango('2026-01-01', rangoTodo()), true);
    assert.equal(fechaEnRango(null, rango), false);
  });
});

describe('datos de cobro', () => {
  it('incluye solo las secciones que tienen datos', () => {
    const mensaje = formatearDatosCobro(
      {
        pagoMovilBanco: 'Banco Ejemplo',
        pagoMovilTelefono: '0414-1234567',
        pagoMovilCedula: 'V-12345678',
        pagoMovilTitular: 'Ana Ejemplo',
        transferenciaBanco: '',
        transferenciaCuenta: '',
        transferenciaTitular: '',
        transferenciaDocumento: '',
      },
      'Comercial Ejemplo'
    );

    assert.match(mensaje, /Datos de pago — Comercial Ejemplo/);
    assert.match(mensaje, /Pago móvil/);
    assert.match(mensaje, /Banco Ejemplo/);
    assert.match(mensaje, /0414-1234567/);
    assert.doesNotMatch(mensaje, /Transferencia/);
    assert.match(mensaje, /Envía el comprobante/);
  });

  it('devuelve un texto vacío si no hay datos', () => {
    assert.equal(
      formatearDatosCobro(
        {
          pagoMovilBanco: '',
          pagoMovilTelefono: '',
          pagoMovilCedula: '',
          pagoMovilTitular: '',
          transferenciaBanco: '',
          transferenciaCuenta: '',
          transferenciaTitular: '',
          transferenciaDocumento: '',
        },
        'Mi negocio'
      ),
      ''
    );
  });
});

describe('submenú del drawer', () => {
  it('mantiene el submenú correcto en las pantallas nuevas', () => {
    assert.equal(obtenerSeccion('/cierres'), 'facturas');
    assert.equal(obtenerSeccion('/cartera'), 'clientes');
    assert.equal(obtenerSeccion('/jornada'), 'dashboard');
    assert.equal(obtenerSeccion('/origen-dinero'), 'dashboard');
  });

  it('conserva los submenús existentes', () => {
    assert.equal(obtenerSeccion('/factura/12'), 'facturas');
    assert.equal(obtenerSeccion('/compra/nueva'), 'compras');
    assert.equal(obtenerSeccion('/pedido/lista'), 'clientes');
    assert.equal(obtenerSeccion('/producto/lista'), 'configuracion');
  });

  it('marca la opción activa también en sus pantallas hijas', () => {
    assert.equal(esOpcionActiva('/factura/12', '/facturas'), true);
    assert.equal(esOpcionActiva('/gasto/nuevo', '/gasto/lista'), true);
    assert.equal(esOpcionActiva('/cartera', '/clientes'), false);
    assert.equal(esOpcionActiva('/cierres', '/facturas'), false);
  });
});
