const { DataTypes } = require('sequelize');

module.exports = (sequelize) =>
  sequelize.define(
    'Linea',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      codigo: { type: DataTypes.STRING, allowNull: false },
      nombre: { type: DataTypes.STRING, allowNull: false },
      color: { type: DataTypes.STRING, allowNull: false, defaultValue: '#1E5FC9' },
      // Color del número de la línea sobre `color`; null = blanco o negro según el contraste.
      color_texto: { type: DataTypes.STRING, allowNull: true },
      estado_servicio: { type: DataTypes.STRING, allowNull: false, defaultValue: 'activa' },
    },
    { tableName: 'lineas', timestamps: false },
  );
