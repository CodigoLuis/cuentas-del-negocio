import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { formatearFecha } from '../lib/format';

const CANAL_VENCIMIENTOS = 'vencimientos';

type ModuloNotificaciones = typeof import('expo-notifications');
let moduloCargado: ModuloNotificaciones | null | undefined;

export interface RecordatorioFactura {
  facturaId: number;
  numero: string;
  persona: string;
  fechaVencimiento: string;
  tipo: 'venta' | 'compra';
}

/**
 * Expo Go no incluye el módulo nativo de notificaciones en SDK 57. Se carga
 * solo en development builds/standalone y se desactiva sin romper la app en
 * Expo Go.
 */
async function obtenerNotificaciones(): Promise<ModuloNotificaciones | null> {
  if (moduloCargado !== undefined) return moduloCargado;

  if (Constants.appOwnership === 'expo') {
    moduloCargado = null;
    return null;
  }

  try {
    const Notifications = await import('expo-notifications');
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    moduloCargado = Notifications;
    return Notifications;
  } catch (error) {
    console.warn('Notificaciones locales no disponibles en este entorno:', error);
    moduloCargado = null;
    return null;
  }
}

async function prepararCanal(Notifications: ModuloNotificaciones) {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CANAL_VENCIMIENTOS, {
    name: 'Vencimientos',
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: 'default',
  });
}

async function asegurarPermiso(Notifications: ModuloNotificaciones): Promise<boolean> {
  const actual = await Notifications.getPermissionsAsync();
  if (actual.status === 'granted') return true;

  const solicitado = await Notifications.requestPermissionsAsync();
  return solicitado.status === 'granted';
}

async function cancelarRecordatorioFactura(Notifications: ModuloNotificaciones, facturaId: number) {
  const programadas = await Notifications.getAllScheduledNotificationsAsync();
  const coincidencias = programadas.filter(
    (notificacion) => Number(notificacion.content.data?.facturaId) === facturaId
  );

  await Promise.all(
    coincidencias.map((notificacion) =>
      Notifications.cancelScheduledNotificationAsync(notificacion.identifier)
    )
  );
}

/**
 * Programa un recordatorio local a las 9:00 del día de vencimiento.
 * Si ya existía un recordatorio para la factura, lo reemplaza.
 */
export async function programarRecordatorioFactura(
  datos: RecordatorioFactura
): Promise<string | null> {
  const fecha = new Date(datos.fechaVencimiento);
  if (Number.isNaN(fecha.getTime())) return null;

  const Notifications = await obtenerNotificaciones();
  if (!Notifications) return null;

  fecha.setHours(9, 0, 0, 0);
  if (fecha.getTime() <= Date.now()) {
    await cancelarRecordatorioFactura(Notifications, datos.facturaId);
    return null;
  }

  await prepararCanal(Notifications);
  if (!(await asegurarPermiso(Notifications))) return null;

  await cancelarRecordatorioFactura(Notifications, datos.facturaId);

  const tipoTexto = datos.tipo === 'compra' ? 'Compra por pagar' : 'Factura por cobrar';
  return Notifications.scheduleNotificationAsync({
    content: {
      title: tipoTexto,
      body: `${datos.numero} de ${datos.persona} vence el ${formatearFecha(datos.fechaVencimiento)}.`,
      data: {
        facturaId: datos.facturaId,
        tipo: datos.tipo,
      },
      sound: 'default',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: fecha,
      channelId: CANAL_VENCIMIENTOS,
    },
  });
}

/** Cancela el recordatorio de una factura cuando se quita su vencimiento. */
export async function quitarRecordatorioFactura(facturaId: number) {
  const Notifications = await obtenerNotificaciones();
  if (!Notifications) return;
  await cancelarRecordatorioFactura(Notifications, facturaId);
}
