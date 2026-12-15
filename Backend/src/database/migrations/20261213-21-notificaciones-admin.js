// NTF-03: avisos al administrador. Se agregan índices para localizar rápidamente los turnos
// programados atrasados, las incidencias y cambios de estado recientes y los viajes en curso.
// La tabla `notificaciones` ya tiene las referencias necesarias desde NTF-01 y NTF-02.
const { ejecutar } = require('../sql');

module.exports = {
  up: (qi) =>
    ejecutar(qi, [
      'CREATE INDEX idx_turnos_estado_inicio ON turnos(estado, inicio_planificado)',
      'CREATE INDEX idx_incidencias_fecha ON incidencias(fecha)',
      'CREATE INDEX idx_historial_estado_fuera_servicio ON historial_estado_vehiculo(estado_nuevo, fecha)',
      'CREATE INDEX idx_viajes_estado ON viajes(estado)',
    ]),
  down: (qi) =>
    ejecutar(qi, [
      'DROP INDEX idx_viajes_estado',
      'DROP INDEX idx_historial_estado_fuera_servicio',
      'DROP INDEX idx_incidencias_fecha',
      'DROP INDEX idx_turnos_estado_inicio',
    ]),
};
