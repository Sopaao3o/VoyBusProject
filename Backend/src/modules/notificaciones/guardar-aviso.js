// NTF-01, NTF-02 y NTF-03: guarda un aviso una sola vez. El índice único (usuario_id, clave_evento)
// deja pasar solo un registro por hecho; si dos peticiones coinciden, aquí se ignora el choque.
const { UniqueConstraintError } = require('sequelize');

/**
 * @param {ReturnType<import('../../database/models').initModels>['Notificacion']} Notificacion
 * @param {object} datos campos del aviso (las referencias no enviadas quedan en null)
 * @param {import('sequelize').Transaction} [transaction]
 */
async function guardarAviso(Notificacion, datos, transaction) {
  try {
    await Notificacion.findOrCreate({
      where: { usuario_id: datos.usuario_id, clave_evento: datos.clave_evento },
      defaults: {
        usuario_id: datos.usuario_id,
        tipo: datos.tipo,
        mensaje: datos.mensaje,
        creada_en: datos.creada_en,
        clave_evento: datos.clave_evento,
        viaje_id: datos.viaje_id ?? null,
        linea_id: datos.linea_id ?? null,
        solicitud_parada_id: datos.solicitud_parada_id ?? null,
        incidencia_id: datos.incidencia_id ?? null,
        turno_id: datos.turno_id ?? null,
        vehiculo_id: datos.vehiculo_id ?? null,
        historial_estado_vehiculo_id: datos.historial_estado_vehiculo_id ?? null,
        cambio_turno_id: datos.cambio_turno_id ?? null,
      },
      transaction,
    });
  } catch (error) {
    if (!(error instanceof UniqueConstraintError)) throw error;
  }
}

module.exports = { guardarAviso };
