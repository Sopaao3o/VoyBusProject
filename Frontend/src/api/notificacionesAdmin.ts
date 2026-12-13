import { api } from './client';
import type {
  FiltrosNotificacionesAdministrador,
  ListaNotificacionesAdministrador,
  NotificacionAdministrador,
} from './tipos';

const dato = <T>(r: { data: T }) => r.data;

function numero(valor: unknown, defecto: number) {
  const n = Number(valor);
  return Number.isFinite(n) ? n : defecto;
}

function consulta({ leida, tipo }: FiltrosNotificacionesAdministrador) {
  const parametros: string[] = [];
  if (leida !== undefined) parametros.push(`leida=${leida ? 'true' : 'false'}`);
  if (tipo) parametros.push(`tipo=${encodeURIComponent(tipo)}`);
  return parametros.length > 0 ? `?${parametros.join('&')}` : '';
}

// NTF-03: bandeja del administrador. El backend calcula y guarda los avisos que correspondan al
// consultar, sin repetir una misma situación pendiente. Cada administrador ve solo sus avisos.
export async function listarNotificacionesAdmin(
  filtros: FiltrosNotificacionesAdministrador = {},
): Promise<ListaNotificacionesAdministrador> {
  const respuesta = await api<NotificacionAdministrador[]>(
    `/admin/notificaciones${consulta(filtros)}`,
  );
  return {
    notificaciones: respuesta.data,
    total: numero(respuesta.meta?.total, respuesta.data.length),
    no_leidas: numero(respuesta.meta?.no_leidas, 0),
  };
}

/** Un aviso propio, con el turno, vehículo, viaje o incidencia relacionados. */
export const obtenerNotificacionAdmin = (id: number) =>
  api<NotificacionAdministrador>(`/admin/notificaciones/${id}`).then(dato);

/** Marca un aviso como leído o no leído. Solo cambia `leida`; no resuelve la situación. */
export const marcarNotificacionAdmin = (id: number, leida: boolean) =>
  api<NotificacionAdministrador>(`/admin/notificaciones/${id}`, {
    method: 'PATCH',
    body: { leida },
  }).then(dato);

/** Marca todos los avisos del administrador como leídos. */
export const marcarTodasNotificacionesAdminLeidas = () =>
  api<{ actualizadas: number }>('/admin/notificaciones/leidas', { method: 'PATCH' }).then(dato);
