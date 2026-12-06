import { api } from './client';
import type { ActualizarPerfilBody, Perfil, SolicitudCambioCorreo } from './tipos';

const dato = <T>(r: { data: T }) => r.data;

// ACC-05: perfil del pasajero registrado. El correo no se cambia en el PATCH:
// primero se verifica el correo nuevo con un código.
export const obtenerPerfil = () => api<Perfil>('/perfil').then(dato);

export const actualizarPerfil = (body: ActualizarPerfilBody) =>
  api<Perfil>('/perfil', { method: 'PATCH', body }).then(dato);

export const solicitarCambioCorreo = (correo: string) =>
  api<SolicitudCambioCorreo>('/perfil/correo', { method: 'POST', body: { correo } }).then(dato);

export const verificarCambioCorreo = (codigo: string) =>
  api<Perfil>('/perfil/correo/verificar', { method: 'POST', body: { codigo } }).then(dato);

export const descartarCambioCorreo = () =>
  api<{ mensaje: string; correo: string | null }>('/perfil/correo/pendiente', {
    method: 'DELETE',
  }).then(dato);
