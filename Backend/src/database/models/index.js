// Declara los modelos y sus relaciones una sola vez.
const definirUsuario = require('./usuario');
const definirLinea = require('./linea');
const definirRecorrido = require('./recorrido');
const definirParadero = require('./paradero');
const definirRecorridoParadero = require('./recorrido-paradero');
const definirVehiculo = require('./vehiculo');
const definirTurno = require('./turno');
const definirViaje = require('./viaje');
const definirIncidencia = require('./incidencia');
const definirHistorialEstadoVehiculo = require('./historial-estado-vehiculo');
const definirConfiguracion = require('./configuracion');
const definirSolicitudParada = require('./solicitud-parada');
const definirUbicacionVehiculo = require('./ubicacion-vehiculo');
const definirTokenRevocado = require('./token-revocado');
const definirFavorito = require('./favorito');
const definirVinculacion = require('./vinculacion');
const definirPreferenciaUsuario = require('./preferencia-usuario');
const definirNotificacion = require('./notificacion');
const definirCambioTurno = require('./cambio-turno');

/** @param {import('sequelize').Sequelize} sequelize */
function initModels(sequelize) {
  const Usuario = definirUsuario(sequelize);
  const Linea = definirLinea(sequelize);
  const Recorrido = definirRecorrido(sequelize);
  const Paradero = definirParadero(sequelize);
  const RecorridoParadero = definirRecorridoParadero(sequelize);
  const Vehiculo = definirVehiculo(sequelize);
  const Turno = definirTurno(sequelize);
  const Viaje = definirViaje(sequelize);
  const Incidencia = definirIncidencia(sequelize);
  const HistorialEstadoVehiculo = definirHistorialEstadoVehiculo(sequelize);
  const Configuracion = definirConfiguracion(sequelize);
  const SolicitudParada = definirSolicitudParada(sequelize);
  const UbicacionVehiculo = definirUbicacionVehiculo(sequelize);
  const TokenRevocado = definirTokenRevocado(sequelize);
  const Favorito = definirFavorito(sequelize);
  const Vinculacion = definirVinculacion(sequelize);
  const PreferenciaUsuario = definirPreferenciaUsuario(sequelize);
  const Notificacion = definirNotificacion(sequelize);
  const CambioTurno = definirCambioTurno(sequelize);

  // Una línea tiene recorridos (ida y vuelta)
  Linea.hasMany(Recorrido, { foreignKey: 'linea_id', as: 'recorridos' });
  Recorrido.belongsTo(Linea, { foreignKey: 'linea_id', as: 'linea' });

  // Un recorrido pasa por paraderos en un orden
  Recorrido.hasMany(RecorridoParadero, { foreignKey: 'recorrido_id', as: 'paradas' });
  RecorridoParadero.belongsTo(Recorrido, { foreignKey: 'recorrido_id', as: 'recorrido' });
  Paradero.hasMany(RecorridoParadero, { foreignKey: 'paradero_id', as: 'paradas' });
  RecorridoParadero.belongsTo(Paradero, { foreignKey: 'paradero_id', as: 'paradero' });

  // Un turno es de un conductor, con un vehículo, y tiene viajes (cada viaje sigue un recorrido)
  Turno.belongsTo(Usuario, { foreignKey: 'conductor_id', as: 'conductor' });
  Turno.belongsTo(Vehiculo, { foreignKey: 'vehiculo_id', as: 'vehiculo' });
  Turno.hasMany(Viaje, { foreignKey: 'turno_id', as: 'viajes' });
  Viaje.belongsTo(Turno, { foreignKey: 'turno_id', as: 'turno' });
  Viaje.belongsTo(Recorrido, { foreignKey: 'recorrido_id', as: 'recorrido' });
  Viaje.hasMany(UbicacionVehiculo, { foreignKey: 'viaje_id', as: 'ubicaciones' });
  UbicacionVehiculo.belongsTo(Viaje, { foreignKey: 'viaje_id', as: 'viaje' });

  // Lo que informan los conductores
  Incidencia.belongsTo(Usuario, { foreignKey: 'conductor_id', as: 'conductor' });
  Incidencia.belongsTo(Vehiculo, { foreignKey: 'vehiculo_id', as: 'vehiculo' });
  HistorialEstadoVehiculo.belongsTo(Usuario, { foreignKey: 'responsable_id', as: 'responsable' });
  HistorialEstadoVehiculo.belongsTo(Vehiculo, { foreignKey: 'vehiculo_id', as: 'vehiculo' });

  // Solicitudes de parada de los pasajeros dentro de un viaje
  SolicitudParada.belongsTo(Viaje, { foreignKey: 'viaje_id', as: 'viaje' });
  SolicitudParada.belongsTo(Usuario, { foreignKey: 'pasajero_id', as: 'pasajero' });
  SolicitudParada.belongsTo(Paradero, { foreignKey: 'paradero_id', as: 'paradero' });

  // ACC-03: cada token cerrado queda registrado hasta que expira
  TokenRevocado.belongsTo(Usuario, { foreignKey: 'usuario_id', as: 'usuario' });

  // RED-02: paraderos (o líneas) que un pasajero guarda como favoritos
  Favorito.belongsTo(Usuario, { foreignKey: 'usuario_id', as: 'usuario' });
  Favorito.belongsTo(Paradero, { foreignKey: 'paradero_id', as: 'paradero' });
  Favorito.belongsTo(Linea, { foreignKey: 'linea_id', as: 'linea' });

  // VIA-01: el pasajero vinculado al viaje del vehículo en que va
  Vinculacion.belongsTo(Viaje, { foreignKey: 'viaje_id', as: 'viaje' });
  Vinculacion.belongsTo(Usuario, { foreignKey: 'pasajero_id', as: 'pasajero' });

  // ACC-06: preferencias personales, una fila por cuenta
  Usuario.hasOne(PreferenciaUsuario, { foreignKey: 'usuario_id', as: 'preferencias' });
  PreferenciaUsuario.belongsTo(Usuario, { foreignKey: 'usuario_id', as: 'usuario' });

  // NTF-01: avisos del pasajero y el viaje o la línea que permiten consultarlos.
  Notificacion.belongsTo(Usuario, { foreignKey: 'usuario_id', as: 'usuario' });
  Notificacion.belongsTo(Viaje, { foreignKey: 'viaje_id', as: 'viaje' });
  Notificacion.belongsTo(Linea, { foreignKey: 'linea_id', as: 'linea' });
  Notificacion.belongsTo(SolicitudParada, {
    foreignKey: 'solicitud_parada_id',
    as: 'solicitud',
  });
  Notificacion.belongsTo(Incidencia, { foreignKey: 'incidencia_id', as: 'incidencia' });

  // NTF-02 y NTF-03: avisos del conductor y del administrador, con el turno, vehículo o cambio
  // que permiten consultarlos.
  Notificacion.belongsTo(Turno, { foreignKey: 'turno_id', as: 'turno' });
  Notificacion.belongsTo(Vehiculo, { foreignKey: 'vehiculo_id', as: 'vehiculo' });
  Notificacion.belongsTo(HistorialEstadoVehiculo, {
    foreignKey: 'historial_estado_vehiculo_id',
    as: 'cambioVehiculo',
  });
  Notificacion.belongsTo(CambioTurno, { foreignKey: 'cambio_turno_id', as: 'cambioTurno' });

  // NTF-02: historial de modificaciones de un turno y los conductores afectados.
  Turno.hasMany(CambioTurno, { foreignKey: 'turno_id', as: 'cambios' });
  CambioTurno.belongsTo(Turno, { foreignKey: 'turno_id', as: 'turno' });
  CambioTurno.belongsTo(Usuario, { foreignKey: 'conductor_id', as: 'conductor' });
  CambioTurno.belongsTo(Usuario, {
    foreignKey: 'conductor_anterior_id',
    as: 'conductorAnterior',
  });

  return {
    sequelize,
    Usuario,
    Linea,
    Recorrido,
    Paradero,
    RecorridoParadero,
    Vehiculo,
    Turno,
    Viaje,
    Incidencia,
    HistorialEstadoVehiculo,
    Configuracion,
    SolicitudParada,
    UbicacionVehiculo,
    TokenRevocado,
    Favorito,
    Vinculacion,
    PreferenciaUsuario,
    Notificacion,
    CambioTurno,
  };
}

module.exports = { initModels };
