import type { CambioDeAsignacion, TipoAvisoConductor } from '../api/tipos';
import type { Colores } from '../theme/colors';
import { fechaHoraConAnio, horaLocal } from './fechas';

export type IconoAvisoConductor =
  'time-outline' | 'swap-horizontal' | 'warning' | 'cloud-offline-outline' | 'construct-outline';

export interface PresentacionAvisoConductor {
  titulo: string;
  icono: IconoAvisoConductor;
  color: string;
  /** Texto del enlace del aviso, según lo que se puede consultar. */
  accion: string;
}

/** NTF-02: título, ícono, color y acción con que se muestra cada tipo de aviso. */
export function presentarTipoAvisoConductor(
  tipo: TipoAvisoConductor,
  colores: Colores,
): PresentacionAvisoConductor {
  switch (tipo) {
    case 'turno_proximo':
      return {
        titulo: 'Tu turno comienza pronto',
        icono: 'time-outline',
        color: colores.primary,
        accion: 'Ver turno',
      };
    case 'cambio_asignacion':
      return {
        titulo: 'Cambió tu asignación',
        icono: 'swap-horizontal',
        color: colores.secondary,
        accion: 'Ver turno',
      };
    case 'incidencia_recorrido':
      return {
        titulo: 'Incidencia en tu recorrido',
        icono: 'warning',
        color: colores.accent,
        accion: 'Ver turno',
      };
    case 'perdida_gps_conexion':
      return {
        titulo: 'GPS o conexión sin reporte',
        icono: 'cloud-offline-outline',
        color: colores.warning,
        accion: 'Ver viaje',
      };
    case 'cambio_estado_vehiculo':
      return {
        titulo: 'Cambió el estado de tu vehículo',
        icono: 'construct-outline',
        color: colores.warning,
        accion: 'Ver detalle',
      };
  }
}

const esObjeto = (valor: unknown): valor is Record<string, unknown> =>
  typeof valor === 'object' && valor !== null && !Array.isArray(valor);

const esFecha = (campo: string) =>
  campo === 'inicio_planificado' || campo === 'termino_planificado';

/**
 * NTF-02: presenta el valor anterior o nuevo de un campo modificado en la asignación.
 * Los cambios pueden ser horas, un vehículo, un conductor, recorridos o el horario de los viajes.
 */
export function formatearCambio(campo: string, valor: unknown): string {
  if (valor === null || valor === undefined || valor === '') return 'Sin asignar';

  if (esFecha(campo) && typeof valor === 'string') return fechaHoraConAnio(valor);

  if (campo === 'margen_tolerancia_min') return `${String(valor)} min`;

  if (campo === 'vehiculo' && esObjeto(valor)) {
    const identificador = typeof valor.identificador === 'string' ? valor.identificador : '';
    const patente = typeof valor.patente === 'string' ? valor.patente : '';
    return [identificador, patente ? `(${patente})` : ''].filter(Boolean).join(' ');
  }

  if (campo === 'conductor' && esObjeto(valor)) {
    return typeof valor.nombre === 'string' ? valor.nombre : 'Conductor sin nombre';
  }

  if (campo === 'recorridos' && Array.isArray(valor)) {
    return valor
      .map((recorrido) => {
        if (!esObjeto(recorrido)) return String(recorrido);
        const linea =
          typeof recorrido.linea === 'string'
            ? recorrido.linea
            : `recorrido ${String(recorrido.recorrido_id ?? '')}`.trim();
        const sentido =
          recorrido.sentido === 'ida' ? 'Ida' : recorrido.sentido === 'vuelta' ? 'Vuelta' : '';
        return `Línea ${linea}${sentido ? ` · ${sentido}` : ''}`;
      })
      .join('\n');
  }

  if (campo === 'horario_viajes' && Array.isArray(valor)) {
    return valor
      .map((horario) => {
        if (!esObjeto(horario)) return String(horario);
        const orden = horario.orden ?? '';
        const inicio =
          typeof horario.inicio_planificado === 'string'
            ? horaLocal(horario.inicio_planificado)
            : '--:--';
        const termino =
          typeof horario.termino_planificado === 'string'
            ? horaLocal(horario.termino_planificado)
            : '--:--';
        return `Viaje ${String(orden)}: ${inicio} a ${termino}`;
      })
      .join('\n');
  }

  if (Array.isArray(valor)) return valor.map((item) => String(item)).join(', ');
  if (esObjeto(valor)) return JSON.stringify(valor);
  return String(valor);
}

/** Resumen corto de los campos modificados, para la tarjeta de la bandeja. */
export function resumenCambioAsignacion(cambios: CambioDeAsignacion[]) {
  const etiquetas = cambios.map((cambio) => cambio.etiqueta).filter(Boolean);
  return etiquetas.length > 0 ? etiquetas.join(', ') : 'sin detalle';
}

/** Frase que explica la acción registrada en un cambio de asignación. */
export function textoAccionCambio(accion: 'modificacion' | 'asignado' | 'retirado') {
  if (accion === 'retirado') {
    return 'Este turno fue reasignado a otro conductor. La información muestra cómo estaba cuando dejó de estar a tu cargo.';
  }
  if (accion === 'asignado')
    return 'Se te asignó este turno con la información que se muestra a continuación.';
  return 'Se modificó la asignación de este turno. Estos son los datos que cambiaron.';
}
