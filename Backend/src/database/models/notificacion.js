const { DataTypes } = require('sequelize');

// NTF-01: un aviso dentro de la app para una cuenta de pasajero. `clave_evento` identifica
// el hecho que lo originó y evita los duplicados cuando el feed se vuelve a calcular.
module.exports = (sequelize) =>
  sequelize.define(
    'Notificacion',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      usuario_id: { type: DataTypes.INTEGER, allowNull: false },
      tipo: { type: DataTypes.STRING, allowNull: false },
      mensaje: { type: DataTypes.STRING, allowNull: false },
      creada_en: { type: DataTypes.STRING, allowNull: false },
      leida: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      clave_evento: DataTypes.STRING,
      viaje_id: DataTypes.INTEGER,
      linea_id: DataTypes.INTEGER,
      solicitud_parada_id: DataTypes.INTEGER,
      incidencia_id: DataTypes.INTEGER,
    },
    { tableName: 'notificaciones', timestamps: false },
  );
