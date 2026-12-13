// RED-01: color del texto de cada línea (el número sobre su color), como en sus letreros reales
// (por ejemplo, la 110 va en amarillo con números rojos). Vacío: la app elige blanco o negro
// según lo claro que sea el color de la línea.
const { ejecutar } = require('../sql');

module.exports = {
  up: (qi) => ejecutar(qi, ['ALTER TABLE lineas ADD COLUMN color_texto TEXT']),
  down: (qi) => ejecutar(qi, ['ALTER TABLE lineas DROP COLUMN color_texto']),
};
