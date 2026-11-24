import { useCallback, useEffect, useRef, useState } from 'react';
import { Drawer } from 'expo-router/drawer';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  ActivityIndicator,
  AppState,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { usePathname, useRouter, type Href } from 'expo-router';
import { DrawerActions } from 'expo-router/react-navigation';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useDatabase } from '../src/hooks/useDatabase';
import { useAppStore } from '../src/store/useAppStore';
import { obtenerContexto } from '../src/services/contextoService';
import { BackButton, COLORS } from '../src/components/ui';
import { BottomNav } from '../src/components/BottomNav';
import { esOpcionActiva, obtenerSeccion } from '../src/lib/navegacion';

interface MenuItem {
  title: string;
  icon: string;
  route: string;
}

const MENUS_DINAMICOS: Record<string, MenuItem[]> = {
  dashboard: [
    { title: 'Resumen General', icon: '🏠', route: '/dashboard' },
    { title: 'Jornada', icon: '📅', route: '/jornada' },
    { title: 'Análisis del negocio', icon: '📊', route: '/analisis' },
    { title: 'Origen del dinero', icon: '🔎', route: '/origen-dinero' },
    { title: 'Caja y Bolsillos', icon: '💰', route: '/caja/movimientos' },
    { title: 'Datos de cobro', icon: '💳', route: '/cobro/datos' },
  ],
  facturas: [
    { title: 'Facturas de ventas', icon: '🧾', route: '/facturas' },
    { title: 'Nueva Venta', icon: '➕', route: '/venta/nueva' },
    { title: 'Cierre por fechas', icon: '🗓️', route: '/cierres' },
    { title: 'Ganancias', icon: '📈', route: '/ganancias' },
  ],
  compras: [
    { title: 'Facturas de compras', icon: '📥', route: '/compras' },
    { title: 'Registrar Compra', icon: '🛒', route: '/compra/nueva' },
    { title: 'Mermas de Inventario', icon: '📦', route: '/merma/lista' },
  ],
  clientes: [
    { title: 'Directorio', icon: '👥', route: '/clientes' },
    { title: 'Cartera por fecha', icon: '💳', route: '/cartera' },
    { title: 'Nuevo Cliente/Proveedor', icon: '➕', route: '/cliente/nuevo' },
    { title: 'Pedidos y Encargos', icon: '📝', route: '/pedido/lista' },
  ],
  configuracion: [
    { title: 'Ajustes Generales', icon: '⚙️', route: '/configuracion' },
    { title: 'Catálogo y estados', icon: '📦', route: '/producto/lista' },
    { title: 'Registrar ingreso', icon: '💵', route: '/caja/ingreso' },
    { title: 'Cambiar Moneda', icon: '🔄', route: '/conversion/nueva' },
    { title: 'Gastos', icon: '💸', route: '/gasto/lista' },
    { title: 'Tasa de Cambio', icon: '💱', route: '/tasa/nueva' },
    { title: 'Backup / Restaurar', icon: '💾', route: '/respaldo' },
  ],
};

const ETIQUETAS_SECCION: Record<string, string> = {
  dashboard: 'INICIO',
  facturas: 'VENTAS',
  compras: 'COMPRAS',
  clientes: 'PERSONAS',
  configuracion: 'CONFIGURACIÓN',
};

/** Rutas que ya muestran la barra inferior nativa del navegador de pestañas. */
const RUTAS_PRINCIPALES = ['/dashboard', '/facturas', '/clientes', '/compras', '/configuracion'];

function CustomDrawerContent(props: any) {
  const router = useRouter();
  const pathname = usePathname();
  const nombreNegocio = useAppStore((state) => state.nombreNegocio);
  const setDesbloqueado = useAppStore((state) => state.setDesbloqueado);

  const seccionActiva = obtenerSeccion(pathname);
  const opciones = MENUS_DINAMICOS[seccionActiva] ?? MENUS_DINAMICOS.dashboard;

  const navegar = (ruta: string) => {
    props.navigation.dispatch(DrawerActions.closeDrawer());
    setTimeout(() => router.push(ruta as Href), 220);
  };

  const bloquear = () => {
    props.navigation.dispatch(DrawerActions.closeDrawer());
    setDesbloqueado(false);
    router.replace('/pin');
  };

  return (
    <View style={styles.drawerContainer}>
      <ScrollView style={{ flex: 1 }}>
        <View style={styles.drawerHeader}>
          <Text style={styles.drawerTitle}>{nombreNegocio || 'Cuentas del Negocio'}</Text>
          <Text style={styles.drawerSubtitle}>
            Sección: {ETIQUETAS_SECCION[seccionActiva] ?? seccionActiva.toUpperCase()}
          </Text>
        </View>

        <View style={styles.drawerSection}>
          <Text style={styles.sectionTitle}>OPCIONES DISPONIBLES</Text>
          {opciones.map((op) => {
            const activa = esOpcionActiva(pathname, op.route);
            return (
              <TouchableOpacity
                key={`${op.route}-${op.title}`}
                style={[styles.drawerItem, activa && styles.drawerItemActive]}
                onPress={() => navegar(op.route)}
                accessibilityRole="button"
                accessibilityState={{ selected: activa }}
              >
                <Text style={styles.drawerIcon}>{op.icon}</Text>
                <Text style={[styles.drawerText, activa && styles.drawerTextActive]}>
                  {op.title}
                </Text>
                {activa ? <View style={styles.drawerActiveDot} /> : null}
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      <View style={styles.drawerFooter}>
        <TouchableOpacity style={styles.drawerItem} onPress={bloquear}>
          <Text style={styles.drawerIcon}>🔒</Text>
          <Text style={styles.drawerText}>Bloquear app</Text>
        </TouchableOpacity>
        <Text style={styles.versionText}>Cuentas del Negocio · v1.0.0</Text>
      </View>
    </View>
  );
}

export default function RootLayout() {
  const { isReady, error } = useDatabase();
  const router = useRouter();
  const pathname = usePathname();
  const desbloqueado = useAppStore((state) => state.desbloqueado);
  const operacionExterna = useAppStore((state) => state.operacionExterna);
  const setDesbloqueado = useAppStore((state) => state.setDesbloqueado);
  const [verificandoAcceso, setVerificandoAcceso] = useState(true);
  const [hayNegocio, setHayNegocio] = useState(false);
  const bloqueoEnSegundoPlano = useRef<number | null>(null);

  const renderHeaderLeft = useCallback(() => <BackButton />, []);

  useEffect(() => {
    if (!isReady) return;
    let activo = true;

    (async () => {
      try {
        const contexto = await obtenerContexto();
        if (!activo) return;
        setHayNegocio(Boolean(contexto));
        if (!contexto) setDesbloqueado(false);
      } catch (errorAcceso) {
        console.error('Error verificando el acceso:', errorAcceso);
      } finally {
        if (activo) setVerificandoAcceso(false);
      }
    })();

    return () => {
      activo = false;
    };
  }, [isReady, pathname, setDesbloqueado]);

  const esRutaPublica =
    pathname === '/' || pathname === '/index' || pathname === '/onboarding' || pathname === '/pin';

  const esRutaPrincipal = RUTAS_PRINCIPALES.includes(pathname);
  const mostrarBarraInferior =
    !verificandoAcceso && !esRutaPublica && desbloqueado && hayNegocio && !esRutaPrincipal;

  useEffect(() => {
    if (verificandoAcceso || esRutaPublica || desbloqueado) return;
    router.replace(hayNegocio ? '/pin' : '/onboarding');
  }, [desbloqueado, esRutaPublica, hayNegocio, router, verificandoAcceso]);

  useEffect(() => {
    if (!desbloqueado || operacionExterna) return;

    const suscripcion = AppState.addEventListener('change', (estado) => {
      if (estado === 'background') {
        bloqueoEnSegundoPlano.current = Date.now();
        return;
      }

      if (estado === 'active' && bloqueoEnSegundoPlano.current) {
        const tiempoFuera = Date.now() - bloqueoEnSegundoPlano.current;
        bloqueoEnSegundoPlano.current = null;
        // Evita bloquear al abrir el selector de archivos, compartir o una cámara.
        if (tiempoFuera >= 10 * 60_000) {
          setDesbloqueado(false);
          router.replace('/pin');
        }
      }
    });

    return () => suscripcion.remove();
  }, [desbloqueado, operacionExterna, router, setDesbloqueado]);

  if (error) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.errorTitle}>Error al cargar la base de datos</Text>
        <Text style={styles.errorText}>{error}</Text>
      </View>
    );
  }

  if (!isReady) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Preparando base de datos...</Text>
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="light" hidden={false} />
        <View style={styles.appContainer}>
          <Drawer
            drawerContent={(props) => <CustomDrawerContent {...props} />}
            screenOptions={{
              headerStyle: { backgroundColor: COLORS.primary },
              headerTintColor: '#FFFFFF',
              headerTitleStyle: { fontWeight: '700' },
              drawerStyle: { backgroundColor: COLORS.bg, width: 288 },
              swipeEdgeWidth: 60,
            }}
          >
            <Drawer.Screen name="(tabs)" options={{ headerShown: false, swipeEnabled: true }} />
            <Drawer.Screen
              name="index"
              options={{
                headerShown: false,
                swipeEnabled: false,
                drawerItemStyle: { display: 'none' },
              }}
            />
            <Drawer.Screen
              name="onboarding"
              options={{
                headerShown: false,
                swipeEnabled: false,
                drawerItemStyle: { display: 'none' },
              }}
            />
            <Drawer.Screen
              name="pin"
              options={{
                headerShown: false,
                swipeEnabled: false,
                drawerItemStyle: { display: 'none' },
              }}
            />
            <Drawer.Screen name="caja/movimientos" options={{ title: 'Caja y Bolsillos' }} />
            <Drawer.Screen name="caja/ingreso" options={{ title: 'Registrar ingreso' }} />
            <Drawer.Screen name="jornada" options={{ title: 'Jornada' }} />
            <Drawer.Screen name="cartera" options={{ title: 'Cartera por fecha' }} />
            <Drawer.Screen name="origen-dinero" options={{ title: 'Origen del dinero' }} />
            <Drawer.Screen name="cierres" options={{ title: 'Cierre por fechas' }} />
            <Drawer.Screen name="ganancias" options={{ title: 'Ganancias' }} />
            <Drawer.Screen name="analisis" options={{ title: 'Análisis del negocio' }} />
            <Drawer.Screen name="conversion/nueva" options={{ title: 'Cambiar moneda' }} />
            <Drawer.Screen name="gasto/nuevo" options={{ title: 'Registrar gasto' }} />
            <Drawer.Screen name="gasto/lista" options={{ title: 'Gastos' }} />
            <Drawer.Screen name="respaldo" options={{ title: 'Backup y restauración' }} />
            <Drawer.Screen name="cobro/datos" options={{ title: 'Datos de cobro' }} />
            <Drawer.Screen name="venta/nueva" options={{ title: 'Nueva venta' }} />
            <Drawer.Screen name="cliente/nuevo" options={{ title: 'Cliente / Proveedor' }} />
            <Drawer.Screen
              name="cliente/[id]"
              options={{ title: 'Cuenta de la persona', headerLeft: renderHeaderLeft }}
            />
            <Drawer.Screen name="compra/nueva" options={{ title: 'Registrar compra' }} />
            <Drawer.Screen name="merma/lista" options={{ title: 'Mermas de inventario' }} />
            <Drawer.Screen name="merma/nueva" options={{ title: 'Registrar merma' }} />
            <Drawer.Screen name="pedido/nuevo" options={{ title: 'Pedido' }} />
            <Drawer.Screen name="pedido/lista" options={{ title: 'Pedidos y encargos' }} />
            <Drawer.Screen name="tasa/nueva" options={{ title: 'Tasa de cambio' }} />
            <Drawer.Screen
              name="factura/[id]"
              options={{ title: 'Detalle de factura', headerLeft: renderHeaderLeft }}
            />
            <Drawer.Screen name="producto/nuevo" options={{ title: 'Nuevo producto' }} />
            <Drawer.Screen name="producto/lista" options={{ title: 'Catálogo y estados' }} />
            <Drawer.Screen name="estado/nuevo" options={{ title: 'Nuevo estado' }} />
          </Drawer>
          {mostrarBarraInferior ? <BottomNav /> : null}
        </View>

        {verificandoAcceso || (!esRutaPublica && !desbloqueado) ? (
          <View style={styles.accessOverlay}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>Verificando acceso...</Text>
          </View>
        ) : null}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  appContainer: { flex: 1 },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    padding: 24,
  },
  loadingText: { marginTop: 16, fontSize: 14, color: COLORS.textSecondary },
  accessOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    zIndex: 1000,
    elevation: 1000,
  },
  errorTitle: { fontSize: 18, fontWeight: '700', color: COLORS.danger, marginBottom: 8 },
  errorText: { fontSize: 13, color: COLORS.textSecondary, textAlign: 'center' },
  drawerContainer: { flex: 1, backgroundColor: COLORS.bg },
  drawerHeader: { padding: 24, backgroundColor: COLORS.primary, paddingTop: 60 },
  drawerTitle: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
  drawerSubtitle: { fontSize: 12, color: '#B9D7EA', marginTop: 4 },
  drawerSection: { paddingVertical: 12 },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.textMuted,
    paddingHorizontal: 24,
    marginBottom: 8,
    letterSpacing: 1,
  },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingLeft: 20,
    paddingRight: 24,
    borderLeftWidth: 4,
    borderLeftColor: 'transparent',
  },
  drawerItemActive: {
    backgroundColor: COLORS.infoBg,
    borderLeftColor: COLORS.primary,
  },
  drawerIcon: { fontSize: 18, marginRight: 12 },
  drawerText: { flex: 1, fontSize: 15, fontWeight: '600', color: COLORS.text },
  drawerTextActive: { color: COLORS.primary, fontWeight: '800' },
  drawerActiveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
    marginLeft: 10,
  },
  drawerFooter: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingBottom: 18,
    paddingTop: 6,
  },
  versionText: {
    fontSize: 11,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 4,
  },
});
