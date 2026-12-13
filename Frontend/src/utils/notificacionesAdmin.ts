import type { NotificacionAdministrador, TipoAvisoAdministrador } from '../api/tipos';
import type { Colores } from '../theme/colors';

export type IconoAvisoAdmin =
  'time-outline' | 'warning' | 'construct-outline' | 'cloud-offline-outline';

export interface PresentacionAvisoAdmin {
  titulo: string;
  icono: IconoAvisoAdmin;
  color: string;
  /** Texto del enlace del aviso, según el registro que se puede revisar. */
  accion: string;
}

/** NTF-03: título, ícono, color y acción con que se muestra cada tipo de aviso. */
export function presentarTipoAvisoAdmin(
  tipo: TipoAvisoAdministrador,
  colores: Colores,
): PresentacionAvisoAdmin {
  switch (tipo) {
    case 'turno_no_iniciado':
      return {
        titulo: 'Turno no iniciado',
        icono: 'time-outline',
        color: colores.primary,
        accion: 'Ver turno',
      };
    case 'incidencia_reportada':
      return {
        titulo: 'Nueva incidencia reportada',
        icono: 'warning',
        color: colores.accent,
        accion: 'Revisar incidencia',
      };
    case 'vehiculo_fuera_de_servicio':
      return {
        titulo: 'Vehículo fuera de servicio',
        icono: 'construct-outline',
        color: colores.warning,
        accion: 'Ver vehículo',
      };
    case 'viaje_sin_ubicacion':
      return {
        titulo: 'Viaje sin actualizar ubicación',
        icono: 'cloud-offline-outline',
        color: colores.warning,
        accion: 'Ver turno',
      };
  }
}

/** Resumen del conductor o vehículo relacionado, para la tarjeta de la bandeja. */
export function relacionDeAvisoAdmin(aviso: NotificacionAdministrador): string {
  const vehiculo =
    aviso.vehiculo ??
    aviso.turno?.vehiculo ??
    aviso.viaje?.vehiculo ??
    aviso.incidencia?.vehiculo ??
    aviso.cambio_estado_vehiculo?.vehiculo ??
    null;
  // En un cambio de estado del vehículo, `conductor` es quien hizo el reporte, no un conductor
  // del turno; se muestra como responsable para no confundir su papel.
  const conductor =
    aviso.turno?.conductor?.nombre ??
    aviso.viaje?.conductor?.nombre ??
    aviso.incidencia?.conductor?.nombre ??
    (aviso.tipo === 'vehiculo_fuera_de_servicio' ? null : (aviso.conductor?.nombre ?? null));
  const responsable =
    aviso.cambio_estado_vehiculo?.responsable?.nombre ??
    (aviso.tipo === 'vehiculo_fuera_de_servicio' ? (aviso.conductor?.nombre ?? null) : null);

  const partes: string[] = [];
  if (aviso.tipo === 'turno_no_iniciado' && aviso.turno) partes.push(`Turno #${aviso.turno.id}`);
  if (aviso.tipo === 'viaje_sin_ubicacion' && aviso.viaje) partes.push(`Viaje #${aviso.viaje.id}`);
  if (aviso.tipo === 'incidencia_reportada') {
    partes.push(
      aviso.incidencia?.tipo === 'vehiculo'
        ? 'Incidencia del vehículo'
        : aviso.incidencia?.tipo === 'recorrido'
          ? 'Incidencia del recorrido'
          : 'Incidencia reportada',
    );
  }
  if (conductor) partes.push(`Conductor: ${conductor}`);
  if (responsable) partes.push(`Reportado por: ${responsable}`);
  if (vehiculo) partes.push(`Vehículo ${vehiculo.identificador} (${vehiculo.patente})`);

  return partes.length > 0 ? partes.join(' · ') : 'Sin más datos relacionados';
}

export interface EnlaceAvisoAdmin {
  /** Texto largo para el botón del detalle. */
  titulo: string;
  /** Texto corto para el enlace de la tarjeta. */
  accion: string;
  ruta: string;
}

/**
 * NTF-03: registro que se abre desde el aviso. El turno y el vehículo tienen pantalla propia
 * para el administrador; la incidencia se revisa en el detalle del vehículo y la falta de
 * ubicación en el turno del viaje.
 */
export function enlaceDeAvisoAdmin(aviso: NotificacionAdministrador): EnlaceAvisoAdmin | null {
  if (aviso.tipo === 'turno_no_iniciado' && aviso.turno_id) {
    return { titulo: 'Abrir el turno', accion: 'Ver turno', ruta: `/turno/${aviso.turno_id}` };
  }
  if (aviso.tipo === 'incidencia_reportada' && aviso.vehiculo_id) {
    return {
      titulo: 'Abrir el vehículo de la incidencia',
      accion: 'Ver vehículo',
      ruta: `/vehiculo/${aviso.vehiculo_id}`,
    };
  }
  if (aviso.tipo === 'vehiculo_fuera_de_servicio' && aviso.vehiculo_id) {
    return {
      titulo: 'Abrir el vehículo',
      accion: 'Ver vehículo',
      ruta: `/vehiculo/${aviso.vehiculo_id}`,
    };
  }
  if (aviso.tipo === 'viaje_sin_ubicacion') {
    if (aviso.turno_id) {
      return {
        titulo: 'Abrir el turno del viaje',
        accion: 'Ver turno',
        ruta: `/turno/${aviso.turno_id}`,
      };
    }
    if (aviso.vehiculo_id) {
      return {
        titulo: 'Abrir el vehículo del viaje',
        accion: 'Ver vehículo',
        ruta: `/vehiculo/${aviso.vehiculo_id}`,
      };
    }
  }
  if (aviso.vehiculo_id) {
    return {
      titulo: 'Abrir el vehículo',
      accion: 'Ver vehículo',
      ruta: `/vehiculo/${aviso.vehiculo_id}`,
    };
  }
  if (aviso.turno_id) {
    return { titulo: 'Abrir el turno', accion: 'Ver turno', ruta: `/turno/${aviso.turno_id}` };
  }
  return null;
}
