// ACC-05: datos editables del perfil, foto y cambio de correo con verificación previa.
// El alias se compara sin distinguir mayúsculas: el índice único usa lower(alias).
const { ejecutar } = require('../sql');

module.exports = {
  up: (qi) =>
    ejecutar(qi, [
      'ALTER TABLE usuarios ADD COLUMN foto TEXT',
      'ALTER TABLE usuarios ADD COLUMN correo_pendiente TEXT',
      'ALTER TABLE usuarios ADD COLUMN codigo_correo_pendiente TEXT',
      'ALTER TABLE usuarios ADD COLUMN codigo_correo_pendiente_expira TEXT',
      `CREATE UNIQUE INDEX uq_usuarios_alias_lower ON usuarios(lower(alias)) WHERE alias IS NOT NULL`,
    ]),
  down: (qi) =>
    ejecutar(qi, [
      'DROP INDEX uq_usuarios_alias_lower',
      'ALTER TABLE usuarios DROP COLUMN codigo_correo_pendiente_expira',
      'ALTER TABLE usuarios DROP COLUMN codigo_correo_pendiente',
      'ALTER TABLE usuarios DROP COLUMN correo_pendiente',
      'ALTER TABLE usuarios DROP COLUMN foto',
    ]),
};
