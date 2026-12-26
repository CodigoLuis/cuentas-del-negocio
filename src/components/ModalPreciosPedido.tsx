import { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, COLORS, Input } from './ui';
import { NumeroDecimal } from './NumeroDecimal';
import { parsearDecimal, parsearMonto } from '../lib/numeros';
import { formatearFecha, formatearNumero } from '../lib/format';
import type { PedidoListado } from '../db/repositories/pedidoRepo';

interface ModalPreciosPedidoProps {
  visible: boolean;
  pedido: PedidoListado | null;
  onClose: () => void;
  onConfirm: (
    precios: {
      itemId: number;
      precioUsd: number;
      cantidadEntregada: number;
    }[]
  ) => Promise<void>;
}

/**
 * Revisa y completa los precios de un pedido antes de pasarlo a la venta.
 * Un solo modal con todos los productos, para no repetir el flujo por cada
 * línea.
 */
export function ModalPreciosPedido({
  visible,
  pedido,
  onClose,
  onConfirm,
}: ModalPreciosPedidoProps) {
  const insets = useSafeAreaInsets();
  const [precios, setPrecios] = useState<Record<number, string>>({});
  const [cantidades, setCantidades] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const reiniciar = () => {
    if (!pedido) return;
    const preciosIniciales: Record<number, string> = {};
    const cantidadesIniciales: Record<number, string> = {};
    for (const item of pedido.items) {
      preciosIniciales[item.id] =
        item.precioEstimadoUsd > 0 ? String(item.precioEstimadoUsd).replace('.', ',') : '';
      cantidadesIniciales[item.id] = String(item.cantidadEntregada ?? item.cantidad).replace(
        '.',
        ','
      );
    }
    setPrecios(preciosIniciales);
    setCantidades(cantidadesIniciales);
    setError(null);
  };

  const filas = useMemo(() => {
    if (!pedido) return [];
    return pedido.items.map((item) => {
      const precio = parsearMonto(precios[item.id] ?? '') ?? 0;
      const cantidadEntregada = parsearDecimal(cantidades[item.id] ?? '') ?? 0;
      return {
        item,
        precio,
        cantidadEntregada,
        subtotal: Math.round(cantidadEntregada * precio * 10000) / 10000,
      };
    });
  }, [cantidades, pedido, precios]);

  const total = useMemo(() => filas.reduce((acc, fila) => acc + fila.subtotal, 0), [filas]);

  if (!pedido) return null;

  const continuar = async () => {
    setError(null);

    const sinPrecio: string[] = [];
    const sinCantidad: string[] = [];
    const datos: { itemId: number; precioUsd: number; cantidadEntregada: number }[] = [];

    for (const fila of filas) {
      if (fila.precio <= 0) sinPrecio.push(fila.item.producto);
      if (fila.cantidadEntregada <= 0) sinCantidad.push(fila.item.producto);

      if (fila.precio > 0 && fila.cantidadEntregada > 0) {
        datos.push({
          itemId: fila.item.id,
          precioUsd: fila.precio,
          cantidadEntregada: fila.cantidadEntregada,
        });
      }
    }

    if (sinPrecio.length > 0) {
      setError(`Falta el precio de: ${sinPrecio.join(', ')}.`);
      return;
    }
    if (sinCantidad.length > 0) {
      setError(`Falta la cantidad entregada de: ${sinCantidad.join(', ')}.`);
      return;
    }

    try {
      setGuardando(true);
      await onConfirm(datos);
    } catch (e: any) {
      setError(e?.message ?? 'No se pudieron guardar los precios.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      onShow={reiniciar}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          style={styles.backdrop}
          onPress={onClose}
        />
        <View
          style={[styles.sheet, { paddingBottom: Math.max(20, insets.bottom + 14) }]}
          accessibilityViewIsModal
        >
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Precios del pedido</Text>
              <Text style={styles.subtitle}>
                {pedido.persona} · {formatearFecha(pedido.fechaPedido)}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
              onPress={onClose}
              style={styles.close}
              hitSlop={8}
            >
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.notice}>
              <Text style={styles.noticeTitle}>Antes de facturar</Text>
              <Text style={styles.noticeText}>
                Completá el precio de cada producto. Se guarda en el pedido y se carga en la venta
                para que solo revises la forma de pago.
              </Text>
            </View>

            {filas.map(({ item, subtotal, cantidadEntregada }, indice) => (
              <View key={item.id} style={styles.itemCard}>
                <View style={styles.itemHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName}>{item.producto}</Text>
                    <Text style={styles.itemMeta}>
                      Pedido: {item.cantidad} {item.unidad}
                      {item.estado ? ` · ${item.estado}` : ''}
                      {item.nota ? ` · ${item.nota}` : ''}
                    </Text>
                    {item.preciosCompraUsd && item.preciosCompraUsd.length > 0 ? (
                      <Text style={styles.costHint}>
                        Compra:{' '}
                        {item.preciosCompraUsd
                          .map((precio) => `$${formatearNumero(precio, 2)}`)
                          .join(' · ')}{' '}
                        por {item.unidad}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={styles.itemNumber}>{indice + 1}</Text>
                </View>

                <View style={styles.priceRow}>
                  <Input
                    label={`Entregada (${item.unidad})`}
                    value={cantidades[item.id] ?? ''}
                    onChangeText={(valor) => {
                      setCantidades((actuales) => ({ ...actuales, [item.id]: valor }));
                      setError(null);
                    }}
                    placeholder="0,00"
                    keyboardType="numeric"
                    containerStyle={{ flex: 0.8, marginBottom: 0 }}
                  />
                  <Input
                    label={`Precio por ${item.unidad}`}
                    value={precios[item.id] ?? ''}
                    onChangeText={(valor) => {
                      setPrecios((actuales) => ({ ...actuales, [item.id]: valor }));
                      setError(null);
                    }}
                    placeholder="0,00"
                    keyboardType="numeric"
                    containerStyle={{ flex: 1.2, marginBottom: 0 }}
                  />
                </View>

                {cantidadEntregada < item.cantidad ? (
                  <Text style={styles.partialHint}>
                    Faltan {item.cantidad - cantidadEntregada} {item.unidad}. La factura saldrá solo
                    por lo entregado.
                  </Text>
                ) : null}

                <View style={styles.subtotalLine}>
                  <Text style={styles.subtotalLabel}>SUBTOTAL</Text>
                  <NumeroDecimal
                    valor={subtotal}
                    decimales={2}
                    prefijo="$"
                    style={styles.subtotalValue}
                  />
                </View>
              </View>
            ))}

            <View style={styles.summary}>
              <Text style={styles.summaryLabel}>TOTAL ESTIMADO DEL PEDIDO</Text>
              <NumeroDecimal valor={total} decimales={2} prefijo="$" style={styles.summaryValue} />
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}
          </ScrollView>

          <View style={styles.actions}>
            <Button label="Cancelar" variant="outline" onPress={onClose} style={{ flex: 1 }} />
            <Button
              label={guardando ? 'Guardando...' : 'Continuar a la venta'}
              onPress={continuar}
              loading={guardando}
              style={{ flex: 1.5 }}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  sheet: {
    backgroundColor: COLORS.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 18,
    maxHeight: '92%',
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 10 },
  title: { fontSize: 21, fontWeight: '800', color: COLORS.primary },
  subtitle: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  close: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { fontSize: 14, fontWeight: '700', color: COLORS.textSecondary },
  body: { flexShrink: 1 },
  bodyContent: { paddingBottom: 12 },
  notice: {
    backgroundColor: COLORS.infoBg,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  noticeTitle: { fontSize: 11, fontWeight: '800', color: COLORS.primary, marginBottom: 3 },
  noticeText: { fontSize: 11, color: COLORS.textSecondary, lineHeight: 16 },
  itemCard: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    backgroundColor: COLORS.bg,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 8,
  },
  itemName: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  itemMeta: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  costHint: { fontSize: 10.5, color: COLORS.textMuted, marginTop: 3, fontWeight: '600' },
  itemNumber: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.textMuted,
    backgroundColor: COLORS.card,
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  priceRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  partialHint: {
    fontSize: 10.5,
    color: COLORS.accent,
    marginTop: 6,
    fontWeight: '600',
  },
  subtotalLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 6,
  },
  subtotalBox: { minWidth: 82, alignItems: 'flex-end', paddingBottom: 8 },
  subtotalLabel: {
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: COLORS.textMuted,
  },
  subtotalValue: { fontSize: 15, fontWeight: '800', color: COLORS.primary, marginTop: 2 },
  summary: {
    backgroundColor: COLORS.subtle,
    borderRadius: 10,
    padding: 12,
    marginTop: 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: { fontSize: 10, fontWeight: '800', color: COLORS.textMuted, letterSpacing: 0.6 },
  summaryValue: { fontSize: 20, fontWeight: '800', color: COLORS.primary },
  error: { fontSize: 12, color: COLORS.danger, marginTop: 10, lineHeight: 17 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 10 },
});
