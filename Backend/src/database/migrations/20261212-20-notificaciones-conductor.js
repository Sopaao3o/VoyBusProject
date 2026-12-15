// NTF-02: avisos al conductor. Se guarda el historial de cambios de asignación para poder
// indicar qué información cambió, y la tabla de avisos se amplía con las referencias que
// permiten consultar el turno, el vehículo, la incidencia o el cambio de estado relacionados.
const { ejecutar } = require('../sql');

module.exports = {
  up: (qi) =>
    ejecutar(qi, [
      `CREATE TABLE cambios_turno (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        turno_id INTEGER NOT NULL REFERENCES turnos(id) ON DELETE CASCADE,
        conductor_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        conductor_anterior_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
        accion TEXT NOT NULL DEFAULT 'modificacion'
          CHECK (accion IN ('modificacion', 'asignado', 'retirado')),
        cambios TEXT NOT NULL,
        fecha TEXT NOT NULL
      )`,
      'CREATE INDEX idx_cambios_turno_conductor ON cambios_turno(conductor_id, fecha)',
      'CREATE INDEX idx_cambios_turno_turno ON cambios_turno(turno_id)',
      'ALTER TABLE notificaciones ADD COLUMN turno_id INTEGER REFERENCES turnos(id) ON DELETE CASCADE',
      'ALTER TABLE notificaciones ADD COLUMN vehiculo_id INTEGER REFERENCES vehiculos(id) ON DELETE CASCADE',
      'ALTER TABLE notificaciones ADD COLUMN historial_estado_vehiculo_id INTEGER REFERENCES historial_estado_vehiculo(id) ON DELETE CASCADE',
      'ALTER TABLE notificaciones ADD COLUMN cambio_turno_id INTEGER REFERENCES cambios_turno(id) ON DELETE CASCADE',
      'CREATE INDEX idx_notificaciones_turno ON notificaciones(turno_id, creada_en)',
    ]),
  down: (qi) =>
    ejecutar(qi, [
      'DROP INDEX idx_notificaciones_turno',
      'ALTER TABLE notificaciones DROP COLUMN cambio_turno_id',
      'ALTER TABLE notificaciones DROP COLUMN historial_estado_vehiculo_id',
      'ALTER TABLE notificaciones DROP COLUMN vehiculo_id',
      'ALTER TABLE notificaciones DROP COLUMN turno_id',
      'DROP INDEX idx_cambios_turno_turno',
      'DROP INDEX idx_cambios_turno_conductor',
      'DROP TABLE cambios_turno',
    ]),
};
