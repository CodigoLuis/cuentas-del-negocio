import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { obtenerDetalleFactura } from '../../src/db/repositories/ventaRepo';
import { crearAbono } from '../../src/services/abonoService';
import { requerirContexto } from '../../src/services/contextoService';
import { compartirPdfFactura } from '../../src/services/pdfFacturaService';
import { editarCabeceraFactura } from '../../src/services/facturaService';
import {
  programarRecordatorioFactura,
  quitarRecordatorioFactura,
} from '../../src/services/notificacionService';
import {
  anularFacturaCompra,
  anularFacturaVenta,
  anularPagoAbono,
} from '../../src/services/anulacionService';
import { NumeroDecimal } from '../../src/components/NumeroDecimal';
import { ModalPagosFactura } from '../../src/components/ModalPagosFactura';
import { ModalAjusteFactura } from '../../src/components/ModalAjusteFactura';
import {
  Badge,
  Button,
  Card,
  COLORS,
  Divider,
  EmptyState,
  Input,
  KeyValueRow,
  SectionTitle,
  Select,
} from '../../src/components/ui';
import {
  etiquetaMetodo,
  formatearFecha,
  formatearFechaHora,
  formatearMoneda,
  formatearNumero,
  hoyFechaInput,
  parsearFechaInput,
  tasaParaInput,
  validarVencimientoIso,
} from '../../src/lib/format';
import { etiquetaFormaPago, documentoEnBolivares } from '../../src/lib/pagos';
import { parsearDecimal, parsearMonto } from '../../src/lib/numeros';
import type { MetodoPago } from '../../src/db/repositories/abonoRepo';
import type { PersonaConSaldo } from '../../src/db/repositories/personaRepo';

type Detalle = NonNullable<Awaited<ReturnType<typeof obtenerDetalleFactura>>>;

export default function DetalleFactura() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const facturaId = Number(id);

  const [detalle, setDetalle] = useState<Detalle | null>(null);
  const [loading, setLoading] = useState(true);
  const [tasaActual, setTasaActual] = useState(0);
  const [modalVisible, setModalVisible] = useState(false);
  const [modalPagos, setModalPagos] = useState(false);
  const [modalAjuste, setModalAjuste] = useState(false);
  const [monto, setMonto] = useState('');
  const [tasaAbono, setTasaAbono] = useState('');
  const [metodo, setMetodo] = useState<MetodoPago>('efectivo');
  const [referencia, setReferencia] = useState('');
  const [fechaAbono, setFechaAbono] = useState(hoyFechaInput());
  const [fechaError, setFechaError] = useState<string | null>(null);
  const [montoError, setMontoError] = useState<string | null>(null);
  const [tasaAbonoError, setTasaAbonoError] = useState<string | null>(null);
  const [referenciaError, setReferenciaError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [generandoPdf, setGenerandoPdf] = useState(false);
  const [compartiendoSimple, setCompartiendoSimple] = useState(false);
  const [modalEdicion, setModalEdicion] = useState(false);
  const [personasEdicion] = useState<PersonaConSaldo[]>([]);
  const [personaEdicionId, setPersonaEdicionId] = useState<number | null>(null);
  const [vencimientoEdicion, setVencimientoEdicion] = useState('');
  const [notaEdicion, setNotaEdicion] = useState('');
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const [anulandoDocumento, setAnulandoDocumento] = useState(false);
  const [anulandoAbonoId, setAnulandoAbonoId] = useState<number | null>(null);

  const cargar = useCallback(
    async (mostrarError = true) => {
      try {
        const [data, contexto] = await Promise.all([
          obtenerDetalleFactura(facturaId),
          requerirContexto(),
        ]);
        setDetalle(data);
        setTasaActual(Number(contexto.tasa?.tasaBsUsd) || 0);
        return true;
      } catch (e: any) {
        if (mostrarError) {
          Alert.alert('Error', e?.message ?? 'No se pudo cargar la factura.');
        }
        return false;
      } finally {
        setLoading(false);
      }
    },
    [facturaId]
  );

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      cargar();
    }, [cargar])
  );

  const esCompra = detalle?.factura.tipo === 'compra';
  const montoNum = parsearMonto(monto) ?? 0;
  const tasaAbonoNum = parsearDecimal(tasaAbono) ?? 0;
  const esTransferencia = metodo === 'banco' || metodo === 'pago_movil';

  const tasaFactura = detalle
    ? Number(detalle.factura.tasaBsUsd) || Number(detalle.tasa?.tasaBsUsd) || tasaActual
    : 0;

  const totalBs = useMemo(() => {
    if (!detalle) return 0;
    return Number(detalle.factura.totalUsd) * tasaFactura;
  }, [detalle, tasaFactura]);

  const subtotalProductos = useMemo(
    () =>
      detalle ? detalle.items.reduce((acc, item) => acc + (Number(item.subtotalUsd) || 0), 0) : 0,
    [detalle]
  );

  const descuentoTotal = useMemo(
    () =>
      detalle
        ? detalle.ajustes.reduce((acc, ajuste) => acc + (Number(ajuste.montoUsd) || 0), 0)
        : 0,
    [detalle]
  );

  const abrirModal = () => {
    setMonto(detalle ? detalle.saldoUsd.toFixed(4).replace('.', ',') : '');
    setTasaAbono(tasaParaInput(tasaActual));
    setReferencia('');
    setFechaAbono(hoyFechaInput());
    setFechaError(null);
    setMontoError(null);
    setTasaAbonoError(null);
    setReferenciaError(null);
    setModalVisible(true);
  };

  const compartirPdf = async () => {
    if (!detalle) return;
    try {
      setGenerandoPdf(true);
      const contexto = await requerirContexto();
      await compartirPdfFactura(detalle, contexto, true);
    } catch (e: any) {
      Alert.alert('No se pudo generar el PDF', e?.message ?? 'Inténtalo de nuevo.');
    } finally {
      setGenerandoPdf(false);
    }
  };

  const compartirReciboSimple = async () => {
    if (!detalle) return;

    try {
      setCompartiendoSimple(true);
      const contexto = await requerirContexto();
      const factura = detalle.factura;
      const totalUsd = Number(factura.totalUsd) || 0;
      const descuentoRecibo = detalle.ajustes.reduce(
        (acc, ajuste) => acc + (Number(ajuste.montoUsd) || 0),
        0
      );
      const formaPago = etiquetaFormaPago(factura.metodoPago, factura.estado);
      const estadoTexto =
        detalle.estadoVisual === 'pagada'
          ? 'Pagada'
          : detalle.estadoVisual === 'vencida'
            ? 'Vencida'
            : 'Pendiente';

      const pagadoUsd = Math.max(0, totalUsd - detalle.saldoUsd);

      const lineas: string[] = [
        esCompra ? '🧾 RECIBO DE COMPRA' : '🧾 RECIBO DE VENTA',
        `🛒 ${contexto.negocio.nombreComercial}`,
      ];
      const etiquetaPersona = esCompra ? 'Proveedor' : 'Cliente';

      const datosNegocio: string[] = [];
      if (contexto.negocio.rif) datosNegocio.push(`🪪 RIF: ${contexto.negocio.rif}`);
      if (contexto.negocio.telefonoContacto) {
        datosNegocio.push(`☎️ Tel: ${contexto.negocio.telefonoContacto}`);
      }
      if (datosNegocio.length > 0) lineas.push(datosNegocio.join(' | '));

      if (contexto.dueno?.nombre) {
        lineas.push(`👤 Atendido por: ${contexto.dueno.nombre}`);
      }

      lineas.push(
        '',
        `📅 Fecha: ${formatearFecha(factura.fechaEmision)} | 📄 ${
          esCompra ? 'Compra' : 'Factura'
        }: ${factura.numeroFactura || `#${factura.id}`}`,
        `👤 ${etiquetaPersona}: ${detalle.persona.nombre}`,
        '',
        '📦 PRODUCTOS:'
      );

      for (const item of detalle.items) {
        const esUnidad = item.unidad === 'unidad' || item.unidad === 'unidades';
        const unidad = esUnidad ? (item.cantidad === 1 ? 'unidad' : 'unidades') : item.unidad;
        const conector = esUnidad ? ' ' : ' de ';
        lineas.push(
          `• ${formatearNumero(Number(item.cantidad) || 0, 2)} ${unidad}${conector}${
            item.producto
          }${item.estado ? ` (${item.estado})` : ''} — $${formatearNumero(
            Number(item.subtotalUsd) || 0,
            4
          )}`
        );
      }

      const mostrarBs = documentoEnBolivares(
        factura.metodoPago,
        detalle.abonos.map((abono) => abono.moneda)
      );
      const pagadoBs = detalle.abonos.reduce((acc, abono) => acc + (Number(abono.montoBs) || 0), 0);

      lineas.push('', '💰 RESUMEN DE PAGO');
      if (descuentoRecibo > 0.0001) {
        lineas.push(
          `• Subtotal productos: $${formatearNumero(totalUsd + descuentoRecibo, 4)}`,
          `• Descuento: -$${formatearNumero(descuentoRecibo, 4)}`
        );
      }
      lineas.push(`• Total: $${formatearNumero(totalUsd, 4)}`);

      if (pagadoUsd > 0.0001) {
        lineas.push(`• Pagado: $${formatearNumero(pagadoUsd, 4)}`);
      }
      if (mostrarBs && pagadoBs > 0.0001) {
        lineas.push(`• Pagado en bolívares: Bs. ${formatearNumero(pagadoBs, 4)}`);
      }
      if (detalle.saldoUsd > 0.0001) {
        lineas.push(`• Saldo pendiente: $${formatearNumero(detalle.saldoUsd, 4)}`);
      }

      let estadoLinea = `📌 Forma de pago: ${formaPago} · Estado: ${estadoTexto}`;
      if (detalle.saldoUsd > 0.0001 && factura.fechaVencimiento) {
        estadoLinea += ` · Vence: ${formatearFecha(factura.fechaVencimiento)}`;
      }
      lineas.push('', estadoLinea);

      lineas.push('', esCompra ? '✨ ¡Gracias por su apoyo!' : '✨ ¡Gracias por su compra!');

      await Share.share({
        message: lineas.join('\n'),
        title: 'Recibo simple',
      });
    } catch (e: any) {
      Alert.alert('No se pudo compartir', e?.message ?? 'Inténtalo de nuevo.');
    } finally {
      setCompartiendoSimple(false);
    }
  };

  const ejecutarAnulacionDocumento = async () => {
    if (!detalle) return;
    try {
      setAnulandoDocumento(true);
      const contexto = await requerirContexto();
      if (esCompra) {
        await anularFacturaCompra(contexto.negocio.id, detalle.factura.id);
      } else {
        await anularFacturaVenta(contexto.negocio.id, detalle.factura.id);
      }
      await cargar(false);
      Alert.alert(
        esCompra ? 'Compra anulada' : 'Venta anulada',
        'El documento quedó anulado y se revirtieron stock, caja y abonos cuando correspondía.'
      );
    } catch (e: any) {
      Alert.alert('No se pudo anular', e?.message ?? 'Inténtalo de nuevo.');
    } finally {
      setAnulandoDocumento(false);
    }
  };

  const confirmarAnulacionDocumento = () => {
    if (!detalle) return;
    Alert.alert(
      esCompra ? 'Anular compra' : 'Anular venta',
      esCompra
        ? 'Se revertirá la entrada de mercancía, la caja y los pagos. Solo se permite si la mercancía no fue vendida ni mermada.'
        : 'Se devolverá la mercancía al stock, se liberarán los lotes FIFO y se revertirán caja y abonos.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Continuar',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Confirmación final',
              `¿Confirmas que deseas anular ${esCompra ? 'esta compra' : 'esta venta'}?`,
              [
                { text: 'No, volver', style: 'cancel' },
                {
                  text: 'Sí, anular',
                  style: 'destructive',
                  onPress: () => {
                    void ejecutarAnulacionDocumento();
                  },
                },
              ],
              { cancelable: true }
            );
          },
        },
      ],
      { cancelable: true }
    );
  };

  const ejecutarAnulacionAbono = async (abonoId: number) => {
    try {
      setAnulandoAbonoId(abonoId);
      const contexto = await requerirContexto();
      await anularPagoAbono(contexto.negocio.id, abonoId);
      await cargar(false);
      Alert.alert(
        'Pago anulado',
        'El movimiento se revirtió en caja y el saldo del documento fue recalculado.'
      );
    } catch (e: any) {
      Alert.alert('No se pudo anular el pago', e?.message ?? 'Inténtalo de nuevo.');
    } finally {
      setAnulandoAbonoId(null);
    }
  };

  const confirmarAnulacionAbono = (abonoId: number) => {
    Alert.alert(
      'Anular pago',
      'Se revertirá este pago en caja y se recalculará el saldo del documento.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Continuar',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Confirmación final',
              '¿Confirmas que deseas anular este pago?',
              [
                { text: 'No, volver', style: 'cancel' },
                {
                  text: 'Sí, anular',
                  style: 'destructive',
                  onPress: () => {
                    void ejecutarAnulacionAbono(abonoId);
                  },
                },
              ],
              { cancelable: true }
            );
          },
        },
      ],
      { cancelable: true }
    );
  };

  const guardarEdicion = async () => {
    if (!detalle || !personaEdicionId) {
      Alert.alert('Falta la persona', 'Selecciona un cliente o proveedor.');
      return;
    }

    let vencimientoIso: string | null = null;
    if (vencimientoEdicion.trim()) {
      vencimientoIso = parsearFechaInput(vencimientoEdicion);
      if (!vencimientoIso) {
        Alert.alert('Vencimiento inválido', 'Usa una fecha válida en formato AAAA-MM-DD.');
        return;
      }
      const errorVencimiento = validarVencimientoIso(vencimientoIso, detalle.factura.fechaEmision);
      if (errorVencimiento) {
        Alert.alert('Vencimiento inválido', errorVencimiento);
        return;
      }
    }

    try {
      setGuardandoEdicion(true);
      await editarCabeceraFactura(facturaId, {
        personaId: personaEdicionId,
        fechaVencimiento: vencimientoIso,
        nota: notaEdicion,
      });
    } catch (e: any) {
      Alert.alert('No se pudieron guardar los datos', e?.message ?? 'Inténtalo de nuevo.');
      return;
    } finally {
      setGuardandoEdicion(false);
    }

    try {
      if (vencimientoIso) {
        const personaSeleccionada =
          personasEdicion.find((persona) => persona.id === personaEdicionId)?.nombre ??
          detalle.persona.nombre;
        await programarRecordatorioFactura({
          facturaId,
          numero:
            detalle.factura.numeroFactura ||
            `${detalle.factura.tipo === 'compra' ? 'Compra' : 'Factura'} #${facturaId}`,
          persona: personaSeleccionada,
          fechaVencimiento: vencimientoIso,
          tipo: detalle.factura.tipo === 'compra' ? 'compra' : 'venta',
        });
      } else {
        await quitarRecordatorioFactura(facturaId);
      }
    } catch (error) {
      console.warn('No se pudo actualizar el recordatorio de vencimiento:', error);
    }

    setModalEdicion(false);
    const actualizado = await cargar(false);
    Alert.alert(
      'Datos actualizados',
      actualizado
        ? 'Los datos del documento se actualizaron.'
        : 'Los datos se guardaron, pero no se pudo refrescar la factura. Vuelve a abrirla para verlos.'
    );
  };

  const guardarAbono = async () => {
    if (!detalle) return;
    setMontoError(null);
    setTasaAbonoError(null);
    setReferenciaError(null);
    setFechaError(null);

    if (montoNum <= 0) {
      setMontoError('Escribe un monto mayor a 0.');
      Alert.alert('Monto inválido', 'Escribe un monto mayor a 0.');
      return;
    }
    if (montoNum > detalle.saldoUsd + 0.0001) {
      const mensaje = `El saldo pendiente es $${formatearMoneda(detalle.saldoUsd)}.`;
      setMontoError(mensaje);
      Alert.alert('Monto excedido', mensaje);
      return;
    }
    if (tasaAbonoNum <= 0) {
      setTasaAbonoError('Escribe una tasa mayor a 0.');
      Alert.alert('Tasa inválida', 'Escribe una tasa Bs/USD mayor a 0 para este pago.');
      return;
    }
    if (esTransferencia && !/^(\d{4}|\d{6})$/.test(referencia.trim())) {
      setReferenciaError('Escribe los últimos 4 o 6 dígitos de la operación.');
      Alert.alert(
        'Faltan los dígitos',
        'Para transferencias o pago móvil escribe los últimos 4 o 6 dígitos de la operación.'
      );
      return;
    }
    const fechaIso = parsearFechaInput(fechaAbono);
    if (!fechaIso) {
      setFechaError('Usa una fecha válida en formato AAAA-MM-DD.');
      Alert.alert('Fecha inválida', 'Corrige la fecha antes de guardar el movimiento.');
      return;
    }

    try {
      setGuardando(true);
      await crearAbono(
        facturaId,
        montoNum,
        metodo,
        esTransferencia ? referencia : undefined,
        fechaIso,
        tasaAbonoNum
      );
    } catch (e: any) {
      Alert.alert('Error al guardar', e?.message ?? 'No se pudo registrar el movimiento.');
      return;
    } finally {
      setGuardando(false);
    }

    // El abono ya está guardado. La recarga es solo visual y nunca debe
    // presentarse como un error de guardado.
    setModalVisible(false);
    setMonto('');
    setReferencia('');
    setTasaAbono('');
    setFechaAbono(hoyFechaInput());
    setFechaError(null);
    setMontoError(null);
    setTasaAbonoError(null);
    setReferenciaError(null);

    const actualizado = await cargar(false);
    Alert.alert(
      esCompra ? 'Pago registrado' : 'Abono registrado',
      actualizado
        ? 'La caja se actualizó correctamente.'
        : 'El movimiento se guardó, pero no se pudo refrescar el saldo. Vuelve a abrir la factura para verlo.'
    );
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (!detalle) {
    return (
      <View style={styles.center}>
        <EmptyState
          icon="🧾"
          title="Factura no encontrada"
          message="El documento no existe o fue eliminado."
          actionLabel="Volver"
          onAction={() => router.back()}
        />
      </View>
    );
  }

  const { factura, persona, items, abonos } = detalle;
  const tone =
    detalle.estadoVisual === 'pagada'
      ? 'success'
      : detalle.estadoVisual === 'vencida'
        ? 'danger'
        : 'warning';
  const formaPagoTexto = etiquetaFormaPago(factura.metodoPago, factura.estado);
  const mostrarPagos =
    detalle.factura.estado !== 'anulada' &&
    (factura.metodoPago === 'credito' || detalle.saldoUsd > 0.0001);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Card style={styles.headerCard}>
        <View style={styles.headerTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{factura.numeroFactura || `Factura #${factura.id}`}</Text>
            <Text style={styles.subtitle}>
              {esCompra ? 'Compra a' : 'Venta a'} {persona.nombre}
            </Text>
          </View>
          <Badge label={detalle.estadoVisual} tone={tone} />
        </View>

        <Divider />

        <KeyValueRow label="Emisión" value={formatearFecha(factura.fechaEmision)} />
        <KeyValueRow
          label="Vencimiento"
          value={
            factura.fechaVencimiento ? formatearFecha(factura.fechaVencimiento) : 'Sin vencimiento'
          }
        />
        <KeyValueRow label="Forma de pago" value={formaPagoTexto} />
        <KeyValueRow
          label="Tasa de la factura"
          value={<NumeroDecimal valor={tasaFactura} decimales={4} prefijo="Bs. " sufijo=" / $" />}
        />
        {descuentoTotal > 0.0001 ? (
          <>
            <KeyValueRow
              label="Subtotal productos"
              value={<NumeroDecimal valor={subtotalProductos} decimales={2} prefijo="$" />}
            />
            <KeyValueRow
              label="Descuento aplicado"
              value={<NumeroDecimal valor={descuentoTotal} decimales={2} prefijo="-$" />}
              valueTone="danger"
            />
          </>
        ) : null}
        <KeyValueRow
          label="Total"
          value={<NumeroDecimal valor={Number(factura.totalUsd)} decimales={2} prefijo="$" />}
        />
        <KeyValueRow
          label="Total en bolívares (tasa de la factura)"
          value={<NumeroDecimal valor={totalBs} decimales={2} prefijo="Bs. " />}
        />
        <Button
          label={generandoPdf ? 'Generando recibo...' : 'Compartir recibo PDF'}
          variant="secondary"
          compact
          onPress={compartirPdf}
          loading={generandoPdf}
          style={{ marginTop: 10 }}
        />
        <Button
          label={compartiendoSimple ? 'Preparando recibo...' : 'Compartir recibo simple'}
          variant="outline"
          compact
          onPress={compartirReciboSimple}
          loading={compartiendoSimple}
          style={{ marginTop: 8 }}
        />
      </Card>

      {!esCompra ? (
        <>
          <SectionTitle title="Ganancia de esta factura" />
          <Card style={styles.card}>
            {detalle.costoVendidoUsd > 0.0001 ? (
              <>
                <KeyValueRow
                  label="Precio de venta"
                  value={
                    <NumeroDecimal
                      valor={Number(detalle.factura.totalUsd) || 0}
                      decimales={2}
                      prefijo="$"
                    />
                  }
                />
                <KeyValueRow
                  label="Precio de compra"
                  value={
                    <NumeroDecimal valor={detalle.costoVendidoUsd} decimales={2} prefijo="$" />
                  }
                />
                <KeyValueRow
                  label="Ganancia bruta"
                  value={
                    <NumeroDecimal valor={detalle.gananciaBrutaUsd} decimales={2} prefijo="$" />
                  }
                  valueTone={detalle.gananciaBrutaUsd >= 0 ? 'success' : 'danger'}
                />
                <KeyValueRow label="Margen" value={`${formatearNumero(detalle.margenPct, 1)} %`} />
                {detalle.saldoUsd > 0.0001 ? (
                  <Text style={styles.profitHint}>
                    Ganancia devengada: la factura todavía tiene un saldo de $
                    {formatearNumero(detalle.saldoUsd, 2)}.
                  </Text>
                ) : null}
              </>
            ) : (
              <Text style={styles.profitHint}>
                Esta factura no tiene costo registrado, así que no se puede calcular la ganancia.
              </Text>
            )}
          </Card>
        </>
      ) : null}

      {detalle.ajustes.length > 0 ? (
        <>
          <SectionTitle title="Ajustes aplicados" />
          <Card style={styles.card}>
            {detalle.ajustes.map((ajuste, index) => (
              <View key={ajuste.id}>
                {index > 0 ? <Divider /> : null}
                <View style={styles.ajusteRow}>
                  <View style={{ flex: 1 }}>
                    <NumeroDecimal
                      valor={Number(ajuste.montoUsd)}
                      decimales={2}
                      prefijo="-$"
                      style={styles.ajusteMonto}
                    />
                    <Text style={styles.ajusteDetalle}>
                      {formatearFecha(ajuste.fecha)} · {ajuste.motivo}
                    </Text>
                  </View>
                </View>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <SectionTitle title="Productos" />
      <Card style={styles.card}>
        {items.map((item, index) => (
          <View key={item.id}>
            {index > 0 ? <Divider /> : null}
            <View style={styles.itemRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName}>{item.producto}</Text>
                <Text style={styles.itemDetail}>
                  {item.cantidad} {item.unidad}
                  {item.estado ? ` · ${item.estado}` : ''} ·{' '}
                  <NumeroDecimal valor={Number(item.precioUnitarioUsd)} decimales={2} prefijo="$" />{' '}
                  c/u
                </Text>
                {!esCompra && Number(item.costoUnitarioUsd) > 0 ? (
                  <Text style={styles.itemDetail}>
                    Costo FIFO:{' '}
                    <NumeroDecimal
                      valor={Number(item.costoUnitarioUsd)}
                      decimales={2}
                      prefijo="$"
                    />{' '}
                    c/u
                  </Text>
                ) : null}
              </View>
              <NumeroDecimal
                valor={Number(item.subtotalUsd)}
                decimales={2}
                prefijo="$"
                style={styles.itemTotal}
              />
            </View>
          </View>
        ))}
      </Card>

      {mostrarPagos ? (
        <>
          <SectionTitle title={esCompra ? 'Pagos realizados' : 'Abonos realizados'} />
          {abonos.length === 0 ? (
            <Text style={styles.emptyText}>No hay movimientos registrados.</Text>
          ) : (
            abonos.map((abono) => (
              <Card key={abono.id} style={styles.abonoCard}>
                <View style={styles.abonoTop}>
                  <View style={{ flex: 1 }}>
                    <NumeroDecimal
                      valor={Number(abono.montoUsd)}
                      decimales={2}
                      prefijo="$"
                      style={styles.abonoAmount}
                    />
                    <Text style={styles.abonoDetail}>
                      {etiquetaMetodo(abono.metodo)} · {formatearFechaHora(abono.fecha)}
                    </Text>
                    <NumeroDecimal
                      valor={Number(abono.tasaBsUsd ?? abono.tasaGlobalBsUsd) || tasaFactura}
                      decimales={4}
                      prefijo="Tasa: Bs. "
                      sufijo=" / $"
                      style={styles.abonoDetail}
                    />
                    {abono.referencia ? (
                      <View style={styles.referencePill}>
                        <Text style={styles.referenceLabel}>
                          {esCompra ? 'REFERENCIA DEL PAGO' : 'REFERENCIA'}
                        </Text>
                        <Text style={styles.referenceValue}>{abono.referencia}</Text>
                      </View>
                    ) : null}
                    {abono.grupoPago ? (
                      <Text style={styles.grupoPago}>Pago cargado en lote</Text>
                    ) : abono.referencia?.includes('·') ? (
                      <Text style={styles.grupoPago}>Pago con varias referencias</Text>
                    ) : null}
                    <Pressable
                      onPress={() => confirmarAnulacionAbono(abono.id)}
                      disabled={anulandoAbonoId === abono.id}
                      accessibilityRole="button"
                    >
                      <Text style={styles.anularAbonoText}>
                        {anulandoAbonoId === abono.id ? 'Anulando...' : 'Anular pago'}
                      </Text>
                    </Pressable>
                  </View>
                  <NumeroDecimal
                    valor={Number(abono.montoBs) || 0}
                    decimales={2}
                    prefijo="Bs. "
                    style={styles.abonoBs}
                  />
                </View>
              </Card>
            ))
          )}

          <Card style={styles.saldoCard}>
            <Text style={styles.saldoLabel}>
              {esCompra ? 'SALDO POR PAGAR' : 'SALDO POR COBRAR'}
            </Text>
            <NumeroDecimal
              valor={detalle.saldoUsd}
              decimales={2}
              prefijo="$"
              style={styles.saldoValue}
            />
            <Text style={styles.saldoBs}>
              ≈{' '}
              <NumeroDecimal
                valor={detalle.saldoUsd * (tasaActual > 0 ? tasaActual : tasaFactura)}
                decimales={2}
                prefijo="Bs. "
              />
            </Text>
            <Text style={styles.saldoHint}>
              {tasaActual > 0
                ? 'Saldo convertido con la tasa vigente (precio del dólar de hoy).'
                : 'Saldo convertido con la tasa de la factura.'}
            </Text>
          </Card>
        </>
      ) : null}

      {detalle.factura.estado === 'anulada' ? (
        <Badge label="Documento anulado" tone="danger" />
      ) : detalle.saldoUsd > 0.0001 ? (
        <View style={{ gap: 8 }}>
          <Button
            label={esCompra ? 'Registrar un pago' : 'Registrar un abono'}
            variant="outline"
            onPress={abrirModal}
          />
          <Button label="Registrar varios pagos" onPress={() => setModalPagos(true)} />
        </View>
      ) : (
        <Badge label="Documento pagado" tone="success" />
      )}

      {!esCompra && detalle.factura.estado !== 'anulada' ? (
        <Button
          label="Ajustar factura"
          variant="outline"
          onPress={() => setModalAjuste(true)}
          style={{ marginTop: 10 }}
        />
      ) : null}

      {detalle.factura.estado !== 'anulada' ? (
        <Button
          label={esCompra ? 'Anular compra' : 'Anular venta'}
          variant="danger"
          onPress={confirmarAnulacionDocumento}
          loading={anulandoDocumento}
          style={{ marginTop: 10 }}
        />
      ) : null}

      <Button
        label="Volver"
        variant="outline"
        onPress={() => router.back()}
        style={{ marginTop: 10 }}
      />
      <View style={{ height: 90 }} />

      <Modal visible={modalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalContent, { paddingBottom: Math.max(24, insets.bottom + 16) }]}>
            <Text style={styles.modalTitle}>{esCompra ? 'Registrar pago' : 'Registrar abono'}</Text>
            <Text style={styles.modalSubtitle}>
              Saldo pendiente: <NumeroDecimal valor={detalle.saldoUsd} decimales={2} prefijo="$" />{' '}
              ·{' '}
              <NumeroDecimal
                valor={tasaActual}
                decimales={4}
                prefijo="Tasa global Bs. "
                style={styles.modalSubtitle}
              />
            </Text>

            <ScrollView
              style={styles.modalScroll}
              contentContainerStyle={{ paddingBottom: 8 }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <Input
                label="Tasa de este pago (Bs por dólar) *"
                value={tasaAbono}
                onChangeText={(valor) => {
                  setTasaAbono(valor);
                  setTasaAbonoError(null);
                }}
                keyboardType="numeric"
                placeholder="36,50"
                hint="Se carga la tasa global. Puedes cambiarla solo para este pago."
                error={tasaAbonoError}
              />

              <Input
                label="Monto a pagar en dólares *"
                value={monto}
                onChangeText={(valor) => {
                  setMonto(valor);
                  setMontoError(null);
                }}
                keyboardType="numeric"
                placeholder="0,00"
                hint="Usa coma para los decimales. Ej: 10,50"
                error={montoError}
              />

              <Select
                label={esCompra ? '¿De dónde sale el dinero?' : '¿Dónde entra el dinero?'}
                value={metodo}
                options={[
                  { label: 'Efectivo Bs', value: 'efectivo', icon: '💵' },
                  { label: 'Transferencia / Pago móvil', value: 'banco', icon: '🏦' },
                  { label: 'Dólares', value: 'divisas', icon: '💵' },
                ]}
                onChange={(valor) => {
                  setMetodo(valor);
                  setReferenciaError(null);
                  if (valor !== 'banco' && valor !== 'pago_movil') setReferencia('');
                }}
              />

              <Input
                label="Fecha del movimiento"
                value={fechaAbono}
                onChangeText={(valor) => {
                  setFechaAbono(valor);
                  setFechaError(null);
                }}
                placeholder="AAAA-MM-DD"
                hint="Por defecto se carga la fecha de hoy. Puedes cambiarla."
                error={fechaError}
              />

              {esTransferencia ? (
                <Input
                  label="Últimos 4 o 6 dígitos de la operación *"
                  value={referencia}
                  onChangeText={(valor) => {
                    setReferencia(valor);
                    setReferenciaError(null);
                  }}
                  placeholder="Ej: 482913"
                  hint="Escribe 4 o 6 dígitos según la operación. Obligatorio para transferencia o pago móvil."
                  keyboardType="numeric"
                  maxLength={6}
                  error={referenciaError}
                />
              ) : null}

              <View style={styles.modalSummary}>
                <Text style={styles.modalSummaryLabel}>Equivalente en bolívares</Text>
                <NumeroDecimal
                  valor={montoNum * tasaAbonoNum}
                  decimales={2}
                  prefijo="Bs. "
                  style={styles.modalSummaryValue}
                />
              </View>
            </ScrollView>

            <View style={styles.modalActions}>
              <Button
                label="Cancelar"
                variant="outline"
                onPress={() => setModalVisible(false)}
                style={{ flex: 1 }}
              />
              <Button
                label={guardando ? 'Guardando...' : 'Guardar'}
                onPress={guardarAbono}
                loading={guardando}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={modalEdicion} animationType="slide" transparent>
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalContent, { paddingBottom: Math.max(24, insets.bottom + 16) }]}>
            <Text style={styles.modalTitle}>Editar datos del documento</Text>
            <Text style={styles.modalSubtitle}>
              Corrige cliente/proveedor, vencimiento o nota. No cambia productos, stock, caja ni
              abonos.
            </Text>

            <Select
              label={esCompra ? 'Proveedor' : 'Cliente'}
              value={personaEdicionId}
              options={personasEdicion.map((persona) => ({
                label: persona.nombre,
                value: persona.id,
              }))}
              onChange={setPersonaEdicionId}
              searchable
            />

            <Input
              label="Fecha de vencimiento (opcional)"
              value={vencimientoEdicion}
              onChangeText={setVencimientoEdicion}
              placeholder="AAAA-MM-DD"
              hint="Déjala vacía si el documento no tiene vencimiento."
            />

            <Input
              label="Nota"
              value={notaEdicion}
              onChangeText={setNotaEdicion}
              placeholder="Nota interna del documento"
              multiline
            />

            <View style={styles.modalActions}>
              <Button
                label="Cancelar"
                variant="outline"
                onPress={() => setModalEdicion(false)}
                style={{ flex: 1 }}
              />
              <Button
                label={guardandoEdicion ? 'Guardando...' : 'Guardar'}
                onPress={guardarEdicion}
                loading={guardandoEdicion}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <ModalPagosFactura
        visible={modalPagos}
        onClose={() => setModalPagos(false)}
        facturaId={facturaId}
        saldoUsd={detalle.saldoUsd}
        esCompra={Boolean(esCompra)}
        tasaActual={tasaActual}
        onSaved={() => void cargar(false)}
      />

      <ModalAjusteFactura
        visible={modalAjuste}
        onClose={() => setModalAjuste(false)}
        facturaId={facturaId}
        totalUsd={Number(detalle.factura.totalUsd) || 0}
        pagadoUsd={detalle.totalAbonado}
        onSaved={() => void cargar(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 100 },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    padding: 20,
  },
  headerCard: { padding: 16 },
  headerTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  title: { fontSize: 20, fontWeight: '800', color: COLORS.primary },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: 3 },
  profitHint: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 8,
    lineHeight: 16,
  },
  ajusteRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 4 },
  ajusteMonto: { fontSize: 15, fontWeight: '800', color: COLORS.danger },
  ajusteDetalle: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3, lineHeight: 17 },
  card: { padding: 16 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  itemName: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  itemDetail: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  itemTotal: { fontSize: 14, fontWeight: '800', color: COLORS.primary },
  emptyText: { fontSize: 13, color: COLORS.textMuted, fontStyle: 'italic' },
  abonoCard: { padding: 14, marginBottom: 8 },
  abonoTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  abonoAmount: { fontSize: 16, fontWeight: '800', color: COLORS.secondary },
  abonoDetail: { fontSize: 11, color: COLORS.textSecondary, marginTop: 3 },
  referencePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.infoBg,
    borderWidth: 1.5,
    borderColor: '#B9D7EA',
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: 6,
  },
  referenceLabel: {
    fontSize: 8,
    fontWeight: '800',
    color: COLORS.primaryLight,
    letterSpacing: 0.6,
  },
  referenceValue: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  grupoPago: { fontSize: 10, color: COLORS.textMuted, marginTop: 4, fontStyle: 'italic' },
  anularAbonoText: { fontSize: 11, color: COLORS.danger, fontWeight: '800', marginTop: 6 },
  abonoBs: { fontSize: 12, color: COLORS.textSecondary, fontWeight: '600' },
  saldoCard: { padding: 18, alignItems: 'center', marginTop: 16, marginBottom: 14 },
  saldoLabel: { fontSize: 10, fontWeight: '800', color: COLORS.textMuted, letterSpacing: 1 },
  saldoValue: { fontSize: 32, fontWeight: '800', color: COLORS.accent, marginVertical: 4 },
  saldoBs: { fontSize: 12, color: COLORS.textSecondary },
  saldoHint: { fontSize: 10, color: COLORS.textMuted, marginTop: 4, textAlign: 'center' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: {
    backgroundColor: COLORS.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    maxHeight: '90%',
  },
  modalScroll: { flexShrink: 1, maxHeight: 520 },
  modalTitle: { fontSize: 22, fontWeight: '800', color: COLORS.primary },
  modalSubtitle: { fontSize: 12, color: COLORS.textSecondary, marginTop: 4, marginBottom: 16 },
  modalLabel: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 8 },
  methodsRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12 },
  modalSummary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: COLORS.subtle,
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },
  modalSummaryLabel: { fontSize: 12, color: COLORS.textSecondary },
  modalSummaryValue: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  modalActions: { flexDirection: 'row', gap: 10 },
});
