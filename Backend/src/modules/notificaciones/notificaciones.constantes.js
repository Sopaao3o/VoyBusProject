// NTF-01: tipos de aviso al pasajero y la preferencia de ACC-06 que los controla.

const TIPOS = {
  PARADA_PROXIMA: 'parada_proxima',
  VIAJE_FINALIZADO_ANTES_DESTINO: 'viaje_finalizado_antes_destino',
  INCIDENCIA_RECORRIDO: 'incidencia_recorrido',
  LINEA_FAVORITA_SUSPENDIDA: 'linea_favorita_suspendida',
};

const TIPOS_LISTA = Object.values(TIPOS);

/** Cada tipo de aviso respeta la preferencia de notificaciones de la cuenta. */
const PREFERENCIA_POR_TIPO = {
  [TIPOS.PARADA_PROXIMA]: 'notif_avisos_parada',
  [TIPOS.VIAJE_FINALIZADO_ANTES_DESTINO]: 'notif_estado_viaje',
  [TIPOS.INCIDENCIA_RECORRIDO]: 'notif_cambios_servicio',
  [TIPOS.LINEA_FAVORITA_SUSPENDIDA]: 'notif_cambios_servicio',
};

module.exports = { TIPOS, TIPOS_LISTA, PREFERENCIA_POR_TIPO };
