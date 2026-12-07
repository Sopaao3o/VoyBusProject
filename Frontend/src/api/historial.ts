import { fechaLocal } from '../utils/fechas';
import { api } from './client';
import type { FiltrosHistorial, HistorialDetalle, RegistroHistorial } from './tipos';

const dato = <T>(r: { data: T }) => r.data;

/** Días UTC que cubren un día local: el backend filtra por el día UTC de la vinculación. */
function diasUtc(fecha: string) {
  const inicio = new Date(`${fecha}T00:00:00`);
  const fin = new Date(`${fecha}T23:59:59.999`);
  return [...new Set([inicio.toISOString().slice(0, 10), fin.toISOString().slice(0, 10)])];
}

function consultar(fechaUtc: string, lineaId?: number) {
  const parametros = [`fecha=${encodeURIComponent(fechaUtc)}`];
  if (lineaId !== undefined) parametros.push(`linea_id=${lineaId}`);
  return api<RegistroHistorial[]>(`/historial?${parametros.join('&')}`).then(dato);
}

/**
 * ACC-07: viajes vinculados de la cuenta, del más reciente al más antiguo. El backend
 * filtra por el día UTC de la vinculación, pero la app muestra las fechas en hora local.
 * Para que el filtro coincida con lo que ve la persona, se consultan los días UTC que
 * cubren el día local elegido y se descartan los registros de otro día.
 */
export async function listarHistorial({ fecha, linea_id: lineaId }: FiltrosHistorial = {}) {
  if (!fecha) {
    const consulta = lineaId !== undefined ? `?linea_id=${lineaId}` : '';
    return api<RegistroHistorial[]>(`/historial${consulta}`).then(dato);
  }

  const listas = await Promise.all(diasUtc(fecha).map((dia) => consultar(dia, lineaId)));
  const vistos = new Set<number>();
  return listas
    .flat()
    .filter((registro) => fechaLocal(registro.fecha) === fecha)
    .filter((registro) => {
      if (vistos.has(registro.id)) return false;
      vistos.add(registro.id);
      return true;
    })
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
}

/** ACC-07: detalle de un viaje del historial; el backend comprueba que sea de la cuenta. */
export const obtenerRegistroHistorial = (id: number) =>
  api<HistorialDetalle>(`/historial/${id}`).then(dato);
