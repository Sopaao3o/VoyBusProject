// VIA-02 y ACC-07: textos comunes del estado de una solicitud de parada. El paradero
// siempre es el que la persona solicitó: el sistema no puede confirmar que haya bajado allí.

const TEXTO_ESTADO = {
  enviada: 'Solicitud enviada',
  proxima: 'Tu parada es la próxima',
  cerrada: 'Solicitud cerrada',
};

const TEXTO_CIERRE = {
  paradero_superado: 'El vehículo ya superó tu paradero',
  viaje_finalizado: 'El viaje finalizó',
  pasajero_desvinculado: 'Te desvinculaste del vehículo',
};

const TEXTO_TERMINO = {
  desvinculado: 'Te desvinculaste del vehículo',
  viaje_finalizado: 'El viaje finalizó',
};

const NOTA_PARADERO_SOLICITADO =
  'El paradero indicado es el que solicitaste; no confirma que hayas bajado allí.';

/** Frase corta para mostrar el estado de una solicitud, con su motivo de cierre si lo tiene. */
function textoEstadoSolicitud(solicitud) {
  const base = TEXTO_ESTADO[solicitud.estado] ?? 'Solicitud de parada';
  const cierre = solicitud.motivo_cierre ? TEXTO_CIERRE[solicitud.motivo_cierre] : null;
  return cierre ? `${base}: ${cierre}` : base;
}

module.exports = {
  TEXTO_ESTADO,
  TEXTO_CIERRE,
  TEXTO_TERMINO,
  NOTA_PARADERO_SOLICITADO,
  textoEstadoSolicitud,
};
