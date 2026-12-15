// ACC-06: preferencias personales de la cuenta (idioma, tema, notificaciones y privacidad).
// Cada cuenta tiene una sola fila; las columnas parten con los valores seguros que valida la
// API. Las cuentas que ya existían reciben su fila al aplicar la migración.
const { ejecutar } = require('../sql');

module.exports = {
  up: (qi) =>
    ejecutar(qi, [
      `CREATE TABLE preferencias_usuario (
        usuario_id INTEGER PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
        idioma TEXT NOT NULL DEFAULT 'es' CHECK (idioma IN ('es', 'en')),
        tema TEXT NOT NULL DEFAULT 'automatico'
          CHECK (tema IN ('claro', 'oscuro', 'automatico')),
        notif_avisos_parada INTEGER NOT NULL DEFAULT 1 CHECK (notif_avisos_parada IN (0, 1)),
        notif_estado_viaje INTEGER NOT NULL DEFAULT 1 CHECK (notif_estado_viaje IN (0, 1)),
        notif_cambios_servicio INTEGER NOT NULL DEFAULT 1
          CHECK (notif_cambios_servicio IN (0, 1)),
        notif_novedades INTEGER NOT NULL DEFAULT 0 CHECK (notif_novedades IN (0, 1)),
        privacidad_mostrar_actividad INTEGER NOT NULL DEFAULT 0
          CHECK (privacidad_mostrar_actividad IN (0, 1)),
        actualizado_en TEXT
      )`,
      'INSERT INTO preferencias_usuario (usuario_id) SELECT id FROM usuarios',
    ]),
  down: (qi) => ejecutar(qi, ['DROP TABLE preferencias_usuario']),
};
