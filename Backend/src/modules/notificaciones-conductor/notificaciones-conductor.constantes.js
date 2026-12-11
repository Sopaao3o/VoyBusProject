// NTF-02: tipos de aviso al conductor y los umbrales que evitan avisos innecesarios.

const TIPOS = {
  TURNO_PROXIMO: 'turno_proximo',
  CAMBIO_ASIGNACION: 'cambio_asignacion',
  INCIDENCIA_RECORRIDO: 'incidencia_recorrido',
  PERDIDA_GPS_CONEXION: 'perdida_gps_conexion',
  CAMBIO_ESTADO_VEHICULO: 'cambio_estado_vehiculo',
};

const TIPOS_LISTA = Object.values(TIPOS);

/** Se avisa del turno cuando falta este tiempo o menos para su inicio. */
const UMBRAL_TURNO_PROXIMO_MIN = 30;

/**
 * Una pérdida de GPS o conexión se considera persistente después de este tiempo sin una
 * ubicación nueva. El aviso se crea una sola vez por episodio: mientras no llegue una posición
 * nueva, la misma referencia de tiempo vuelve a encontrar el aviso ya guardado.
 */
const UMBRAL_SIN_REPORTE_S = 120;

/** Turnos que se revisan al consultar la bandeja: los próximos y los terminados hace poco. */
const VENTANA_TURNOS_HORAS = 24;

/** Ventana para incorporar cambios de asignación e incidencias recientes. */
const VENTANA_AVISOS_DIAS = 7;

/** Un cambio de estado del vehículo se avisa si ocurre cerca del turno asignado. */
const VENTANA_PREVIA_TURNO_HORAS = 24;

module.exports = {
  TIPOS,
  TIPOS_LISTA,
  UMBRAL_TURNO_PROXIMO_MIN,
  UMBRAL_SIN_REPORTE_S,
  VENTANA_TURNOS_HORAS,
  VENTANA_AVISOS_DIAS,
  VENTANA_PREVIA_TURNO_HORAS,
};
