import { api } from './client';
import type {
  FiltrosNotificacionesConductor,
  ListaNotificacionesConductor,
  NotificacionConductor,
} from './tipos';

const dato = <T>(r: { data: T }) => r.data;

function numero(valor: unknown, defecto: number) {
  const n = Number(valor);
  return Number.isFinite(n) ? n : defecto;
}

function consulta({ leida, tipo }: FiltrosNotificacionesConductor) {
  const parametros: string[] = [];
  if (leida !== undefined) parametros.push(`leida=${leida ? 'true' : 'false'}`);
  if (tipo) parametros.push(`tipo=${encodeURIComponent(tipo)}`);
  return parametros.length > 0 ? `?${parametros.join('&')}` : '';
}

// NTF-02: bandeja del conductor. El backend calcula y guarda los avisos que correspondan al
// consultar, sin repetir un mismo evento. Cada conductor ve solo sus propios avisos.
export async function listarNotificacionesConductor(
  filtros: FiltrosNotificacionesConductor = {},
): Promise<ListaNotificacionesConductor> {
  const respuesta = await api<NotificacionConductor[]>(
    `/conductor/notificaciones${consulta(filtros)}`,
  );
  return {
    notificaciones: respuesta.data,
    total: numero(respuesta.meta?.total, respuesta.data.length),
    no_leidas: numero(respuesta.meta?.no_leidas, 0),
  };
}

/** Un aviso propio, con el turno, vehículo, viaje o incidencia relacionados. */
export const obtenerNotificacionConductor = (id: number) =>
  api<NotificacionConductor>(`/conductor/notificaciones/${id}`).then(dato);

/** Marca un aviso como leído o no leído. */
export const marcarNotificacionConductor = (id: number, leida: boolean) =>
  api<NotificacionConductor>(`/conductor/notificaciones/${id}`, {
    method: 'PATCH',
    body: { leida },
  }).then(dato);

/** Marca todos los avisos del conductor como leídos. */
export const marcarTodasNotificacionesConductorLeidas = () =>
  api<{ actualizadas: number }>('/conductor/notificaciones/leidas', { method: 'PATCH' }).then(dato);
