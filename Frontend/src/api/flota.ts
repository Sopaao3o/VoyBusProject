import { api } from './client';
import type {
  CambioEstadoVehiculoBody,
  ConductorAdmin,
  ConductorCambios,
  ConductorNuevo,
  FiltrosConductores,
  FiltrosVehiculos,
  VehiculoAdmin,
  VehiculoAdminDetalle,
  VehiculoCambios,
  VehiculoNuevo,
} from './tipos';

// ADM-02: solo administrador.
const dato = <T>(r: { data: T }) => r.data;

/** Arma la cadena de filtros sin enviar valores vacíos. */
function cadena<T extends object>(filtros: T) {
  const partes = Object.entries(filtros)
    .filter(([, valor]) => valor !== undefined && valor !== '')
    .map(([clave, valor]) => `${clave}=${encodeURIComponent(String(valor))}`);
  return partes.length > 0 ? `?${partes.join('&')}` : '';
}

// ── Conductores ──

export const listarConductoresAdmin = (filtros: FiltrosConductores = {}) =>
  api<ConductorAdmin[]>(`/admin/flota/conductores${cadena(filtros)}`).then(dato);

export const obtenerConductorAdmin = (id: number) =>
  api<ConductorAdmin>(`/admin/flota/conductores/${id}`).then(dato);

export const crearConductor = (body: ConductorNuevo) =>
  api<ConductorAdmin>('/admin/flota/conductores', { method: 'POST', body }).then(dato);

export const editarConductor = (id: number, body: ConductorCambios) =>
  api<ConductorAdmin>(`/admin/flota/conductores/${id}`, { method: 'PUT', body }).then(dato);

export const habilitarConductor = (id: number, habilitado: boolean) =>
  api<ConductorAdmin>(`/admin/flota/conductores/${id}/habilitacion`, {
    method: 'PUT',
    body: { habilitado },
  }).then(dato);

// ── Vehículos ──

export const listarVehiculosAdmin = (filtros: FiltrosVehiculos = {}) =>
  api<VehiculoAdmin[]>(`/admin/flota/vehiculos${cadena(filtros)}`).then(dato);

export const obtenerVehiculoAdmin = (id: number) =>
  api<VehiculoAdminDetalle>(`/admin/flota/vehiculos/${id}`).then(dato);

export const crearVehiculo = (body: VehiculoNuevo) =>
  api<VehiculoAdminDetalle>('/admin/flota/vehiculos', { method: 'POST', body }).then(dato);

export const editarVehiculo = (id: number, body: VehiculoCambios) =>
  api<VehiculoAdminDetalle>(`/admin/flota/vehiculos/${id}`, { method: 'PUT', body }).then(dato);

export const cambiarEstadoVehiculo = (id: number, body: CambioEstadoVehiculoBody) =>
  api<VehiculoAdminDetalle>(`/admin/flota/vehiculos/${id}/estado`, {
    method: 'PUT',
    body,
  }).then(dato);

export const habilitarVehiculo = (id: number, habilitado: boolean) =>
  api<VehiculoAdminDetalle>(`/admin/flota/vehiculos/${id}/habilitacion`, {
    method: 'PUT',
    body: { habilitado },
  }).then(dato);
