import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { duenoDelNegocio, listarPersonas } from '../../src/services/personaService';
import { Badge, Button, Card, Chip, COLORS, EmptyState, Input } from '../../src/components/ui';
import { TecladoSeguro } from '../../src/components/TecladoSeguro';
import { NumeroDecimal } from '../../src/components/NumeroDecimal';
import { ListaPaginadaFooter } from '../../src/components/ListaPaginadaFooter';
import { useListaVisible } from '../../src/hooks/useListaVisible';
import type {
  Persona,
  PersonaConSaldo,
  TipoPersonaFiltro,
} from '../../src/db/repositories/personaRepo';

const FILTROS: { key: TipoPersonaFiltro; label: string }[] = [
  { key: 'todos', label: 'Todos' },
  { key: 'clientes', label: 'Clientes' },
  { key: 'proveedores', label: 'Proveedores' },
];

function tipoPersona(persona: PersonaConSaldo): { label: string; tone: 'info' | 'neutral' } {
  if (persona.esCliente && persona.esProveedor) {
    return { label: 'Cliente y proveedor', tone: 'info' };
  }
  if (persona.esCliente) return { label: 'Cliente', tone: 'info' };
  if (persona.esProveedor) return { label: 'Proveedor', tone: 'neutral' };
  if (persona.esDueno) return { label: 'Dueño', tone: 'neutral' };
  return { label: 'Persona', tone: 'neutral' };
}

function estadoPersona(persona: PersonaConSaldo): {
  label: string;
  tone: 'success' | 'warning' | 'danger';
  color: string;
} {
  if (persona.facturasPendientes === 0) {
    return { label: 'Al día', tone: 'success', color: COLORS.secondary };
  }
  if (persona.facturasPendientes === 1 && persona.facturasVencidas === 0) {
    return { label: '1 pendiente', tone: 'warning', color: COLORS.accent };
  }
  if (persona.facturasPendientes === 1) {
    return { label: '1 vencida', tone: 'danger', color: COLORS.danger };
  }
  return {
    label: `${persona.facturasPendientes} pendientes`,
    tone: 'danger',
    color: COLORS.danger,
  };
}

function LineaFacturas({
  titulo,
  pagadas,
  pendientes,
  vencidas,
}: {
  titulo: string;
  pagadas: number;
  pendientes: number;
  vencidas: number;
}) {
  return (
    <View style={styles.statsLine}>
      <Text style={styles.statsLabel}>{titulo}</Text>
      <View style={styles.statsValues}>
        <View style={styles.statItem}>
          <View style={[styles.statDot, { backgroundColor: COLORS.secondary }]} />
          <Text style={styles.statText}>{pagadas} pagadas</Text>
        </View>
        <View style={styles.statItem}>
          <View style={[styles.statDot, { backgroundColor: COLORS.accent }]} />
          <Text style={styles.statText}>{pendientes} pendientes</Text>
        </View>
        {vencidas > 0 ? (
          <View style={styles.statItem}>
            <View style={[styles.statDot, { backgroundColor: COLORS.danger }]} />
            <Text style={[styles.statText, { color: COLORS.danger }]}>{vencidas} vencidas</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

export default function Clientes() {
  const router = useRouter();
  const [personas, setPersonas] = useState<PersonaConSaldo[]>([]);
  const [dueno, setDueno] = useState<Persona | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<TipoPersonaFiltro>('todos');
  const [busqueda, setBusqueda] = useState('');
  const [duenoExpandido, setDuenoExpandido] = useState(false);

  const cargar = useCallback(async (tipo: TipoPersonaFiltro) => {
    try {
      setError(null);
      const [data, personaDueno] = await Promise.all([listarPersonas(tipo), duenoDelNegocio()]);
      setPersonas(data);
      setDueno(personaDueno);
    } catch (e: any) {
      setError(e?.message ?? 'No se pudo cargar el directorio.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      cargar(filtro);
    }, [cargar, filtro])
  );

  const filtradas = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    const sinDueno = personas.filter((persona) => !persona.esDueno);
    if (!texto) return sinDueno;
    return sinDueno.filter(
      (persona) =>
        persona.nombre.toLowerCase().includes(texto) ||
        persona.telefono?.toLowerCase().includes(texto) ||
        persona.documentoId?.toLowerCase().includes(texto)
    );
  }, [busqueda, personas]);

  const listaVisible = useListaVisible(filtradas, {
    resetKey: `${busqueda}|${filtro}`,
  });

  const mostrarDueno = useMemo(() => {
    if (!dueno) return false;
    const texto = busqueda.trim().toLowerCase();
    if (!texto) return true;
    return (
      dueno.nombre.toLowerCase().includes(texto) ||
      Boolean(dueno.telefono?.toLowerCase().includes(texto)) ||
      Boolean(dueno.documentoId?.toLowerCase().includes(texto))
    );
  }, [busqueda, dueno]);

  return (
    <TecladoSeguro>
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Directorio</Text>
              <Text style={styles.subtitle}>Clientes, proveedores y sus saldos</Text>
            </View>
            <Button label="+ Nuevo" onPress={() => router.push('/cliente/nuevo')} compact />
          </View>

          <Input
            placeholder="Buscar por nombre, teléfono o cédula..."
            value={busqueda}
            onChangeText={setBusqueda}
            containerStyle={{ marginTop: 12, marginBottom: 10 }}
          />

          <View style={styles.chipsRow}>
            {FILTROS.map((item) => (
              <Chip
                key={item.key}
                label={item.label}
                active={filtro === item.key}
                onPress={() => setFiltro(item.key)}
              />
            ))}
          </View>
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        {dueno && mostrarDueno ? (
          <Card style={styles.ownerCard}>
            <Pressable
              onPress={() => setDuenoExpandido((actual) => !actual)}
              accessibilityRole="button"
              accessibilityState={{ expanded: duenoExpandido }}
              accessibilityLabel="Mi persona, dueño del negocio"
            >
              <View style={styles.ownerRow}>
                <Text style={styles.ownerIcon}>👑</Text>
                <Text style={styles.ownerLabel}>MI PERSONA</Text>
                <Badge label="Dueño" tone="warning" />
                <View style={{ flex: 1 }} />
                <Text style={styles.ownerChevron}>{duenoExpandido ? '▴' : '▾'}</Text>
              </View>
            </Pressable>

            {duenoExpandido ? (
              <View style={styles.ownerDetails}>
                <Text style={styles.ownerName}>{dueno.nombre}</Text>
                <Text style={styles.ownerMeta}>
                  {dueno.documentoId || 'Sin cédula'} · {dueno.telefono || 'Sin teléfono'}
                </Text>
                <Pressable
                  onPress={() =>
                    router.push({ pathname: '/cliente/[id]', params: { id: String(dueno.id) } })
                  }
                  accessibilityRole="button"
                  style={styles.ownerEditLink}
                >
                  <Text style={styles.ownerEdit}>Editar datos personales ›</Text>
                </Pressable>
              </View>
            ) : null}
          </Card>
        ) : null}

        {loading && personas.length === 0 ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 50 }} />
        ) : (
          <FlatList
            data={listaVisible.recortados}
            keyExtractor={(item) => item.id.toString()}
            contentContainerStyle={styles.listContent}
            ListFooterComponent={
              <ListaPaginadaFooter
                mostrados={listaVisible.mostrados}
                total={listaVisible.total}
                onVerMas={listaVisible.mostrarMas}
                etiqueta="personas"
              />
            }
            renderItem={({ item }) => {
              const tipo = tipoPersona(item);
              const estado = estadoPersona(item);
              const mostrarVentas = item.ventasPagadas + item.ventasPendientes > 0;
              const mostrarCompras = item.comprasPagadas + item.comprasPendientes > 0;
              return (
                <Pressable
                  onPress={() =>
                    router.push({ pathname: '/cliente/[id]', params: { id: String(item.id) } })
                  }
                >
                  <Card
                    style={[styles.card, { borderLeftWidth: 4, borderLeftColor: estado.color }]}
                  >
                    <View style={styles.cardTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle}>{item.nombre}</Text>
                        <Text style={styles.cardSubtitle}>
                          {item.documentoId || 'Sin cédula'} · {item.telefono || 'Sin teléfono'}
                        </Text>
                      </View>
                      <View style={styles.badges}>
                        <Badge label={tipo.label} tone={tipo.tone} />
                        <Badge label={estado.label} tone={estado.tone} />
                      </View>
                    </View>

                    <View style={styles.cardBottom}>
                      <View style={styles.saldoCol}>
                        <Text style={styles.saldoLabel}>Por cobrar</Text>
                        <NumeroDecimal
                          valor={item.saldoPorCobrar}
                          decimales={2}
                          prefijo="$"
                          style={[
                            styles.saldoValue,
                            {
                              color: item.saldoPorCobrar > 0 ? COLORS.secondary : COLORS.textMuted,
                            },
                          ]}
                        />
                      </View>
                      <View style={styles.saldoColRight}>
                        <Text style={styles.saldoLabel}>Por pagar</Text>
                        <NumeroDecimal
                          valor={item.saldoPorPagar}
                          decimales={2}
                          prefijo="$"
                          style={[
                            styles.saldoValue,
                            { color: item.saldoPorPagar > 0 ? COLORS.danger : COLORS.textMuted },
                          ]}
                        />
                      </View>
                    </View>

                    <View style={styles.statsBlock}>
                      {!mostrarVentas && !mostrarCompras ? (
                        <Text style={styles.statsEmpty}>Sin facturas registradas</Text>
                      ) : (
                        <>
                          {mostrarVentas ? (
                            <LineaFacturas
                              titulo="Ventas"
                              pagadas={item.ventasPagadas}
                              pendientes={item.ventasPendientes}
                              vencidas={item.ventasVencidas}
                            />
                          ) : null}
                          {mostrarCompras ? (
                            <LineaFacturas
                              titulo="Compras"
                              pagadas={item.comprasPagadas}
                              pendientes={item.comprasPendientes}
                              vencidas={item.comprasVencidas}
                            />
                          ) : null}
                        </>
                      )}
                    </View>
                  </Card>
                </Pressable>
              );
            }}
            ListEmptyComponent={
              <EmptyState
                icon="👥"
                title={personas.length === 0 ? 'Directorio vacío' : 'Sin resultados'}
                message={
                  personas.length === 0
                    ? 'Agrega tu primer cliente o proveedor para comenzar a facturar y comprar.'
                    : 'Prueba con otro filtro o término de búsqueda.'
                }
                actionLabel={personas.length === 0 ? 'Agregar persona' : undefined}
                onAction={personas.length === 0 ? () => router.push('/cliente/nuevo') : undefined}
              />
            }
          />
        )}
      </View>
    </TecladoSeguro>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    backgroundColor: COLORS.card,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 26, fontWeight: '800', color: COLORS.primary },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: 2 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap' },
  ownerCard: {
    marginHorizontal: 16,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: COLORS.warningBg,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.accent,
  },
  ownerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ownerIcon: { fontSize: 15 },
  ownerLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#B9770E',
    letterSpacing: 0.8,
  },
  ownerName: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  ownerChevron: { fontSize: 14, fontWeight: '800', color: COLORS.primary, paddingHorizontal: 2 },
  ownerDetails: {
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F5D9A8',
  },
  ownerMeta: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  ownerEditLink: { alignSelf: 'flex-start', marginTop: 5 },
  ownerEdit: { fontSize: 12, fontWeight: '800', color: COLORS.primary },
  listContent: { padding: 16, paddingBottom: 100 },
  card: { padding: 14, marginBottom: 10 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  cardSubtitle: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  badges: { alignItems: 'flex-end', gap: 4 },
  cardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  saldoCol: { flex: 1 },
  saldoColRight: { flex: 1, alignItems: 'flex-end' },
  saldoLabel: { fontSize: 10, fontWeight: '700', color: COLORS.textMuted, letterSpacing: 0.5 },
  saldoValue: { fontSize: 15, fontWeight: '800', marginTop: 2 },
  statsBlock: { marginTop: 8, gap: 4 },
  statsLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  statsLabel: {
    width: 58,
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginTop: 2,
  },
  statsValues: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statDot: { width: 6, height: 6, borderRadius: 3 },
  statText: { fontSize: 11, color: COLORS.textSecondary, fontWeight: '600' },
  statsEmpty: { fontSize: 11, color: COLORS.textMuted, fontStyle: 'italic' },
  error: { color: COLORS.danger, paddingHorizontal: 20, paddingTop: 10 },
});
