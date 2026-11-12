import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { sql } from 'drizzle-orm';
import { db } from '../src/db/client';
import { cajaMovimiento, factura, persona, productoBase } from '../src/db/schema';
import { requerirContexto } from '../src/services/contextoService';
import {
  exportarCopiaBaseDatos,
  restaurarCopiaBaseDatos,
  seleccionarCopiaBaseDatos,
  type CopiaSeleccionada,
  type DestinoCopia,
} from '../src/services/backupService';
import { Button, Card, COLORS, Divider, KeyValueRow, SectionTitle } from '../src/components/ui';
import { useAppStore } from '../src/store/useAppStore';
import { formatearEntero } from '../src/lib/format';

interface ResumenBackup {
  nombreNegocio: string;
  facturas: number;
  personas: number;
  productos: number;
  movimientos: number;
}

export default function Respaldo() {
  const router = useRouter();
  const [resumen, setResumen] = useState<ResumenBackup | null>(null);
  const [loading, setLoading] = useState(true);
  const [exportando, setExportando] = useState(false);
  const [restaurando, setRestaurando] = useState(false);
  const setOperacionExterna = useAppStore((state) => state.setOperacionExterna);

  const cargar = useCallback(async () => {
    try {
      const contexto = await requerirContexto();
      const [facturas, personas, productos, movimientos] = await Promise.all([
        db.select({ total: sql<number>`COUNT(*)` }).from(factura),
        db.select({ total: sql<number>`COUNT(*)` }).from(persona),
        db.select({ total: sql<number>`COUNT(*)` }).from(productoBase),
        db.select({ total: sql<number>`COUNT(*)` }).from(cajaMovimiento),
      ]);

      setResumen({
        nombreNegocio: contexto.negocio.nombreComercial,
        facturas: Number(facturas[0]?.total) || 0,
        personas: Number(personas[0]?.total) || 0,
        productos: Number(productos[0]?.total) || 0,
        movimientos: Number(movimientos[0]?.total) || 0,
      });
    } catch (error) {
      console.error('Error cargando resumen de respaldo:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  const ejecutarExportacion = async (destino: DestinoCopia) => {
    try {
      setOperacionExterna(true);
      setExportando(true);
      const resultado = await exportarCopiaBaseDatos(destino);
      Alert.alert(
        'Copia generada',
        destino === 'carpeta'
          ? `La copia se guardó en la carpeta seleccionada:\n\n${resultado.nombre}`
          : 'Se abrió el diálogo para guardar o compartir la copia. Guárdala en un lugar seguro.'
      );
    } catch (error: any) {
      Alert.alert('No se pudo exportar', error?.message ?? 'Inténtalo de nuevo.');
    } finally {
      setExportando(false);
      setOperacionExterna(false);
    }
  };

  const exportar = () => {
    Alert.alert(
      'Guardar copia de seguridad',
      'Elige dónde quieres guardar el respaldo de tu negocio.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Compartir',
          onPress: () => {
            void ejecutarExportacion('compartir');
          },
        },
        {
          text: 'Elegir carpeta',
          onPress: () => {
            void ejecutarExportacion('carpeta');
          },
        },
      ]
    );
  };

  const ejecutarRestauracion = async (copia: CopiaSeleccionada) => {
    try {
      setOperacionExterna(true);
      setRestaurando(true);
      await restaurarCopiaBaseDatos(copia);
      Alert.alert(
        'Restauración completada',
        'La copia se restauró correctamente. Se creó una copia de seguridad de los datos anteriores. La app volverá a pedir el PIN.',
        [{ text: 'Continuar', onPress: () => router.replace('/') }]
      );
    } catch (error: any) {
      Alert.alert('No se pudo restaurar', error?.message ?? 'La copia no se pudo aplicar.');
    } finally {
      setRestaurando(false);
      setOperacionExterna(false);
    }
  };

  const confirmarRestauracion = (copia: CopiaSeleccionada) => {
    Alert.alert(
      'Confirmación final',
      `Se reemplazarán todos los datos actuales por la copia "${copia.nombre}". El PIN actual no cambia. ¿Confirmas que deseas restaurar?`,
      [
        { text: 'No, cancelar', style: 'cancel' },
        {
          text: 'Sí, restaurar',
          style: 'destructive',
          onPress: () => {
            void ejecutarRestauracion(copia);
          },
        },
      ]
    );
  };

  const seleccionarParaRestaurar = async () => {
    try {
      const copia = await seleccionarCopiaBaseDatos();
      if (!copia) return;

      Alert.alert(
        'Restaurar copia',
        `Archivo: ${copia.nombre}\n\nSe reemplazarán todos los datos actuales. Antes se guardará una copia interna de seguridad.`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Continuar',
            style: 'destructive',
            onPress: () => confirmarRestauracion(copia),
          },
        ]
      );
    } catch (error: any) {
      Alert.alert('No se pudo abrir el selector', error?.message ?? 'Inténtalo de nuevo.');
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <Text style={styles.heroIcon}>💾</Text>
        <Text style={styles.heroTitle}>Backup y restauración</Text>
        <Text style={styles.heroText}>
          La información vive en este teléfono. Puedes exportar una copia real de la base de datos y
          restaurarla desde un archivo `.db` validado.
        </Text>
      </View>

      <SectionTitle title="Datos actuales" />
      <Card style={styles.card}>
        <KeyValueRow label="Negocio" value={resumen?.nombreNegocio ?? '—'} />
        <Divider />
        <KeyValueRow label="Facturas" value={formatearEntero(resumen?.facturas ?? 0)} />
        <KeyValueRow label="Personas" value={formatearEntero(resumen?.personas ?? 0)} />
        <KeyValueRow label="Productos" value={formatearEntero(resumen?.productos ?? 0)} />
        <KeyValueRow
          label="Movimientos de caja"
          value={formatearEntero(resumen?.movimientos ?? 0)}
        />
      </Card>

      <SectionTitle title="Copia de seguridad" />
      <Card style={styles.card}>
        <Text style={styles.soonTitle}>Copia y restauración</Text>
        <Text style={styles.soonText}>
          Puedes guardar la copia en una carpeta del teléfono o compartirla por WhatsApp, correo o
          Drive. La copia se genera con la API de backup de SQLite y se guarda como archivo `.db`.
          Para restaurar, elige una copia válida; antes se guardará automáticamente una copia de los
          datos actuales.
        </Text>
        <Button
          label={exportando ? 'Generando copia...' : 'Exportar copia de seguridad'}
          onPress={exportar}
          loading={exportando}
        />
        <Button
          label={restaurando ? 'Restaurando...' : 'Restaurar copia de seguridad'}
          variant="danger"
          onPress={seleccionarParaRestaurar}
          loading={restaurando}
          style={{ marginTop: 10 }}
        />
      </Card>

      <SectionTitle title="Cambiar de teléfono" />
      <Card style={styles.card}>
        <Text style={styles.tip}>1. En el teléfono actual, exporta la copia de seguridad.</Text>
        <Text style={styles.tip}>
          2. Guarda el archivo `.db` fuera del teléfono: Google Drive, correo, WhatsApp o PC.
        </Text>
        <Text style={styles.tip}>
          3. En el teléfono nuevo, instala la app y toca “Restaurar copia de seguridad” en la
          pantalla inicial.
        </Text>
        <Text style={styles.tip}>
          4. Elige el archivo `.db` y espera la confirmación. Luego crea un PIN nuevo.
        </Text>
        <Text style={styles.tip}>
          5. Verifica ventas, compras, productos, caja y personas antes de borrar la app anterior.
        </Text>
      </Card>

      <SectionTitle title="Recomendaciones" />
      <Card style={styles.card}>
        <Text style={styles.tip}>• Mantén el PIN activo y no lo compartas.</Text>
        <Text style={styles.tip}>• No desinstales la app si tienes cuentas abiertas.</Text>
        <Text style={styles.tip}>
          • El PIN no se incluye en la copia: al cambiar de teléfono deberás crear uno nuevo.
        </Text>
        <Text style={styles.tip}>
          • La base de datos no se sincroniza en la nube: es local y privada.
        </Text>
      </Card>

      <Button
        label="Volver a configuración"
        variant="outline"
        onPress={() => router.back()}
        style={{ marginTop: 16 }}
      />
      <View style={{ height: 30 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 60 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg },
  hero: {
    backgroundColor: COLORS.primaryDark,
    borderRadius: 18,
    padding: 22,
    alignItems: 'center',
  },
  heroIcon: { fontSize: 38, marginBottom: 8 },
  heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
  heroText: {
    fontSize: 12,
    color: '#B9D7EA',
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 8,
  },
  card: { padding: 16 },
  soonTitle: { fontSize: 15, fontWeight: '800', color: COLORS.primary },
  soonText: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 19,
    marginVertical: 10,
  },
  tip: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 21 },
});
