import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { requerirContexto, type ContextoNegocio } from '../../src/services/contextoService';
import { listarPersonas } from '../../src/services/personaService';
import {
  listarCatalogo,
  listarCategorias,
  listarEstados,
} from '../../src/services/productoService';
import { crearCompra } from '../../src/services/compraService';
import { programarRecordatorioFactura } from '../../src/services/notificacionService';
import { ModalTasaGlobal } from '../../src/components/ModalTasaGlobal';
import { ModalProducto } from '../../src/components/ModalProducto';
import { ModalEstado } from '../../src/components/ModalEstado';
import { ModalCategoria } from '../../src/components/ModalCategoria';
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
  formatearNumero,
  hoyFechaInput,
  parsearFechaInput,
  tasaParaInput,
  validarVencimientoIso,
} from '../../src/lib/format';
import { parsearDecimal, parsearMonto } from '../../src/lib/numeros';
import { estadoInicial } from '../../src/lib/estados';
import { descripcionPersona } from '../../src/lib/personas';
import type { Persona } from '../../src/db/repositories/personaRepo';
import type {
  EstadoProducto,
  ProductoBase,
  ProductoConStock,
} from '../../src/db/repositories/productoRepo';
import {
  obtenerBolsillos,
  type Bolsillos,
  type UbicacionCaja,
} from '../../src/db/repositories/cajaRepo';

interface LineaCompra {
  productoBaseId: number;
  estadoId: number | null;
  nombre: string;
  unidad: string;
  cantidad: number;
  costoUnitarioUsd: number;
}

const BOLSILLOS: { key: UbicacionCaja; label: string; icon: string }[] = [
  { key: 'efectivo', label: 'Efectivo Bs', icon: 'ðŸ’µ' },
  { key: 'banco', label: 'Banco Bs', icon: 'ðŸ¦' },
  { key: 'divisas', label: 'DÃ³lares', icon: 'ðŸ’µ' },
];

export default function NuevaCompra() {
  const router = useRouter();
  const [contexto, setContexto] = useState<ContextoNegocio | null>(null);
  const [proveedores, setProveedores] = useState<Persona[]>([]);
  const [productos, setProductos] = useState<ProductoConStock[]>([]);
  const [estados, setEstados] = useState<EstadoProducto[]>([]);
  const [categorias, setCategorias] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [guardando, setGuardando] = useState(false);

  const [proveedor, setProveedor] = useState<Persona | null>(null);
  const [categoriaFiltro, setCategoriaFiltro] = useState<string | null>(null);
  const [producto, setProducto] = useState<ProductoConStock | null>(null);
  const [estado, setEstado] = useState<EstadoProducto | null>(null);
  const [cantidad, setCantidad] = useState('');
  const [costo, setCosto] = useState('');
  const [items, setItems] = useState<LineaCompra[]>([]);
  const [contado, setContado] = useState(true);
  const [bolsillo, setBolsillo] = useState<UbicacionCaja>('efectivo');
  const [bolsillos, setBolsillos] = useState<Bolsillos | null>(null);
  const [pagoInicial, setPagoInicial] = useState('');
  const [bolsilloInicial, setBolsilloInicial] = useState<UbicacionCaja>('efectivo');
  const [pagoInicialError, setPagoInicialError] = useState<string | null>(null);
  const [proveedorError, setProveedorError] = useState<string | null>(null);
  const [productoError, setProductoError] = useState<string | null>(null);
  const [cantidadError, setCantidadError] = useState<string | null>(null);
  const [costoError, setCostoError] = useState<string | null>(null);
  const [tasaError, setTasaError] = useState<string | null>(null);
  const [itemsError, setItemsError] = useState<string | null>(null);
  const [modalConfirmacion, setModalConfirmacion] = useState(false);
  const [fecha, setFecha] = useState(hoyFechaInput());
  const [fechaError, setFechaError] = useState<string | null>(null);
  const [fechaVencimiento, setFechaVencimiento] = useState('');
  const [vencimientoError, setVencimientoError] = useState<string | null>(null);
  const [tasaCompra, setTasaCompra] = useState('');
  const tasaTocada = useRef(false);
  const [modalTasa, setModalTasa] = useState(false);
  const [modalProducto, setModalProducto] = useState(false);
  const [modalEstado, setModalEstado] = useState(false);
  const [modalCategoria, setModalCategoria] = useState(false);

  const tasaAplicada = parsearDecimal(tasaCompra) ?? 0;
  const pagoInicialNum = parsearMonto(pagoInicial) ?? 0;

  const cargar = useCallback(async () => {
    try {
      const [ctx, provs, prods, ests, cats] = await Promise.all([
        requerirContexto(),
        listarPersonas('proveedores'),
        listarCatalogo(),
        listarEstados(),
        listarCategorias(),
      ]);
      setContexto(ctx);
      setBolsillos(await obtenerBolsillos(ctx.negocio.id));
      setProveedores(provs);
      setProductos(prods);
      setEstados(ests);
      setCategorias(cats);
      setEstado((actual) => actual ?? estadoInicial(ests));
      if (!tasaTocada.current) {
        setTasaCompra(tasaParaInput(ctx.tasa?.tasaBsUsd));
      }
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'No se pudieron cargar los datos de la compra.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  const total = useMemo(
    () => items.reduce((acc, item) => acc + item.cantidad * item.costoUnitarioUsd, 0),
    [items]
  );

  const disponibleEn = (ubicacion: UbicacionCaja) => {
    if (!bolsillos) return { usd: 0, bs: null as number | null };
    if (ubicacion === 'divisas') return { usd: bolsillos.divisasUsd, bs: null };
    const bs = ubicacion === 'banco' ? bolsillos.bancoVes : bolsillos.efectivoVes;
    return { usd: tasaAplicada > 0 ? bs / tasaAplicada : 0, bs };
  };

  const disponibleTexto = (ubicacion: UbicacionCaja) => {
    const disponible = disponibleEn(ubicacion);
    if (ubicacion === 'divisas') return `$${formatearNumero(disponible.usd, 2)}`;
    return `Bs. ${formatearNumero(disponible.bs ?? 0, 2)} (â‰ˆ $${formatearNumero(
      disponible.usd,
      2
    )})`;
  };

  const productosFiltrados = useMemo(
    () =>
      categoriaFiltro ? productos.filter((item) => item.categoria === categoriaFiltro) : productos,
    [categoriaFiltro, productos]
  );

  const alCrearProducto = (creado: ProductoBase) => {
    const nuevo: ProductoConStock = { ...creado, stock: 0, preciosCompraUsd: [] };
    setProductos((actuales) =>
      [...actuales, nuevo].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    );
    if (creado.categoria) {
      const categoriaCreada = creado.categoria;
      setCategorias((actuales) =>
        actuales.includes(categoriaCreada)
          ? actuales
          : [...actuales, categoriaCreada].sort((a, b) => a.localeCompare(b, 'es'))
      );
      setCategoriaFiltro(categoriaCreada);
    }
    setProducto(nuevo);
  };

  const alCrearEstado = (creado: EstadoProducto) => {
    setEstados((actuales) =>
      [...actuales, creado].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    );
    setEstado(creado);
  };

  const alCrearCategoria = (nombre: string) => {
    setCategorias((actuales) =>
      actuales.includes(nombre)
        ? actuales
        : [...actuales, nombre].sort((a, b) => a.localeCompare(b, 'es'))
    );
    setCategoriaFiltro(nombre);
  };

  const agregarLinea = (cantidadNum: number, costoNum: number) => {
    if (!producto) return;
    setItems((actuales) => [
      ...actuales,
      {
        productoBaseId: producto.id,
        estadoId: estado?.id ?? null,
        nombre: producto.nombre,
        unidad: producto.unidadDefault ?? 'kg',
        cantidad: cantidadNum,
        costoUnitarioUsd: costoNum,
      },
    ]);
    setCantidad('');
    setCosto('');
    setProducto(null);
  };

  const agregarProducto = () => {
    setProductoError(null);
    setCantidadError(null);
    setCostoError(null);

    if (!producto) {
      setProductoError('Selecciona un producto.');
      Alert.alert('Falta el producto', 'Selecciona un producto de la lista.');
      return;
    }
    const cantidadNum = parsearMonto(cantidad);
    const costoNum = parsearMonto(costo);

    if (!cantidadNum || cantidadNum <= 0) {
      setCantidadError('Escribe una cantidad mayor a 0.');
      Alert.alert('Cantidad invÃ¡lida', 'Escribe una cantidad mayor a 0.');
      return;
    }
    if (costoNum === null || costoNum < 0) {
      setCostoError('Escribe un costo vÃ¡lido.');
      Alert.alert('Costo invÃ¡lido', 'Escribe un costo vÃ¡lido.');
      return;
    }

    agregarLinea(cantidadNum, costoNum);
  };

  const limpiarFormulario = () => {
    setProveedor(null);
    setCategoriaFiltro(null);
    setProducto(null);
    setEstado(estadoInicial(estados));
    setCantidad('');
    setCosto('');
    setItems([]);
    setContado(true);
    setBolsillo('efectivo');
    setPagoInicial('');
    setBolsilloInicial('efectivo');
    setFecha(hoyFechaInput());
    setFechaError(null);
    setFechaVencimiento('');
    setVencimientoError(null);
    setPagoInicialError(null);
    setProveedorError(null);
    setProductoError(null);
    setCantidadError(null);
    setCostoError(null);
    setTasaError(null);
    setItemsError(null);
    tasaTocada.current = false;
    setTasaCompra(tasaParaInput(contexto?.tasa?.tasaBsUsd));
  };

  const validarFormulario = (): { fechaIso: string; vencimientoIso: string | null } | null => {
    setProveedorError(null);
    setProductoError(null);
    setCantidadError(null);
    setCostoError(null);
    setTasaError(null);
    setItemsError(null);
    setFechaError(null);
    setVencimientoError(null);
    setPagoInicialError(null);

    if (!contexto?.tasa) {
      Alert.alert('Falta la tasa', 'Registra la tasa del dÃ­a antes de comprar.');
      return null;
    }

    let valido = true;

    if (!proveedor) {
      setProveedorError('Selecciona un proveedor.');
      valido = false;
    }
    if (items.length === 0) {
      setItemsError('Agrega al menos un producto a la compra.');
      if (!producto) {
        setProductoError('Selecciona un producto y agrÃ©galo a la compra.');
      } else {
        const cantidadActual = parsearMonto(cantidad);
        const costoActual = parsearMonto(costo);
        if (!cantidadActual || cantidadActual <= 0) {
          setCantidadError('Escribe una cantidad mayor a 0.');
        }
        if (costoActual === null || costoActual < 0) {
          setCostoError('Escribe un costo vÃ¡lido.');
        }
      }
      valido = false;
    }
    if (!tasaAplicada || tasaAplicada <= 0) {
      setTasaError('Escribe una tasa Bs/USD mayor a 0.');
      valido = false;
    }

    const fechaIso = parsearFechaInput(fecha);
    if (!fechaIso) {
      setFechaError('Usa una fecha vÃ¡lida en formato AAAA-MM-DD.');
      valido = false;
    }

    let vencimientoIso: string | null = null;
    if (!contado && fechaVencimiento.trim()) {
      vencimientoIso = parsearFechaInput(fechaVencimiento);
      if (!vencimientoIso) {
        setVencimientoError('Usa una fecha vÃ¡lida en formato AAAA-MM-DD.');
        valido = false;
      } else {
        const errorVencimiento = validarVencimientoIso(vencimientoIso, fechaIso ?? fecha);
        if (errorVencimiento) {
          setVencimientoError(errorVencimiento);
          valido = false;
        }
      }
    }

    if (!contado && pagoInicial.trim()) {
      if (!Number.isFinite(pagoInicialNum) || pagoInicialNum <= 0) {
        setPagoInicialError('Escribe un monto vÃ¡lido o deja el campo vacÃ­o.');
        valido = false;
      } else if (pagoInicialNum > total + 0.0001) {
        setPagoInicialError('El pago inicial no puede superar el total de la compra.');
        valido = false;
      }
    }

    if (!valido || !fechaIso) {
      Alert.alert('Faltan datos', 'Revisa los campos marcados en rojo antes de continuar.');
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
      'Cancelar compra',
      'Se descartarÃ¡n los datos que llevas en este formulario.',
      [
        { text: 'Seguir editando', style: 'cancel' },
        {
          text: 'SÃ­, cancelar',
          style: 'destructive',
          onPress: () => {
            setModalConfirmacion(false);
            limpiarFormulario();
            router.replace('/compras');
          },
        },
      ],
      { cancelable: true }
    );
  };

  const guardarConfirmado = async () => {
    const datos = validarFormulario();
    const ctx = contexto;
    const prov = proveedor;
    if (!datos || !ctx?.tasa || !prov) {
      setModalConfirmacion(false);
      return;
    }

    try {
      setGuardando(true);
      const factura = await crearCompra({
        negocioId: ctx.negocio.id,
        proveedorId: prov.id,
        tasaId: ctx.tasa.id,
        items: items.map((item) => ({
          productoBaseId: item.productoBaseId,
          estadoId: item.estadoId,
          cantidad: item.cantidad,
          costoUnitarioUsd: item.costoUnitarioUsd,
        })),
        contado,
        ubicacionCaja: contado ? bolsillo : undefined,
        pagoInicial:
          !contado && pagoInicialNum > 0
            ? { montoUsd: pagoInicialNum, ubicacionCaja: bolsilloInicial }
            : undefined,
        fecha: datos.fechaIso,
        fechaVencimiento: datos.vencimientoIso,
        tasaBsUsd: tasaAplicada,
      });

      if (!contado && datos.vencimientoIso) {
        try {
          await programarRecordatorioFactura({
            facturaId: factura.id,
            numero: factura.numeroFactura || `Compra #${factura.id}`,
            persona: prov.nombre,
            fechaVencimiento: datos.vencimientoIso,
            tipo: 'compra',
          });
        } catch (error) {
          console.warn('No se pudo programar el recordatorio de vencimiento:', error);
        }
      }
    } catch (e: any) {
      setModalConfirmacion(false);
      Alert.alert('Error al guardar', e?.message ?? 'No se pudo registrar la compra.');
      return;
    } finally {
      setGuardando(false);
    }

    setModalConfirmacion(false);
    limpiarFormulario();
    router.replace('/compras');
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
          <Text style={styles.rateLabel}>TASA DE ESTA COMPRA</Text>
          <Input
            value={tasaCompra}
            onChangeText={(valor) => {
              setTasaCompra(valor);
              setTasaError(null);
              tasaTocada.current = true;
            }}
            keyboardType="numeric"
            placeholder="36,50"
            containerStyle={{ marginTop: 6, marginBottom: 0 }}
            error={tasaError}
          />
          <Text style={styles.rateHint}>
            Se carga la tasa global. Si la cambias, solo aplica a esta compra.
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
          title="1. Proveedor"
          actionLabel="+ Nuevo"
          onAction={() =>
            router.push({
              pathname: '/cliente/nuevo',
              params: { tipo: 'proveedor', origen: 'compra', ts: String(Date.now()) },
            })
          }
        />
        {proveedores.length === 0 ? (
          <EmptyState
            icon="ðŸšš"
            title="No hay proveedores"
            message="Crea un proveedor para registrar la compra."
            actionLabel="Crear proveedor"
            onAction={() =>
              router.push({
                pathname: '/cliente/nuevo',
                params: { tipo: 'proveedor', origen: 'compra', ts: String(Date.now()) },
              })
            }
          />
        ) : (
          <Select
            label="Proveedor"
            value={proveedor?.id ?? null}
            options={proveedores.map((item) => ({
              label: item.nombre,
              value: item.id,
              description: descripcionPersona(item),
            }))}
            onChange={(id) => {
              setProveedor(proveedores.find((item) => item.id === id) ?? null);
              setProveedorError(null);
            }}
            placeholder="Selecciona un proveedor"
            searchable
            error={proveedorError}
          />
        )}

        <SectionTitle title="2. MercancÃ­a" />
        {productos.length === 0 ? (
          <EmptyState
            icon="ðŸ“¦"
            title="CatÃ¡logo vacÃ­o"
            message="Registra los productos que compras para poder llevar el inventario."
            actionLabel="Crear producto"
            onAction={() => setModalProducto(true)}
          />
        ) : (
          <Card style={styles.formCard}>
            <Select
              label="CategorÃ­a"
              value={categoriaFiltro ?? ''}
              options={[
                { label: 'Todas las categorÃ­as', value: '' },
                ...categorias.map((item) => ({ label: item, value: item })),
              ]}
              onChange={(valor) => {
                setCategoriaFiltro(valor || null);
                if (producto && valor && producto.categoria !== valor) setProducto(null);
              }}
              actionLabel="+ CategorÃ­a"
              onAction={() => setModalCategoria(true)}
            />

            <Select
              label="Producto"
              value={producto?.id ?? null}
              options={productosFiltrados.map((item) => ({
                label: `${item.nombre} (${item.stock} ${item.unidadDefault})`,
                value: item.id,
              }))}
              onChange={(id) => {
                setProducto(productos.find((item) => item.id === id) ?? null);
                setProductoError(null);
              }}
              placeholder={
                categoriaFiltro
                  ? 'Selecciona un producto de la categorÃ­a'
                  : 'Selecciona un producto'
              }
              searchable
              actionLabel="+ Producto"
              onAction={() => setModalProducto(true)}
              error={productoError}
              hint={
                categoriaFiltro && productosFiltrados.length === 0
                  ? 'No hay productos en esta categorÃ­a. Puedes crear uno nuevo.'
                  : undefined
              }
            />

            <Select
              label="Estado"
              value={estado?.id ?? null}
              options={estados.map((item) => ({ label: item.nombre, value: item.id }))}
              onChange={(id) => setEstado(estados.find((item) => item.id === id) ?? null)}
              placeholder="Selecciona un estado"
              searchable
              actionLabel="ï¼‹ Nuevo estado"
              onAction={() => setModalEstado(true)}
              hint={
                estados.length === 0
                  ? 'No hay estados. Crea uno para clasificar el producto.'
                  : undefined
              }
            />

            <View style={styles.twoColumns}>
              <Input
                label="Cantidad"
                value={cantidad}
                onChangeText={(valor) => {
                  setCantidad(valor);
                  setCantidadError(null);
                }}
                keyboardType="numeric"
                placeholder="0"
                containerStyle={{ flex: 1, marginBottom: 0 }}
                error={cantidadError}
              />
              <Input
                label="Costo unitario ($)"
                value={costo}
                onChangeText={(valor) => {
                  setCosto(valor);
                  setCostoError(null);
                }}
                keyboardType="numeric"
                placeholder="0,00"
                containerStyle={{ flex: 1, marginBottom: 0 }}
                error={costoError}
              />
            </View>

            <Button
              label="+ Agregar a la compra"
              variant="secondary"
              onPress={agregarProducto}
              style={{ marginTop: 12 }}
            />
          </Card>
        )}
        {itemsError ? <Text style={styles.fieldError}>{itemsError}</Text> : null}

        <SectionTitle title="3. Resumen" />
        {items.length === 0 ? (
          <Text style={styles.emptyText}>TodavÃ­a no has agregado productos.</Text>
        ) : (
          items.map((item, index) => (
            <Card key={`${item.productoBaseId}-${index}`} style={styles.lineCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.lineTitle}>{item.nombre}</Text>
                <Text style={styles.lineSubtitle}>
                  {item.cantidad} {item.unidad} Ã—{' '}
                  <NumeroDecimal valor={item.costoUnitarioUsd} decimales={2} prefijo="$" />
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <NumeroDecimal
                  valor={item.cantidad * item.costoUnitarioUsd}
                  decimales={2}
                  prefijo="$"
                  style={styles.lineTotal}
                />
                <Pressable
                  onPress={() => setItems((actuales) => actuales.filter((_, pos) => pos !== index))}
                >
                  <Text style={styles.removeText}>Quitar</Text>
                </Pressable>
              </View>
            </Card>
          ))
        )}

        <SectionTitle title="4. Fecha y forma de pago" />
        <Card style={styles.formCard}>
          <Input
            label="Fecha de la compra"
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
            label="Tipo de pago"
            value={contado ? 'contado' : 'fiado'}
            options={[
              { label: 'Contado', value: 'contado', icon: 'ðŸ’µ' },
              { label: 'Fiado', value: 'fiado', icon: 'ðŸ“' },
            ]}
            onChange={(valor) => {
              setContado(valor === 'contado');
              setVencimientoError(null);
              setPagoInicialError(null);
              if (valor === 'contado') setPagoInicial('');
            }}
          />
          {contado ? (
            <>
              <Select
                label="Â¿De quÃ© bolsillo sale el dinero?"
                value={bolsillo}
                options={BOLSILLOS.map((item) => ({
                  label: item.label,
                  value: item.key,
                  icon: item.icon,
                }))}
                onChange={setBolsillo}
              />
              <Text
                style={[
                  styles.pocketHint,
                  total > disponibleEn(bolsillo).usd + 0.01 ? styles.pocketWarning : null,
                ]}
              >
                Disponible en {BOLSILLOS.find((item) => item.key === bolsillo)?.label}:{' '}
                {disponibleTexto(bolsillo)}
              </Text>
              {total > disponibleEn(bolsillo).usd + 0.01 ? (
                <Text style={styles.pocketWarningText}>
                  El total de la compra supera lo disponible en este bolsillo. RevisÃ¡ el bolsillo o
                  el monto antes de registrar.
                </Text>
              ) : null}
            </>
          ) : (
            <>
              <Text style={styles.creditHint}>
                La compra quedarÃ¡ como cuenta por pagar al proveedor.
              </Text>
              <Input
                label="Fecha de vencimiento (opcional)"
                value={fechaVencimiento}
                onChangeText={(valor) => {
                  setFechaVencimiento(valor);
                  setVencimientoError(null);
                }}
                placeholder="AAAA-MM-DD"
                hint="Si la indicas, el panel contarÃ¡ la compra como vencida al pasar esa fecha."
                error={vencimientoError}
              />
              <Input
                label="Pago inicial (opcional) en dÃ³lares"
                value={pagoInicial}
                onChangeText={(valor) => {
                  setPagoInicial(valor);
                  setPagoInicialError(null);
                }}
                keyboardType="numeric"
                placeholder="0,00"
                hint="Si dejas algo a cuenta, se descuenta del saldo pendiente. Usa coma para los decimales."
                error={pagoInicialError}
              />
              {pagoInicialNum > 0 ? (
                <>
                  <Select
                    label="Â¿De quÃ© bolsillo sale el pago inicial?"
                    value={bolsilloInicial}
                    options={BOLSILLOS.map((item) => ({
                      label: item.label,
                      value: item.key,
                      icon: item.icon,
                    }))}
                    onChange={setBolsilloInicial}
                  />
                  <Text
                    style={[
                      styles.pocketHint,
                      pagoInicialNum > disponibleEn(bolsilloInicial).usd + 0.01
                        ? styles.pocketWarning
                        : null,
                    ]}
                  >
                    Disponible en {BOLSILLOS.find((item) => item.key === bolsilloInicial)?.label}:{' '}
                    {disponibleTexto(bolsilloInicial)}
                  </Text>
                  {pagoInicialNum > disponibleEn(bolsilloInicial).usd + 0.01 ? (
                    <Text style={styles.pocketWarningText}>
                      El pago inicial supera lo disponible en este bolsillo.
                    </Text>
                  ) : null}
                </>
              ) : null}
            </>
          )}
        </Card>

        <View style={styles.totalBox}>
          <Text style={styles.totalLabel}>TOTAL DE LA COMPRA</Text>
          <View style={styles.totalRow}>
            <Text style={styles.totalRowLabel}>DÃ³lares</Text>
            <NumeroDecimal valor={total} decimales={4} prefijo="$" style={styles.totalValue} />
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalRowLabel}>BolÃ­vares</Text>
            <NumeroDecimal
              valor={total * tasaAplicada}
              decimales={4}
              prefijo="Bs. "
              style={styles.totalBsValue}
            />
          </View>
        </View>

        <Button
          label={guardando ? 'Guardando...' : 'Registrar compra'}
          onPress={solicitarConfirmacion}
          loading={guardando}
        />
        <Button
          label="Cancelar compra"
          variant="outline"
          onPress={cancelarOperacion}
          style={{ marginTop: 10 }}
        />
        <View style={{ height: 90 }} />

        <Modal visible={modalConfirmacion} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Revisa la compra</Text>
              <Text style={styles.modalSubtitle}>
                Confirma que todo estÃ¡ correcto antes de guardar. Si algo no cuadra, vuelve al
                formulario.
              </Text>

              <KeyValueRow label="Proveedor" value={proveedor?.nombre ?? 'â€”'} />
              <KeyValueRow
                label="CÃ©dula / TelÃ©fono"
                value={proveedor ? descripcionPersona(proveedor) : 'â€”'}
              />
              <KeyValueRow label="Productos" value={`${items.length}`} />
              <KeyValueRow
                label="Total USD"
                value={<NumeroDecimal valor={total} decimales={4} prefijo="$" />}
              />
              <KeyValueRow
                label="Total Bs"
                value={<NumeroDecimal valor={total * tasaAplicada} decimales={4} prefijo="Bs. " />}
              />
              <KeyValueRow label="Tipo de pago" value={contado ? 'Contado' : 'Fiado'} />
              {contado ? (
                <KeyValueRow
                  label="Bolsillo"
                  value={BOLSILLOS.find((item) => item.key === bolsillo)?.label ?? bolsillo}
                />
              ) : (
                <>
                  <KeyValueRow
                    label="Pago inicial"
                    value={
                      pagoInicialNum > 0 ? (
                        <Text>
                          <NumeroDecimal valor={pagoInicialNum} decimales={4} prefijo="$" />
                          {` Â· ${
                            BOLSILLOS.find((item) => item.key === bolsilloInicial)?.label ??
                            bolsilloInicial
                          }`}
                        </Text>
                      ) : (
                        'Sin pago inicial'
                      )
                    }
                  />
                  <KeyValueRow
                    label="Saldo pendiente"
                    value={
                      <NumeroDecimal
                        valor={Math.max(0, total - pagoInicialNum)}
                        decimales={4}
                        prefijo="$"
                      />
                    }
                  />
                </>
              )}
              <KeyValueRow label="Fecha" value={fecha} />
              {!contado && fechaVencimiento ? (
                <KeyValueRow label="Vencimiento" value={fechaVencimiento} />
              ) : null}

              <View style={styles.modalActions}>
                <Button
                  label="Revisar otra vez"
                  variant="outline"
                  onPress={() => setModalConfirmacion(false)}
                />
                <Button
                  label={guardando ? 'Guardando...' : 'Guardar compra'}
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

        <ModalProducto
          visible={modalProducto}
          onClose={() => setModalProducto(false)}
          onCreated={alCrearProducto}
          categoriaInicial={categoriaFiltro}
        />

        <ModalEstado
          visible={modalEstado}
          onClose={() => setModalEstado(false)}
          onCreated={alCrearEstado}
        />

        <ModalCategoria
          visible={modalCategoria}
          onClose={() => setModalCategoria(false)}
          onCreated={alCrearCategoria}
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
  emptyText: { fontSize: 13, color: COLORS.textMuted, fontStyle: 'italic' },
  fieldError: { color: COLORS.danger, fontSize: 12, marginTop: 6 },
  creditHint: { fontSize: 12, color: COLORS.textSecondary, marginTop: 4, lineHeight: 18 },
  pocketHint: { fontSize: 11.5, color: COLORS.textSecondary, marginTop: 6 },
  pocketWarning: { color: COLORS.danger, fontWeight: '700' },
  pocketWarningText: {
    fontSize: 11,
    color: COLORS.danger,
    marginTop: 4,
    lineHeight: 16,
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
  removeText: { fontSize: 11, color: COLORS.danger, fontWeight: '700', marginTop: 4 },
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
  totalValue: { fontSize: 22, fontWeight: '800', color: COLORS.primary },
  totalBsValue: { fontSize: 18, fontWeight: '800', color: COLORS.primary },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(15, 35, 50, 0.55)',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
  },
  modalTitle: { fontSize: 20, fontWeight: '800', color: COLORS.primary },
  modalSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 4,
    marginBottom: 14,
    lineHeight: 18,
  },
  modalActions: { flexDirection: 'column', gap: 10, marginTop: 16 },
});
