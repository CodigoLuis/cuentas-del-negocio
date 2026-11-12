import { Pressable, StyleSheet, Text, View } from 'react-native';
import { usePathname, useRouter, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { obtenerSeccion, type SeccionMenu } from '../lib/navegacion';
import { COLORS } from './ui';

interface ItemBarra {
  seccion: SeccionMenu;
  label: string;
  icon: string;
  route: string;
}

const ITEMS: ItemBarra[] = [
  { seccion: 'dashboard', label: 'Inicio', icon: '🏠', route: '/dashboard' },
  { seccion: 'facturas', label: 'Ventas', icon: '🧾', route: '/facturas' },
  { seccion: 'clientes', label: 'Personas', icon: '👥', route: '/clientes' },
  { seccion: 'compras', label: 'Compras', icon: '🛒', route: '/compras' },
  { seccion: 'configuracion', label: 'Más', icon: '⋯', route: '/configuracion' },
];

/**
 * Barra inferior equivalente a las pestañas principales.
 * Se muestra en las vistas internas (formularios, detalles, reportes) que no
 * viven dentro del navegador de pestañas, para que el menú principal no
 * desaparezca al abrir una opción desde el drawer.
 */
export function BottomNav() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const activa = obtenerSeccion(pathname);
  const paddingBottom = Math.max(insets.bottom, 8);

  return (
    <View style={[styles.bar, { height: 58 + paddingBottom, paddingBottom }]}>
      {ITEMS.map((item) => {
        const seleccionada = item.seccion === activa;
        const color = seleccionada ? COLORS.primary : COLORS.textMuted;
        return (
          <Pressable
            key={item.seccion}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            accessibilityState={{ selected: seleccionada }}
            style={styles.item}
            onPress={() => router.replace(item.route as Href)}
          >
            <View style={[styles.iconPill, seleccionada && styles.iconPillActive]}>
              <Text style={[styles.icon, { color }]}>{item.icon}</Text>
            </View>
            <Text style={[styles.label, { color, fontWeight: seleccionada ? '800' : '600' }]}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: 70,
    paddingTop: 8,
    paddingBottom: 8,
    backgroundColor: '#FFF',
    borderTopWidth: 1,
    borderTopColor: '#E3E8EF',
    flexDirection: 'row',
    alignItems: 'center',
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  iconPill: {
    width: 38,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillActive: {
    backgroundColor: COLORS.infoBg,
  },
  icon: { fontSize: 20 },
  label: { fontSize: 10 },
});
