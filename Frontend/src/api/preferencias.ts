import { api } from './client';
import type { ActualizarPreferenciasBody, OpcionesPreferencias, Preferencias } from './tipos';

const dato = <T>(r: { data: T }) => r.data;

// ACC-06: preferencias de la cuenta. Los cambios son parciales y la respuesta ya trae los
// valores guardados, para confirmar que se aplicaron.
export const obtenerPreferencias = () => api<Preferencias>('/preferencias').then(dato);

export const actualizarPreferencias = (body: ActualizarPreferenciasBody) =>
  api<Preferencias>('/preferencias', { method: 'PATCH', body }).then(dato);

export const restablecerPreferencias = () =>
  api<Preferencias>('/preferencias/restablecer', { method: 'POST' }).then(dato);

/** Catálogo de idiomas, temas, notificaciones y privacidad que la app soporta. */
export const obtenerOpcionesPreferencias = () =>
  api<OpcionesPreferencias>('/preferencias/opciones').then(dato);
