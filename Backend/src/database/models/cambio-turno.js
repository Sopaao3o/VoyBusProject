const { DataTypes } = require('sequelize');

// NTF-02: cada modificación de un turno programado queda registrada con los campos que
// cambiaron. El conductor afectado (el nuevo y, si corresponde, el anterior) recibe un aviso.
module.exports = (sequelize) =>
  sequelize.define(
    'CambioTurno',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      turno_id: { type: DataTypes.INTEGER, allowNull: false },
      conductor_id: { type: DataTypes.INTEGER, allowNull: false },
      conductor_anterior_id: DataTypes.INTEGER,
      accion: { type: DataTypes.STRING, allowNull: false, defaultValue: 'modificacion' },
      cambios: { type: DataTypes.TEXT, allowNull: false },
      fecha: { type: DataTypes.STRING, allowNull: false },
    },
    { tableName: 'cambios_turno', timestamps: false },
  );
