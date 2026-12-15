import { api } from './client';
import type { FiltrosNotificaciones, ListaNotificaciones, NotificacionPasajero } from './tipos';

const dato = <T>(r: { data: T }) => r.data;

function numero(valor: unknown, defecto: number) {
  const n = Number(valor);
  return Number.isFinite(n) ? n : defecto;
}

function consulta({ leida, tipo }: FiltrosNotificaciones) {
  const parametros: string[] = [];
  if (leida !== undefined) parametros.push(`leida=${leida ? 'true' : 'false'}`);
  if (tipo) parametros.push(`tipo=${encodeURIComponent(tipo)}`);
  return parametros.length > 0 ? `?${parametros.join('&')}` : '';
}

// NTF-01: bandeja del pasajero (registrado o invitado). El backend calcula y guarda los
// avisos que correspondan al consultar, sin repetir un mismo evento.
export async function listarNotificaciones(
  filtros: FiltrosNotificaciones = {},
): Promise<ListaNotificaciones> {
  const respuesta = await api<NotificacionPasajero[]>(`/notificaciones${consulta(filtros)}`);
  return {
    notificaciones: respuesta.data,
    total: numero(respuesta.meta?.total, respuesta.data.length),
    no_leidas: numero(respuesta.meta?.no_leidas, 0),
  };
}

/** Un aviso propio, con el viaje o la línea relacionada. */
export const obtenerNotificacion = (id: number) =>
  api<NotificacionPasajero>(`/notificaciones/${id}`).then(dato);

/** Marca un aviso como leído o no leído. */
export const marcarNotificacion = (id: number, leida: boolean) =>
  api<NotificacionPasajero>(`/notificaciones/${id}`, {
    method: 'PATCH',
    body: { leida },
  }).then(dato);

/** Marca todos los avisos de la cuenta como leídos. */
export const marcarTodasNotificacionesLeidas = () =>
  api<{ actualizadas: number }>('/notificaciones/leidas', { method: 'PATCH' }).then(dato);
