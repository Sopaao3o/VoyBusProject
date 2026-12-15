// NTF-01: avisos al pasajero. La tabla `notificaciones` ya existía; se amplía con el evento
// que la originó (para no duplicarlo) y las referencias que permiten abrir el viaje o la línea.
const { ejecutar } = require('../sql');

module.exports = {
  up: (qi) =>
    ejecutar(qi, [
      'ALTER TABLE notificaciones ADD COLUMN clave_evento TEXT',
      'ALTER TABLE notificaciones ADD COLUMN viaje_id INTEGER REFERENCES viajes(id) ON DELETE CASCADE',
      'ALTER TABLE notificaciones ADD COLUMN linea_id INTEGER REFERENCES lineas(id) ON DELETE CASCADE',
      'ALTER TABLE notificaciones ADD COLUMN solicitud_parada_id INTEGER REFERENCES solicitudes_parada(id) ON DELETE CASCADE',
      'ALTER TABLE notificaciones ADD COLUMN incidencia_id INTEGER REFERENCES incidencias(id) ON DELETE CASCADE',
      // Un mismo evento no genera dos avisos para la misma cuenta.
      `CREATE UNIQUE INDEX uq_notificacion_evento
        ON notificaciones(usuario_id, clave_evento) WHERE clave_evento IS NOT NULL`,
      'CREATE INDEX idx_notificaciones_usuario ON notificaciones(usuario_id, creada_en)',
    ]),
  down: (qi) =>
    ejecutar(qi, [
      'DROP INDEX idx_notificaciones_usuario',
      'DROP INDEX uq_notificacion_evento',
      'ALTER TABLE notificaciones DROP COLUMN incidencia_id',
      'ALTER TABLE notificaciones DROP COLUMN solicitud_parada_id',
      'ALTER TABLE notificaciones DROP COLUMN linea_id',
      'ALTER TABLE notificaciones DROP COLUMN viaje_id',
      'ALTER TABLE notificaciones DROP COLUMN clave_evento',
    ]),
};
