// ACC-05: cambio de correo del perfil con un código de 6 dígitos.
const crypto = require('node:crypto');

/** Código numérico de 6 dígitos, con ceros a la izquierda. */
function generarCodigo() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

module.exports = { generarCodigo };
