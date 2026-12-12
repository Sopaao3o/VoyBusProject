const test = require('node:test');
const assert = require('node:assert/strict');

const { createApp } = require('../src/app');
const { createDatabase } = require('../src/config/database');
const { createMigrator } = require('../src/database/migrator');
const { initModels } = require('../src/database/models');
const { cargarDatosEjemplo } = require('../src/database/seeders/datos-ejemplo');
const { tokenPara } = require('./auth-helpers');

let server, api, sequelize, models;
let reloj = new Date('2026-12-20T07:00:00Z');
const poner = (iso) => {
  reloj = new Date(iso);
};
let creados = 0;

test.before(async () => {
  sequelize = createDatabase(':memory:');
  await createMigrator(sequelize).up();
  models = initModels(sequelize);
  await cargarDatosEjemplo(models);
  server = createApp({ models, ahora: () => reloj }).listen(0);
  await new Promise((r) => server.once('listening', r));
  api = `http://127.0.0.1:${server.address().port}/api/v1`;
});

test.beforeEach(async () => {
  // Cada prueba parte de una operación sin turnos, viajes, incidencias ni avisos. Los usuarios y
  // vehículos creados se conservan, pero cada prueba usa los suyos.
  await models.Notificacion.destroy({ where: {} });
  await models.UbicacionVehiculo.destroy({ where: {} });
  await models.Incidencia.destroy({ where: {} });
  await models.HistorialEstadoVehiculo.destroy({ where: {} });
  await models.Viaje.destroy({ where: {} });
  await models.Turno.destroy({ where: {} });
});

test.after(async () => {
  server.close();
  await sequelize.close();
});

const call = async (method, path, { token, body } = {}) => {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(api + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
};

async function crearConductor(nombre = 'Conductor NTF-03') {
  return models.Usuario.create({
    rol: 'conductor',
    nombre_visible: `${nombre} ${++creados}`,
    estado: 'habilitado',
    tipo_acceso: 'registrado',
  });
}

async function crearAdministrador(nombre = 'Admin NTF-03') {
  return models.Usuario.create({
    rol: 'administrador',
    nombre_visible: `${nombre} ${++creados}`,
    estado: 'habilitado',
    tipo_acceso: 'registrado',
  });
}

async function crearVehiculo() {
  const n = ++creados;
  return models.Vehiculo.create({
    identificador: `NTF3-${n}`,
    patente: `NTF3${n}`,
    capacidad: 40,
    estado_operativo: 'operativo',
  });
}

/** Crea un turno con un viaje. Las fechas se pasan completas para controlar el reloj. */
async function crearTurno({
  conductor,
  vehiculo,
  inicio,
  termino,
  estado = 'programado',
  inicioReal = null,
  margen = 5,
  viajes,
}) {
  const turno = await models.Turno.create({
    conductor_id: conductor.id,
    vehiculo_id: vehiculo.id,
    inicio_planificado: inicio,
    termino_planificado: termino,
    inicio_real: inicioReal,
    margen_tolerancia_min: margen,
    estado,
  });
  const filas = viajes ?? [
    {
      recorrido_id: 1,
      inicio_planificado: inicio,
      termino_planificado: termino,
    },
  ];
  const guardados = [];
  for (const [i, fila] of filas.entries()) {
    guardados.push(
      await models.Viaje.create({
        turno_id: turno.id,
        orden_en_turno: i + 1,
        recorrido_id: fila.recorrido_id,
        inicio_planificado: fila.inicio_planificado,
        termino_planificado: fila.termino_planificado,
        inicio_real: fila.inicio_real ?? (estado === 'en_curso' ? inicioReal : null),
        estado: fila.estado ?? (estado === 'en_curso' ? 'en_curso' : 'programado'),
      }),
    );
  }
  return { turno, viajes: guardados };
}

const listar = (usuario, query = '') =>
  call('GET', `/admin/notificaciones${query}`, { token: tokenPara(usuario) });

test('NTF-03: solo el administrador consulta la bandeja', async () => {
  assert.equal((await call('GET', '/admin/notificaciones')).status, 401);
  assert.equal((await call('GET', '/admin/notificaciones', { token: tokenPara(2) })).status, 403); // conductor
  assert.equal((await call('GET', '/admin/notificaciones', { token: tokenPara(5) })).status, 403); // pasajera

  const r = await listar(1);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data, []);
  assert.equal(r.body.meta.total, 0);
  assert.equal(r.body.meta.no_leidas, 0);
});

test('NTF-03: avisa los turnos que no se iniciaron dentro de la tolerancia', async () => {
  poner('2026-12-20T08:10:00Z');
  const conductor = await crearConductor('Conductor atrasado');
  const vehiculo = await crearVehiculo();
  const { turno } = await crearTurno({
    conductor,
    vehiculo,
    inicio: '2026-12-20T08:00:00.000Z',
    termino: '2026-12-20T12:00:00.000Z',
    margen: 5,
  });
  // Todavía está dentro de la tolerancia: no genera aviso.
  await crearTurno({
    conductor,
    vehiculo: await crearVehiculo(),
    inicio: '2026-12-20T08:08:00.000Z',
    termino: '2026-12-20T12:00:00.000Z',
    margen: 5,
  });
  // Su tolerancia es mayor: tampoco genera aviso.
  await crearTurno({
    conductor,
    vehiculo: await crearVehiculo(),
    inicio: '2026-12-20T08:00:00.000Z',
    termino: '2026-12-20T12:00:00.000Z',
    margen: 15,
  });

  const r = await listar(1);
  assert.equal(r.status, 200);
  assert.equal(r.body.meta.total, 1);
  assert.equal(r.body.meta.no_leidas, 1);
  const aviso = r.body.data[0];
  assert.equal(aviso.tipo, 'turno_no_iniciado');
  assert.match(aviso.mensaje, /no se inició dentro del horario y la tolerancia/);
  assert.match(aviso.mensaje, /08:00/);
  assert.match(aviso.mensaje, /5 minutos/);
  assert.match(aviso.mensaje, new RegExp(conductor.nombre_visible));
  assert.match(aviso.mensaje, new RegExp(vehiculo.identificador));
  assert.equal(aviso.creada_en, '2026-12-20T08:10:00.000Z');
  assert.equal(aviso.turno_id, turno.id);
  assert.equal(aviso.vehiculo_id, vehiculo.id);
  assert.equal(aviso.conductor.id, conductor.id);
  assert.equal(aviso.vehiculo.identificador, vehiculo.identificador);
  assert.equal(aviso.turno.estado, 'programado');
  assert.equal(aviso.turno.inicio_real, null);
  assert.deepEqual(aviso.relacionado, { tipo: 'turno', id: turno.id });

  // Consultar de nuevo no duplica la misma situación pendiente.
  assert.equal((await listar(1)).body.meta.total, 1);
  poner('2026-12-20T08:12:00Z');
  assert.equal((await listar(1)).body.meta.total, 1);

  // Marcar leído no cambia el estado del turno.
  const leido = await call('PATCH', `/admin/notificaciones/${aviso.id}`, {
    token: tokenPara(1),
    body: { leida: true },
  });
  assert.equal(leido.status, 200);
  assert.equal(leido.body.data.leida, true);
  await turno.reload();
  assert.equal(turno.estado, 'programado');
  assert.equal(turno.inicio_real, null);

  assert.equal((await listar(1, '?leida=false')).body.meta.total, 0);
  assert.equal((await listar(1, '?leida=true')).body.meta.total, 1);
  assert.equal((await listar(1, '?tipo=turno_no_iniciado')).body.meta.total, 1);
  assert.equal((await listar(1, '?tipo=otro')).status, 400);

  const todas = await call('PATCH', '/admin/notificaciones/leidas', {
    token: tokenPara(1),
  });
  assert.equal(todas.status, 200);
  assert.ok(todas.body.data.actualizadas >= 0);
});

test('NTF-03: avisa las nuevas incidencias informadas por los conductores', async () => {
  poner('2026-12-21T09:00:00Z');
  const conductor = await crearConductor('Conductor incidencia');
  const vehiculo = await crearVehiculo();
  const { turno, viajes } = await crearTurno({
    conductor,
    vehiculo,
    inicio: '2026-12-21T08:50:00.000Z',
    termino: '2026-12-21T12:00:00.000Z',
    estado: 'en_curso',
    inicioReal: '2026-12-21T08:50:00.000Z',
  });
  // Hay una ubicación reciente: esta prueba solo busca el aviso de la incidencia.
  await models.UbicacionVehiculo.create({
    viaje_id: viajes[0].id,
    latitud: -23.636,
    longitud: -70.402,
    registrado_en: '2026-12-21T09:00:00.000Z',
  });

  const primera = await call('POST', `/conductor/turnos/${turno.id}/incidencias`, {
    token: tokenPara(conductor),
    body: { tipo: 'recorrido', descripcion: 'Calle cortada por obras' },
  });
  assert.equal(primera.status, 201);
  const segunda = await call('POST', `/conductor/turnos/${turno.id}/incidencias`, {
    token: tokenPara(conductor),
    body: { tipo: 'vehiculo', descripcion: 'Falla del aire acondicionado' },
  });
  assert.equal(segunda.status, 201);

  const r = await listar(1);
  assert.equal(r.status, 200);
  assert.equal(r.body.meta.total, 2);
  assert.ok(r.body.data.every((n) => n.tipo === 'incidencia_reportada'));

  const aviso = r.body.data.find((n) => n.incidencia_id === primera.body.data.id);
  assert.match(aviso.mensaje, /Nueva incidencia del recorrido/);
  assert.match(aviso.mensaje, new RegExp(conductor.nombre_visible));
  assert.match(aviso.mensaje, /Calle cortada por obras/);
  assert.match(aviso.mensaje, new RegExp(vehiculo.identificador));
  assert.equal(aviso.incidencia.descripcion, 'Calle cortada por obras');
  assert.equal(aviso.incidencia.tipo, 'recorrido');
  assert.equal(aviso.conductor.id, conductor.id);
  assert.equal(aviso.vehiculo.id, vehiculo.id);
  assert.deepEqual(aviso.relacionado, {
    tipo: 'incidencia',
    id: primera.body.data.id,
  });

  const avisoVehiculo = r.body.data.find((n) => n.incidencia_id === segunda.body.data.id);
  assert.match(avisoVehiculo.mensaje, /Nueva incidencia del vehículo/);

  // Marcar leído no resuelve ni borra la incidencia.
  const leido = await call('PATCH', `/admin/notificaciones/${aviso.id}`, {
    token: tokenPara(1),
    body: { leida: true },
  });
  assert.equal(leido.status, 200);
  assert.ok(await models.Incidencia.findByPk(primera.body.data.id));

  // Consultar de nuevo no duplica los avisos.
  assert.equal((await listar(1)).body.meta.total, 2);
});

test('NTF-03: avisa los vehículos reportados fuera de servicio', async () => {
  poner('2026-12-22T09:00:00Z');
  const vehiculo = await crearVehiculo();

  const cambio = await call('PUT', `/admin/flota/vehiculos/${vehiculo.id}/estado`, {
    token: tokenPara(1),
    body: { estado_operativo: 'fuera_de_servicio', motivo: 'Falla de frenos' },
  });
  assert.equal(cambio.status, 200);

  const r = await listar(1);
  assert.equal(r.status, 200);
  assert.equal(r.body.meta.total, 1);
  const aviso = r.body.data[0];
  assert.equal(aviso.tipo, 'vehiculo_fuera_de_servicio');
  assert.match(aviso.mensaje, new RegExp(vehiculo.identificador));
  assert.match(aviso.mensaje, new RegExp(vehiculo.patente));
  assert.match(aviso.mensaje, /fuera de servicio/);
  assert.match(aviso.mensaje, /Falla de frenos/);
  assert.match(aviso.mensaje, /Reportado por/);
  assert.equal(aviso.vehiculo_id, vehiculo.id);
  assert.equal(aviso.cambio_estado_vehiculo.estado_nuevo, 'fuera_de_servicio');
  assert.equal(aviso.cambio_estado_vehiculo.motivo, 'Falla de frenos');
  assert.deepEqual(aviso.relacionado, { tipo: 'vehiculo', id: vehiculo.id });

  // Marcar leído no cambia el estado del vehículo ni borra el historial.
  const leido = await call('PATCH', `/admin/notificaciones/${aviso.id}`, {
    token: tokenPara(1),
    body: { leida: true },
  });
  assert.equal(leido.status, 200);
  await vehiculo.reload();
  assert.equal(vehiculo.estado_operativo, 'fuera_de_servicio');
  assert.equal(
    await models.HistorialEstadoVehiculo.count({ where: { vehiculo_id: vehiculo.id } }),
    1,
  );

  // La misma situación no se duplica al volver a consultar.
  assert.equal((await listar(1)).body.meta.total, 1);
});

test('NTF-03: avisa cuando un viaje deja de actualizar su ubicación', async () => {
  poner('2026-12-23T09:00:00Z');
  const conductor = await crearConductor('Conductor sin GPS');
  const vehiculo = await crearVehiculo();
  const { turno, viajes } = await crearTurno({
    conductor,
    vehiculo,
    inicio: '2026-12-23T08:50:00.000Z',
    termino: '2026-12-23T12:00:00.000Z',
    estado: 'en_curso',
    inicioReal: '2026-12-23T08:50:00.000Z',
  });

  const r = await listar(1);
  assert.equal(r.status, 200);
  assert.equal(r.body.meta.total, 1);
  const aviso = r.body.data[0];
  assert.equal(aviso.tipo, 'viaje_sin_ubicacion');
  assert.match(aviso.mensaje, /dejó de actualizarse hace 10 minutos/);
  assert.match(aviso.mensaje, /problema de actualización/);
  assert.match(aviso.mensaje, /no implica incumplimiento del conductor/);
  assert.match(aviso.mensaje, new RegExp(vehiculo.identificador));
  assert.match(aviso.mensaje, new RegExp(conductor.nombre_visible));
  assert.equal(aviso.viaje_id, viajes[0].id);
  assert.equal(aviso.turno_id, turno.id);
  assert.equal(aviso.vehiculo_id, vehiculo.id);
  assert.equal(aviso.conductor.id, conductor.id);
  assert.equal(aviso.viaje.estado, 'en_curso');
  assert.equal(aviso.viaje.linea.codigo, '103');
  assert.deepEqual(aviso.relacionado, { tipo: 'viaje', id: viajes[0].id });

  // Mientras no llegue una ubicación nueva, el mismo episodio no genera más avisos.
  poner('2026-12-23T09:30:00Z');
  assert.equal((await listar(1)).body.meta.total, 1);

  // Al reanudarse la actualización y perderse otra vez, comienza un episodio nuevo.
  await models.UbicacionVehiculo.create({
    viaje_id: viajes[0].id,
    latitud: -23.636,
    longitud: -70.402,
    registrado_en: '2026-12-23T09:30:00.000Z',
  });
  poner('2026-12-23T09:40:00Z');
  const segunda = await listar(1);
  assert.equal(segunda.body.meta.total, 2);
  assert.ok(segunda.body.data.every((n) => n.tipo === 'viaje_sin_ubicacion'));
});

test('NTF-03: cada administrador ve y modifica solo sus propios avisos', async () => {
  poner('2026-12-24T09:00:00Z');
  const otroAdmin = await crearAdministrador('Otro admin');
  const conductor = await crearConductor('Conductor dos administradores');
  const vehiculo = await crearVehiculo();
  await crearTurno({
    conductor,
    vehiculo,
    inicio: '2026-12-24T08:00:00.000Z',
    termino: '2026-12-24T12:00:00.000Z',
  });

  const avisoUno = (await listar(1)).body.data[0];
  const avisoOtro = (await listar(otroAdmin)).body.data[0];
  assert.notEqual(avisoUno.id, avisoOtro.id);
  assert.equal(avisoUno.turno_id, avisoOtro.turno_id);

  assert.equal(
    (await call('GET', `/admin/notificaciones/${avisoOtro.id}`, { token: tokenPara(1) })).status,
    404,
  );
  assert.equal(
    (
      await call('PATCH', `/admin/notificaciones/${avisoOtro.id}`, {
        token: tokenPara(1),
        body: { leida: true },
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await call('PATCH', `/admin/notificaciones/${avisoUno.id}`, {
        token: tokenPara(1),
        body: { leida: 'sí' },
      })
    ).status,
    400,
  );

  const todas = await call('PATCH', '/admin/notificaciones/leidas', {
    token: tokenPara(1),
  });
  assert.equal(todas.status, 200);
  assert.ok(todas.body.data.actualizadas >= 1);
  assert.equal((await listar(1, '?leida=false')).body.meta.total, 0);
  assert.equal((await listar(otroAdmin, '?leida=false')).body.meta.total, 1);
});
