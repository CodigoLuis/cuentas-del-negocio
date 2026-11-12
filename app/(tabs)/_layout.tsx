import { Tabs, useNavigation } from 'expo-router';
import { StyleSheet, Text, TouchableOpacity, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DrawerActions } from 'expo-router/react-navigation';
import { COLORS } from '../../src/components/ui';

function TabIcon({ icon, color, focused }: { icon: string; color: ColorValue; focused: boolean }) {
  return (
    <View style={[styles.iconPill, focused && styles.iconPillActive]}>
      <Text style={[styles.icon, { color }]}>{icon}</Text>
    </View>
  );
}

export default function TabsLayout() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const paddingBottom = Math.max(insets.bottom, 8);

  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        headerStyle: { backgroundColor: '#1B4F72' },
        headerTintColor: '#FFF',
        headerTitleStyle: { fontWeight: '700' },
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.textMuted,
        tabBarLabelStyle: styles.label,
        tabBarStyle: {
          height: 58 + paddingBottom,
          paddingBottom,
          paddingTop: 8,
          backgroundColor: '#FFF',
          borderTopColor: '#E3E8EF',
        },
        headerLeft: () => (
          <TouchableOpacity
            style={{ marginLeft: 16 }}
            onPress={() => navigation.dispatch(DrawerActions.openDrawer())}
          >
            <Text style={{ fontSize: 24, color: '#FFF' }}>☰</Text>
          </TouchableOpacity>
        ),
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: 'Inicio',
          tabBarIcon: ({ color, focused }) => <TabIcon icon="🏠" color={color} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="facturas"
        options={{
          title: 'Ventas',
          tabBarIcon: ({ color, focused }) => <TabIcon icon="🧾" color={color} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="clientes"
        options={{
          title: 'Personas',
          tabBarIcon: ({ color, focused }) => <TabIcon icon="👥" color={color} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="compras"
        options={{
          title: 'Compras',
          tabBarIcon: ({ color, focused }) => <TabIcon icon="🛒" color={color} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="configuracion"
        options={{
          title: 'Más',
          tabBarIcon: ({ color, focused }) => <TabIcon icon="⋯" color={color} focused={focused} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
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
  label: { fontSize: 10, fontWeight: '700' },
});
