import type { EstadoLinea } from '../api/tipos';

/** "Ida" o "Vuelta" para el recorrido de un registro del historial. */
export const textoSentido = (sentido: 'ida' | 'vuelta') => (sentido === 'ida' ? 'Ida' : 'Vuelta');

/** Estado del viaje tal como lo devuelve el backend, en palabras para la pantalla. */
export function textoEstadoViaje(estado: string) {
  const textos: Record<string, string> = {
    programado: 'Programado',
    en_curso: 'En curso',
    finalizado: 'Finalizado',
  };
  return textos[estado] ?? estado;
}

/** Estado actual de la línea; en el historial puede estar desactivada. */
export function textoEstadoLinea(estado: EstadoLinea) {
  const textos: Record<EstadoLinea, string> = {
    activa: 'Activa',
    suspendida: 'Suspendida',
    desactivada: 'Desactivada',
  };
  return textos[estado];
}
