import type { TipoAvisoPasajero } from '../api/tipos';
import type { Colores } from '../theme/colors';

export interface PresentacionAviso {
  titulo: string;
  icono: 'navigate' | 'alert-circle' | 'warning' | 'pause-circle';
  color: string;
}

/** NTF-01: título, ícono y color con que se muestra cada tipo de aviso. */
export function presentarTipoAviso(tipo: TipoAvisoPasajero, colores: Colores): PresentacionAviso {
  switch (tipo) {
    case 'parada_proxima':
      return {
        titulo: 'Tu parada es la siguiente',
        icono: 'navigate',
        color: colores.primary,
      };
    case 'viaje_finalizado_antes_destino':
      return {
        titulo: 'Viaje finalizado',
        icono: 'alert-circle',
        color: colores.warning,
      };
    case 'incidencia_recorrido':
      return {
        titulo: 'Incidencia en el recorrido',
        icono: 'warning',
        color: colores.accent,
      };
    case 'linea_favorita_suspendida':
      return {
        titulo: 'Línea favorita suspendida',
        icono: 'pause-circle',
        color: colores.warning,
      };
  }
}
