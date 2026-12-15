const { DataTypes } = require('sequelize');

// ACC-06: una fila por cuenta con sus preferencias. Los valores iniciales coinciden con las
// restricciones CHECK de la migración y con preferencias.constantes.js.
module.exports = (sequelize) =>
  sequelize.define(
    'PreferenciaUsuario',
    {
      usuario_id: { type: DataTypes.INTEGER, primaryKey: true },
      idioma: { type: DataTypes.STRING, allowNull: false, defaultValue: 'es' },
      tema: { type: DataTypes.STRING, allowNull: false, defaultValue: 'automatico' },
      notif_avisos_parada: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
      notif_estado_viaje: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
      notif_cambios_servicio: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
      notif_novedades: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      privacidad_mostrar_actividad: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      actualizado_en: DataTypes.STRING,
    },
    { tableName: 'preferencias_usuario', timestamps: false },
  );
