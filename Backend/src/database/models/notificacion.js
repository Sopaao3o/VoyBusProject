const { DataTypes } = require('sequelize');

// NTF-01, NTF-02 y NTF-03: un aviso dentro de la app. `clave_evento` identifica el hecho que lo
// originó y evita los duplicados cuando el feed se vuelve a calcular. Las referencias permiten
// consultar el viaje, la línea, el turno, el vehículo o el cambio que motivó el aviso.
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
      turno_id: DataTypes.INTEGER,
      vehiculo_id: DataTypes.INTEGER,
      historial_estado_vehiculo_id: DataTypes.INTEGER,
      cambio_turno_id: DataTypes.INTEGER,
    },
    { tableName: 'notificaciones', timestamps: false },
  );
