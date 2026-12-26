import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { requerirContexto, type ContextoNegocio } from '../../src/services/contextoService';
import { listarPersonas } from '../../src/services/personaService';
import { listarCatalogo, listarEstados } from '../../src/services/productoService';
import { crearFacturaVenta } from '../../src/services/ventaService';
import { marcarPedidoFactura, pedidoPorId } from '../../src/services/pedidoService';
import { programarRecordatorioFactura } from '../../src/services/notificacionService';
import { ModalTasaGlobal } from '../../src/components/ModalTasaGlobal';
import { TecladoSeguro } from '../../src/components/TecladoSeguro';
import { NumeroDecimal } from '../../src/components/NumeroDecimal';
import {
  Button,
  Card,
  COLORS,
  EmptyState,
  Input,
  KeyValueRow,
  SectionTitle,
  Select,
} from '../../src/components/ui';
import {
  formatearMoneda,
  formatearNumero,
  hoyFechaInput,
  parsearFechaInput,
  tasaParaInput,
  validarVencimientoIso,
} from '../../src/lib/format';
import { parsearDecimal, parsearMonto } from '../../src/lib/numeros';
import { estadoInicial } from '../../src/lib/estados';
import { descripcionPersona } from '../../src/lib/personas';
import { FORMAS_PAGO_FACTURA, type FormaPagoFactura } from '../../src/lib/pagos';
import type { Persona } from '../../src/db/repositories/personaRepo';
import type { EstadoProducto, ProductoConStock } from '../../src/db/repositories/productoRepo';

interface LineaVenta {
  productoBaseId: number;
  estadoId: number | null;
  nombre: string;
  unidad: string;
  cantidad: number;
  precioUnitarioUsd: number;
}

function categoriaDe(producto: ProductoConStock): string {
  return producto.categoria?.trim() || 'Sin categoría';
}

export default function NuevaVenta() {
  const router = useRouter();
  const { pedidoId } = useLocalSearchParams<{ pedidoId?: string }>();
  const pedidoOrigenId = Number(pedidoId) || null;
  const pedidoAplicado = useRef(false);
  const [contexto, setContexto] = useState<ContextoNegocio | null>(null);
  const [clientes, setClientes] = useState<Persona[]>([]);
  const [productos, setProductos] = useState<ProductoConStock[]>([]);
  const [estados, setEstados] = useState<EstadoProducto[]>([]);
  const [loading, setLoading] = useState(true);
  const [guardando, setGuardando] = useState(false);

  const [cliente, setCliente] = useState<Persona | null>(null);
  const [producto, setProducto] = useState<ProductoConStock | null>(null);
  const [categoriaFiltro, setCategoriaFiltro] = useState('todas');
  const [estado, setEstado] = useState<EstadoProducto | null>(null);
  const [cantidad, setCantidad] = useState('');
  const [precio, setPrecio] = useState('');
  const [items, setItems] = useState<LineaVenta[]>([]);
  const [fecha, setFecha] = useState(hoyFechaInput());
  const [fechaError, setFechaError] = useState<string | null>(null);
  const [fechaVencimiento, setFechaVencimiento] = useState('');
  const [vencimientoError, setVencimientoError] = useState<string | null>(null);
  const [formaPago, setFormaPago] = useState<FormaPagoFactura>('credito');
  const [referenciaPago, setReferenciaPago] = useState('');
  const [referenciaError, setReferenciaError] = useState<string | null>(null);
  const [tasaVenta, setTasaVenta] = useState('');
  const tasaTocada = useRef(false);
  const [modalTasa, setModalTasa] = useState(false);
  const [modalConfirmacion, setModalConfirmacion] = useState(false);
  const [modalLinea, setModalLinea] = useState(false);
  const [lineaEditando, setLineaEditando] = useState<number | null>(null);
  const [cantidadEdicion, setCantidadEdicion] = useState('');
  const [precioEdicion, setPrecioEdicion] = useState('');

  const tasaAplicada = parsearDecimal(tasaVenta) ?? 0;

  const cargar = useCallback(async () => {
    try {
      const [ctx, cls, prods, ests, pedidoOrigen] = await Promise.all([
        requerirContexto(),
        listarPersonas('clientes'),
        listarCatalogo(),
        listarEstados(),
        pedidoOrigenId ? pedidoPorId(pedidoOrigenId) : Promise.resolve(null),
      ]);
      setContexto(ctx);
      setClientes(cls);
      setProductos(prods);
      setEstados(ests);
      setEstado((actual) => actual ?? estadoInicial(ests));
      if (!tasaTocada.current) {
        setTasaVenta(tasaParaInput(ctx.tasa?.tasaBsUsd));
      }

      if (pedidoOrigen && !pedidoAplicado.current) {
        pedidoAplicado.current = true;
        setCliente(cls.find((item) => item.id === pedidoOrigen.personaId) ?? null);
        setItems(
          pedidoOrigen.items.map((item) => ({
            productoBaseId: item.productoBaseId,
            estadoId: item.estadoId,
            nombre: item.producto,
            unidad: item.unidad,
            cantidad: item.cantidadEntregada ?? item.cantidad,
            precioUnitarioUsd: item.precioEstimadoUsd || 0,
          }))
        );
      }
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'No se pudieron cargar los datos de la venta.');
    } finally {
      setLoading(false);
    }
  }, [pedidoOrigenId]);

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  const total = useMemo(
    () => items.reduce((acc, item) => acc + item.cantidad * item.precioUnitarioUsd, 0),
    [items]
  );

  const categorias = useMemo(() => {
    const nombres = new Set<string>();
    for (const item of productos) nombres.add(categoriaDe(item));
    return ['todas', ...Array.from(nombres).sort((a, b) => a.localeCompare(b))];
  }, [productos]);

  const productosFiltrados = useMemo(() => {
    const filtrados =
      categoriaFiltro === 'todas'
        ? productos
        : productos.filter((item) => categoriaDe(item) === categoriaFiltro);

    return [...filtrados].sort((a, b) => {
      const aSinStock = a.stock <= 0 ? 1 : 0;
      const bSinStock = b.stock <= 0 ? 1 : 0;
      if (aSinStock !== bSinStock) return aSinStock - bSinStock;
      return a.nombre.localeCompare(b.nombre);
    });
  }, [categoriaFiltro, productos]);

  const cambiarCategoria = (valor: string) => {
    setCategoriaFiltro(valor);
    if (producto && valor !== 'todas' && categoriaDe(producto) !== valor) {
      setProducto(null);
    }
  };

  const seleccionarProducto = (id: number) => {
    const elegido = productos.find((item) => item.id === id) ?? null;
    setProducto(elegido);
    if (elegido?.ultimoEstadoId) {
      const estadoCompra = estados.find((item) => item.id === elegido.ultimoEstadoId);
      if (estadoCompra) setEstado(estadoCompra);
    }
  };

  const agregarLinea = (cantidadNum: number, precioNum: number) => {
    if (!producto) return;
    setItems((actuales) => [
      ...actuales,
      {
        productoBaseId: producto.id,
        estadoId: estado?.id ?? null,
        nombre: producto.nombre,
        unidad: producto.unidadDefault ?? 'kg',
        cantidad: cantidadNum,
        precioUnitarioUsd: precioNum,
      },
    ]);
    setCantidad('');
    setPrecio('');
    setProducto(null);
  };

  const agregarProducto = () => {
    if (!producto) {
      Alert.alert('Falta el producto', 'Selecciona un producto de la lista.');
      return;
    }
    const cantidadNum = parsearDecimal(cantidad);
    const precioNum = parsearMonto(precio);

    if (!cantidadNum || cantidadNum <= 0) {
      Alert.alert('Cantidad inválida', 'Escribe una cantidad mayor a 0.');
      return;
    }
    if (precioNum === null || precioNum < 0) {
      Alert.alert('Precio inválido', 'Escribe un precio válido.');
      return;
    }

    if (cantidadNum > producto.stock) {
      Alert.alert(
        'Aviso de stock',
        `Estás vendiendo ${cantidadNum} ${producto.unidadDefault} y el stock registrado es ${producto.stock}. ¿Continuar?`,
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Sí, continuar', onPress: () => agregarLinea(cantidadNum, precioNum) },
        ]
      );
      return;
    }

    agregarLinea(cantidadNum, precioNum);
  };

  const eliminarLinea = (index: number) => {
    setItems((actuales) => actuales.filter((_, posicion) => posicion !== index));
  };

  const abrirEdicionLinea = (index: number) => {
    const item = items[index];
    if (!item) return;
    setLineaEditando(index);
    setCantidadEdicion(String(item.cantidad).replace('.', ','));
    setPrecioEdicion(String(item.precioUnitarioUsd).replace('.', ','));
    setModalLinea(true);
  };

  const guardarEdicionLinea = () => {
    if (lineaEditando === null) return;

    const cantidadNum = parsearDecimal(cantidadEdicion) ?? 0;
    const precioNum = parsearMonto(precioEdicion) ?? 0;

    if (cantidadNum <= 0) {
      Alert.alert('Cantidad inválida', 'Escribe una cantidad mayor a 0.');
      return;
    }
    if (precioNum <= 0) {
      Alert.alert('Precio inválido', 'Escribe un precio mayor a 0.');
      return;
    }

    setItems((actuales) =>
      actuales.map((item, posicion) =>
        posicion === lineaEditando
          ? { ...item, cantidad: cantidadNum, precioUnitarioUsd: precioNum }
          : item
      )
    );
    setModalLinea(false);
    setLineaEditando(null);
  };

  const limpiarFormulario = () => {
    setCliente(null);
    setProducto(null);
    setEstado(estadoInicial(estados));
    setCantidad('');
    setPrecio('');
    setItems([]);
    setFecha(hoyFechaInput());
    setFechaError(null);
    setFechaVencimiento('');
    setVencimientoError(null);
    setFormaPago('credito');
    setReferenciaPago('');
    setReferenciaError(null);
    tasaTocada.current = false;
    setTasaVenta(tasaParaInput(contexto?.tasa?.tasaBsUsd));
  };

  const validarFormulario = (): {
    fechaIso: string;
    vencimientoIso: string | null;
  } | null => {
    if (!contexto?.tasa) {
      Alert.alert('Falta la tasa', 'Registra la tasa del día antes de facturar.');
      return null;
    }
    if (!cliente) {
      Alert.alert('Falta el cliente', 'Selecciona a quién le estás vendiendo.');
      return null;
    }
    if (items.length === 0) {
      Alert.alert('Factura vacía', 'Agrega al menos un producto.');
      return null;
    }
    if (!tasaAplicada || tasaAplicada <= 0) {
      Alert.alert('Tasa inválida', 'Escribe una tasa Bs/USD mayor a 0 para esta venta.');
      return null;
    }

    const fechaIso = parsearFechaInput(fecha);
    if (!fechaIso) {
      setFechaError('Usa una fecha válida en formato AAAA-MM-DD.');
      Alert.alert('Fecha inválida', 'Corrige la fecha antes de guardar la venta.');
      return null;
    }

    let vencimientoIso: string | null = null;
    if (formaPago === 'credito' && fechaVencimiento.trim()) {
      vencimientoIso = parsearFechaInput(fechaVencimiento);
      if (!vencimientoIso) {
        setVencimientoError('Usa una fecha válida en formato AAAA-MM-DD.');
        Alert.alert('Vencimiento inválido', 'Corrige la fecha de vencimiento antes de guardar.');
        return null;
      }
      const errorVencimiento = validarVencimientoIso(vencimientoIso, fechaIso);
      if (errorVencimiento) {
        setVencimientoError(errorVencimiento);
        Alert.alert('Vencimiento inválido', errorVencimiento);
        return null;
      }
    }

    if (formaPago === 'transferencia' && !referenciaPago.trim()) {
      setReferenciaError('Escribe el código o referencia de la operación.');
      Alert.alert(
        'Falta la referencia',
        'Para el pago por transferencia escribe el código de la operación.'
      );
      return null;
    }

    return { fechaIso, vencimientoIso };
  };

  const solicitarConfirmacion = () => {
    if (!validarFormulario()) return;
    setModalConfirmacion(true);
  };

  const cancelarOperacion = () => {
    Alert.alert(
      'Cancelar venta',
      'Se descartarán los datos que llevas en este formulario.',
      [
        { text: 'Seguir editando', style: 'cancel' },
        {
          text: 'Sí, cancelar',
          style: 'destructive',
          onPress: () => {
            setModalConfirmacion(false);
            limpiarFormulario();
            router.replace('/facturas');
          },
        },
      ],
      { cancelable: true }
    );
  };

  const guardarConfirmado = async () => {
    const datos = validarFormulario();
    const ctx = contexto;
    const cli = cliente;

    if (!datos || !ctx?.tasa || !cli) {
      setModalConfirmacion(false);
      return;
    }

    try {
      setGuardando(true);
      const factura = await crearFacturaVenta(
        ctx.negocio.id,
        cli.id,
        ctx.tasa.id,
        items.map((item) => ({
          productoBaseId: item.productoBaseId,
          estadoId: item.estadoId,
          cantidad: item.cantidad,
          precioUnitarioUsd: item.precioUnitarioUsd,
        })),
        {
          fecha: datos.fechaIso,
          formaPago,
          fechaVencimiento: datos.vencimientoIso,
          tasaBsUsd: tasaAplicada,
          referenciaPago: formaPago === 'transferencia' ? referenciaPago : undefined,
        }
      );

      if (pedidoOrigenId) {
        try {
          await marcarPedidoFactura(pedidoOrigenId, factura.id);
        } catch (error) {
          console.warn('No se pudo enlazar el pedido con la factura:', error);
        }
      }

      if (formaPago === 'credito' && datos.vencimientoIso) {
        try {
          await programarRecordatorioFactura({
            facturaId: factura.id,
            numero: factura.numeroFactura || `Factura #${factura.id}`,
            persona: cli.nombre,
            fechaVencimiento: datos.vencimientoIso,
            tipo: 'venta',
          });
        } catch (error) {
          console.warn('No se pudo programar el recordatorio de vencimiento:', error);
        }
      }
    } catch (e: any) {
      setModalConfirmacion(false);
      Alert.alert('Error al guardar', e?.message ?? 'No se pudo registrar la venta.');
      return;
    } finally {
      setGuardando(false);
    }

    // La factura ya está guardada. La limpieza y la navegación van fuera del
    // try para no mostrar un error de guardado si falla la pantalla siguiente.
    setModalConfirmacion(false);
    limpiarFormulario();
    router.replace('/facturas');
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <TecladoSeguro>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.rateBox}>
          <Text style={styles.rateLabel}>TASA DE ESTA VENTA</Text>
          <Input
            value={tasaVenta}
            onChangeText={(valor) => {
              setTasaVenta(valor);
              tasaTocada.current = true;
            }}
            keyboardType="numeric"
            placeholder="36,50"
            containerStyle={{ marginTop: 6, marginBottom: 0 }}
          />
          <Text style={styles.rateHint}>
            Se carga la tasa global. Si la cambias, solo aplica a esta venta.
          </Text>
          <Button
            label="Actualizar tasa global"
            variant="outline"
            compact
            onPress={() => setModalTasa(true)}
            style={{ marginTop: 10 }}
          />
        </View>

        <SectionTitle
          title="1. Cliente"
          actionLabel="+ Nuevo"
          onAction={() =>
            router.push({
              pathname: '/cliente/nuevo',
              params: { tipo: 'cliente', origen: 'venta', ts: String(Date.now()) },
            })
          }
        />
        {clientes.length === 0 ? (
          <EmptyState
            icon="👤"
            title="No hay clientes"
            message="Crea un cliente para poder emitir la factura."
            actionLabel="Crear cliente"
            onAction={() =>
              router.push({
                pathname: '/cliente/nuevo',
                params: { tipo: 'cliente', origen: 'venta', ts: String(Date.now()) },
              })
            }
          />
        ) : (
          <Select
            label="Cliente"
            value={cliente?.id ?? null}
            options={clientes.map((item) => ({
              label: item.nombre,
              value: item.id,
              description: descripcionPersona(item),
            }))}
            onChange={(id) => setCliente(clientes.find((item) => item.id === id) ?? null)}
            placeholder="Selecciona un cliente"
            searchable
          />
        )}

        <SectionTitle title="2. Producto" />
        {productos.length === 0 ? (
          <EmptyState
            icon="📦"
            title="Catálogo vacío"
            message="Registra los productos desde Configuración antes de vender."
          />
        ) : (
          <Card style={styles.formCard}>
            <Select
              label="Categoría"
              value={categoriaFiltro}
              options={categorias.map((categoria) => ({
                label: categoria === 'todas' ? 'Todas las categorías' : categoria,
                value: categoria,
              }))}
              onChange={cambiarCategoria}
              hint="Filtra los productos para encontrar más rápido el que vas a vender."
            />

            <Select
              label="Producto"
              value={producto?.id ?? null}
              options={productosFiltrados.map((item) => ({
                label: `${item.nombre} (${item.stock} ${item.unidadDefault})`,
                value: item.id,
                disabled: item.stock <= 0,
                icon: item.stock <= 0 ? '🚫' : undefined,
              }))}
              onChange={seleccionarProducto}
              placeholder="Selecciona un producto"
              searchable
              hint="Los productos sin stock aparecen al final y no se pueden seleccionar."
            />

            <Select
              label="Estado"
              value={estado?.id ?? null}
              options={estados.map((item) => ({ label: item.nombre, value: item.id }))}
              onChange={(id) => setEstado(estados.find((item) => item.id === id) ?? null)}
              placeholder="Selecciona un estado"
              searchable
              hint={
                estados.length === 0
                  ? 'No hay estados. Puedes continuar sin estado o crearlos en Configuración.'
                  : undefined
              }
            />

            <View style={styles.twoColumns}>
              <Input
                label="Cantidad"
                value={cantidad}
                onChangeText={setCantidad}
                keyboardType="numeric"
                placeholder="0"
                containerStyle={{ flex: 1, marginBottom: 0 }}
              />
              <Input
                label="Precio unitario ($)"
                value={precio}
                onChangeText={setPrecio}
                keyboardType="numeric"
                placeholder="0,00"
                containerStyle={{ flex: 1, marginBottom: 0 }}
              />
            </View>

            {producto ? (
              <View style={styles.productHints}>
                <Text style={styles.stockHint}>
                  Stock disponible: {producto.stock} {producto.unidadDefault}
                </Text>
                {producto.preciosCompraUsd.length > 0 ? (
                  <>
                    <Text style={styles.costHint}>
                      Último precio de compra: ${formatearNumero(producto.preciosCompraUsd[0], 4)} /{' '}
                      {producto.unidadDefault ?? 'kg'}
                    </Text>
                    {producto.preciosCompraUsd.length > 1 ? (
                      <Text style={styles.costHintSecondary}>
                        Otros precios en existencia:{' '}
                        {producto.preciosCompraUsd
                          .slice(1)
                          .map((precio) => `$${formatearNumero(precio, 4)}`)
                          .join(' · ')}
                      </Text>
                    ) : null}
                  </>
                ) : (
                  <Text style={styles.costHintSecondary}>
                    Sin compras registradas con existencia para este producto.
                  </Text>
                )}
              </View>
            ) : null}

            <Button
              label="+ Agregar a la factura"
              variant="secondary"
              onPress={agregarProducto}
              style={{ marginTop: 12 }}
            />
          </Card>
        )}

        <SectionTitle title="3. Productos agregados" />
        {items.length === 0 ? (
          <Text style={styles.emptyText}>Todavía no has agregado productos.</Text>
        ) : (
          items.map((item, index) => (
            <Card key={`${item.productoBaseId}-${index}`} style={styles.lineCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.lineTitle}>{item.nombre}</Text>
                <Text style={styles.lineSubtitle}>
                  {item.cantidad} {item.unidad} ×{' '}
                  <NumeroDecimal valor={item.precioUnitarioUsd} decimales={2} prefijo="$" />
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <NumeroDecimal
                  valor={item.cantidad * item.precioUnitarioUsd}
                  decimales={2}
                  prefijo="$"
                  style={styles.lineTotal}
                />
                <View style={styles.lineActions}>
                  <Pressable onPress={() => abrirEdicionLinea(index)}>
                    <Text style={styles.editText}>Editar</Text>
                  </Pressable>
                  <Pressable onPress={() => eliminarLinea(index)}>
                    <Text style={styles.removeText}>Quitar</Text>
                  </Pressable>
                </View>
              </View>
            </Card>
          ))
        )}

        {items.some((item) => item.precioUnitarioUsd <= 0) ? (
          <Text style={styles.priceWarning}>
            Hay líneas con precio $0. Tocá “Editar” en la línea para completar el precio antes de
            emitir.
          </Text>
        ) : null}

        <View style={styles.totalBox}>
          <Text style={styles.totalLabel}>TOTAL DE LA VENTA</Text>
          <View style={styles.totalRow}>
            <Text style={styles.totalRowLabel}>Dólares</Text>
            <NumeroDecimal valor={total} decimales={4} prefijo="$" style={styles.totalValue} />
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalRowLabel}>Bolívares</Text>
            <NumeroDecimal
              valor={total * tasaAplicada}
              decimales={4}
              prefijo="Bs. "
              style={styles.totalBsValue}
            />
          </View>
        </View>

        <SectionTitle title="4. Fecha y forma de pago" />
        <Card style={styles.formCard}>
          <Input
            label="Fecha de la venta"
            value={fecha}
            onChangeText={(valor) => {
              setFecha(valor);
              setFechaError(null);
            }}
            placeholder="AAAA-MM-DD"
            hint="Por defecto se carga la fecha de hoy. Puedes cambiarla."
            error={fechaError}
          />
          <Select
            label="Forma de pago"
            value={formaPago}
            options={FORMAS_PAGO_FACTURA}
            onChange={(valor) => {
              setFormaPago(valor);
              setVencimientoError(null);
              setReferenciaError(null);
              if (valor !== 'transferencia') setReferenciaPago('');
            }}
            hint={
              formaPago === 'credito'
                ? 'La factura queda pendiente y se cobra con abonos.'
                : 'Se registrará el pago completo en la caja al emitir la factura.'
            }
          />
          {formaPago === 'credito' ? (
            <Input
              label="Fecha de vencimiento (opcional)"
              value={fechaVencimiento}
              onChangeText={(valor) => {
                setFechaVencimiento(valor);
                setVencimientoError(null);
              }}
              placeholder="AAAA-MM-DD"
              hint="Si la indicas, el panel contará la factura como vencida al pasar esa fecha."
              error={vencimientoError}
            />
          ) : null}
        </Card>

        <SectionTitle title="5. Pago" />
        <Card style={styles.formCard}>
          {formaPago === 'credito' ? (
            <Text style={styles.paymentHint}>
              Factura a crédito: no se registra un pago ahora. Se cobra con abonos.
            </Text>
          ) : (
            <>
              <Text style={styles.paymentHint}>
                {formaPago === 'transferencia'
                  ? 'Se registrará el pago completo al emitir la factura.'
                  : `Se registrará el pago completo en ${
                      formaPago === 'efectivo_usd' ? 'dólares' : 'bolívares'
                    } al emitir la factura.`}
              </Text>
              <Text style={styles.paymentPaid}>✓ Se marcará como pagada al emitir</Text>
              {formaPago === 'transferencia' ? (
                <Input
                  label="Código de la operación *"
                  value={referenciaPago}
                  onChangeText={(valor) => {
                    setReferenciaPago(valor);
                    setReferenciaError(null);
                  }}
                  placeholder="Ej: 482913"
                  hint="Código o referencia de la transferencia bancaria."
                  maxLength={40}
                  error={referenciaError}
                />
              ) : null}
            </>
          )}

          <View style={styles.paymentTotals}>
            <KeyValueRow
              label="Total en dólares"
              value={<NumeroDecimal valor={total} decimales={4} prefijo="$" />}
            />
            <KeyValueRow
              label="Total en bolívares"
              value={<NumeroDecimal valor={total * tasaAplicada} decimales={4} prefijo="Bs. " />}
            />
          </View>
        </Card>

        <Button
          label={guardando ? 'Guardando...' : 'Emitir factura'}
          onPress={solicitarConfirmacion}
          loading={guardando}
          disabled={!cliente || items.length === 0}
        />
        <Button
          label="Cancelar venta"
          variant="outline"
          onPress={cancelarOperacion}
          style={{ marginTop: 10 }}
        />
        <View style={{ height: 90 }} />

        <Modal
          visible={modalLinea}
          animationType="fade"
          transparent
          onRequestClose={() => setModalLinea(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.modalOverlay}
          >
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Editar línea</Text>
              <Text style={styles.modalSubtitle}>
                {lineaEditando !== null ? items[lineaEditando]?.nombre : ''}
              </Text>
              <Input
                label="Cantidad"
                value={cantidadEdicion}
                onChangeText={setCantidadEdicion}
                keyboardType="numeric"
                placeholder="0"
              />
              <Input
                label="Precio unitario ($)"
                value={precioEdicion}
                onChangeText={setPrecioEdicion}
                keyboardType="numeric"
                placeholder="0,00"
              />
              <View style={styles.modalActionsRow}>
                <Button
                  label="Cancelar"
                  variant="outline"
                  onPress={() => setModalLinea(false)}
                  style={{ flex: 1 }}
                />
                <Button label="Guardar" onPress={guardarEdicionLinea} style={{ flex: 1 }} />
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        <Modal visible={modalConfirmacion} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Revisa la venta</Text>
              <Text style={styles.modalSubtitle}>
                Confirma que todo está correcto antes de emitir la factura. Si algo no cuadra,
                vuelve al formulario.
              </Text>

              <ScrollView style={styles.confirmScroll} showsVerticalScrollIndicator={false}>
                <KeyValueRow label="Cliente" value={cliente?.nombre ?? '—'} />
                <KeyValueRow
                  label="Cédula / Teléfono"
                  value={cliente ? descripcionPersona(cliente) : '—'}
                />
                <KeyValueRow label="Productos" value={`${items.length}`} />
                <View style={styles.confirmProducts}>
                  {items.map((item, index) => (
                    <Text key={`${item.productoBaseId}-${index}`} style={styles.confirmProductLine}>
                      • {item.cantidad} {item.unidad} {item.nombre} — $
                      {formatearMoneda(item.cantidad * item.precioUnitarioUsd)}
                    </Text>
                  ))}
                </View>
                <KeyValueRow
                  label="Total USD"
                  value={<NumeroDecimal valor={total} decimales={4} prefijo="$" />}
                />
                <KeyValueRow
                  label="Total Bs"
                  value={
                    <NumeroDecimal valor={total * tasaAplicada} decimales={4} prefijo="Bs. " />
                  }
                />
                <KeyValueRow
                  label="Tasa aplicada"
                  value={<NumeroDecimal valor={tasaAplicada} decimales={4} prefijo="Bs. " />}
                />
                <KeyValueRow
                  label="Forma de pago"
                  value={
                    FORMAS_PAGO_FACTURA.find((opcion) => opcion.value === formaPago)?.label ??
                    formaPago
                  }
                />
                <KeyValueRow label="Fecha" value={fecha} />
                {formaPago === 'credito' && fechaVencimiento.trim() ? (
                  <KeyValueRow label="Vencimiento" value={fechaVencimiento} />
                ) : null}
                {formaPago === 'transferencia' && referenciaPago.trim() ? (
                  <KeyValueRow label="Referencia" value={referenciaPago} />
                ) : null}
              </ScrollView>

              <View style={styles.modalActions}>
                <Button
                  label="Revisar otra vez"
                  variant="outline"
                  onPress={() => setModalConfirmacion(false)}
                />
                <Button
                  label={guardando ? 'Guardando...' : 'Guardar venta'}
                  onPress={guardarConfirmado}
                  loading={guardando}
                />
              </View>
            </View>
          </View>
        </Modal>

        <ModalTasaGlobal
          visible={modalTasa}
          onClose={() => setModalTasa(false)}
          onUpdated={() => cargar()}
        />
      </ScrollView>
    </TecladoSeguro>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 100 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg },
  rateBox: {
    backgroundColor: COLORS.infoBg,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#D6E6F2',
  },
  rateLabel: { fontSize: 10, fontWeight: '800', color: COLORS.primaryLight, letterSpacing: 0.8 },
  rateValue: { fontSize: 18, fontWeight: '800', color: COLORS.primary, marginTop: 2 },
  rateHint: { fontSize: 11, color: COLORS.textSecondary, marginTop: 3 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap' },
  formCard: { padding: 16 },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 8,
    marginBottom: 8,
  },
  twoColumns: { flexDirection: 'row', gap: 10, marginTop: 6 },
  stockHint: { fontSize: 12, color: COLORS.textSecondary, marginTop: 10 },
  costHint: { fontSize: 12, color: COLORS.primary, fontWeight: '700', marginTop: 2 },
  costHintSecondary: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  productHints: { marginTop: 10, gap: 2 },
  emptyText: { fontSize: 13, color: COLORS.textMuted, fontStyle: 'italic' },
  paymentHint: { fontSize: 12, color: COLORS.textSecondary, lineHeight: 18 },
  paymentPaid: { fontSize: 12, color: COLORS.secondary, fontWeight: '700', marginTop: 8 },
  paymentTotals: {
    marginTop: 12,
    padding: 10,
    borderRadius: 10,
    backgroundColor: COLORS.subtle,
  },
  lineCard: {
    padding: 14,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  lineTitle: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  lineSubtitle: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  lineTotal: { fontSize: 15, fontWeight: '800', color: COLORS.primary },
  lineActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  editText: { fontSize: 11, color: COLORS.primary, fontWeight: '700', marginTop: 4 },
  removeText: { fontSize: 11, color: COLORS.danger, fontWeight: '700', marginTop: 4 },
  priceWarning: {
    fontSize: 12,
    color: COLORS.danger,
    fontWeight: '700',
    marginTop: 8,
    lineHeight: 17,
  },
  modalActionsRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  totalBox: {
    marginTop: 20,
    marginBottom: 16,
    padding: 16,
    backgroundColor: COLORS.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  totalLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingVertical: 4,
  },
  totalRowLabel: { fontSize: 13, color: COLORS.textSecondary, fontWeight: '600' },
  totalValue: { fontSize: 22, fontWeight: '800', color: COLORS.secondary },
  totalBsValue: { fontSize: 18, fontWeight: '800', color: COLORS.primary },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    maxHeight: '90%',
  },
  modalTitle: { fontSize: 20, fontWeight: '800', color: COLORS.primary },
  modalSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 4,
    marginBottom: 8,
    lineHeight: 17,
  },
  confirmScroll: { maxHeight: 380 },
  confirmProducts: {
    backgroundColor: COLORS.subtle,
    borderRadius: 8,
    padding: 10,
    marginBottom: 8,
    gap: 3,
  },
  confirmProductLine: { fontSize: 11, color: COLORS.textSecondary, lineHeight: 16 },
  modalActions: { flexDirection: 'column', gap: 10, marginTop: 12 },
});
