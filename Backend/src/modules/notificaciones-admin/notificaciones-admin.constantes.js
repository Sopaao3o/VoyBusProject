// NTF-03: tipos de aviso al administrador y los umbrales de revisión.
//
// Un aviso resume una situación que requiere revisión; no resuelve ni cambia el estado de la
// incidencia, del vehículo o del turno. La deduplicación se apoya en `clave_evento`.

const TIPOS = {
  TURNO_NO_INICIADO: 'turno_no_iniciado',
  INCIDENCIA_REPORTADA: 'incidencia_reportada',
  VEHICULO_FUERA_DE_SERVICIO: 'vehiculo_fuera_de_servicio',
  VIAJE_SIN_UBICACION: 'viaje_sin_ubicacion',
};

const TIPOS_LISTA = Object.values(TIPOS);

/**
 * Turnos programados que se revisan: los que debieron comenzar dentro de esta ventana. Así no
 * se generan avisos de turnos antiguos que ya no forman parte de la operación actual.
 */
const VENTANA_TURNOS_HORAS = 24;

/** Ventana para incorporar incidencias y cambios de estado recientes. */
const VENTANA_AVISOS_DIAS = 7;

/**
 * Un viaje en curso se considera sin actualización después de este tiempo sin una ubicación
 * nueva. El aviso es único por episodio: la referencia es la última posición (o el inicio del
 * viaje), así que mientras no llegue una posición nueva no se repite.
 */
const UMBRAL_SIN_UBICACION_S = 120;

module.exports = {
  TIPOS,
  TIPOS_LISTA,
  VENTANA_TURNOS_HORAS,
  VENTANA_AVISOS_DIAS,
  UMBRAL_SIN_UBICACION_S,
};
