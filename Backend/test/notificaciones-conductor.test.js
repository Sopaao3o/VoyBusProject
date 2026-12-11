const test = require('node:test');
const assert = require('node:assert/strict');

const { createApp } = require('../src/app');
const { createDatabase } = require('../src/config/database');
const { createMigrator } = require('../src/database/migrator');
const { initModels } = require('../src/database/models');
const { cargarDatosEjemplo } = require('../src/database/seeders/datos-ejemplo');
const { tokenPara } = require('./auth-helpers');

let server, api, sequelize, models;
let reloj = new Date('2026-12-15T07:00:00Z');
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

async function crearConductor(nombre = 'Conductor NTF') {
  return models.Usuario.create({
    rol: 'conductor',
    nombre_visible: `${nombre} ${++creados}`,
    estado: 'habilitado',
    tipo_acceso: 'registrado',
  });
}

async function crearVehiculo() {
  const n = ++creados;
  return models.Vehiculo.create({
    identificador: `NTF-${n}`,
    patente: `NTF${n}`,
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
  viajes,
}) {
  const turno = await models.Turno.create({
    conductor_id: conductor.id,
    vehiculo_id: vehiculo.id,
    inicio_planificado: inicio,
    termino_planificado: termino,
    inicio_real: inicioReal,
    margen_tolerancia_min: 5,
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

const listar = (conductor, query = '') =>
  call('GET', `/conductor/notificaciones${query}`, { token: tokenPara(conductor) });

test('NTF-02: solo el conductor habilitado consulta su bandeja', async () => {
  assert.equal((await call('GET', '/conductor/notificaciones')).status, 401);
  assert.equal(
    (await call('GET', '/conductor/notificaciones', { token: tokenPara(5) })).status,
    403,
  ); // pasajera
  assert.equal(
    (await call('GET', '/conductor/notificaciones', { token: tokenPara(1) })).status,
    403,
  ); // administrador
  assert.equal(
    (await call('GET', '/conductor/notificaciones', { token: tokenPara(4) })).status,
    403,
  ); // conductor deshabilitado

  const conductor = await crearConductor();
  const r = await listar(conductor);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data, []);
  assert.equal(r.body.meta.total, 0);
  assert.equal(r.body.meta.no_leidas, 0);
});

test('NTF-02: avisa la proximidad del turno una sola vez y respeta los filtros', async () => {
  poner('2026-12-15T07:45:00Z');
  const conductor = await crearConductor();
  const vehiculo = await crearVehiculo();
  const { turno } = await crearTurno({
    conductor,
    vehiculo,
    inicio: '2026-12-15T08:00:00.000Z',
    termino: '2026-12-15T12:00:00.000Z',
  });
  // Un turno más lejano no genera el aviso de proximidad.
  await crearTurno({
    conductor,
    vehiculo: await crearVehiculo(),
    inicio: '2026-12-15T15:00:00.000Z',
    termino: '2026-12-15T19:00:00.000Z',
  });

  const r = await listar(conductor);
  assert.equal(r.status, 200);
  assert.equal(r.body.meta.total, 1);
  assert.equal(r.body.meta.no_leidas, 1);
  const aviso = r.body.data[0];
  assert.equal(aviso.tipo, 'turno_proximo');
  assert.match(aviso.mensaje, /15 minutos/);
  assert.match(aviso.mensaje, /08:00/);
  assert.match(aviso.mensaje, new RegExp(vehiculo.identificador));
  assert.equal(aviso.turno_id, turno.id);
  assert.equal(aviso.turno.vehiculo.identificador, vehiculo.identificador);
  assert.deepEqual(aviso.relacionado, { tipo: 'turno', id: turno.id });

  // Consultar de nuevo no duplica el aviso.
  assert.equal((await listar(conductor)).body.meta.total, 1);

  const leido = await call('PATCH', `/conductor/notificaciones/${aviso.id}`, {
    token: tokenPara(conductor),
    body: { leida: true },
  });
  assert.equal(leido.status, 200);
  assert.equal(leido.body.data.leida, true);
  assert.equal((await listar(conductor, '?leida=false')).body.meta.total, 0);
  assert.equal((await listar(conductor, '?leida=true')).body.meta.total, 1);
  assert.equal((await listar(conductor, '?tipo=turno_proximo')).body.meta.total, 1);
  assert.equal((await listar(conductor, '?tipo=perdida_gps_conexion')).body.meta.total, 0);
  assert.equal((await listar(conductor, '?tipo=otro')).status, 400);
});

test('NTF-02: un cambio de asignación indica qué información se modificó', async () => {
  poner('2026-12-16T07:00:00Z');
  const conductor = await crearConductor();
  const vehiculoAnterior = await crearVehiculo();
  const vehiculoNuevo = await crearVehiculo();
  const { turno } = await crearTurno({
    conductor,
    vehiculo: vehiculoAnterior,
    inicio: '2026-12-16T08:00:00.000Z',
    termino: '2026-12-16T16:00:00.000Z',
    viajes: [
      {
        recorrido_id: 1,
        inicio_planificado: '2026-12-16T08:30:00.000Z',
        termino_planificado: '2026-12-16T09:30:00.000Z',
      },
    ],
  });

  const body = {
    conductor_id: conductor.id,
    vehiculo_id: vehiculoNuevo.id,
    inicio_planificado: '2026-12-16T08:00:00.000Z',
    termino_planificado: '2026-12-16T12:00:00.000Z',
    viajes: [
      {
        recorrido_id: 3,
        inicio_planificado: '2026-12-16T08:30:00.000Z',
        termino_planificado: '2026-12-16T10:00:00.000Z',
      },
    ],
  };
  const editado = await call('PUT', `/admin/turnos/${turno.id}`, {
    token: tokenPara(1),
    body,
  });
  assert.equal(editado.status, 200);

  const r = await listar(conductor);
  assert.equal(r.body.meta.total, 1);
  const aviso = r.body.data[0];
  assert.equal(aviso.tipo, 'cambio_asignacion');
  assert.match(aviso.mensaje, /Se modificó tu turno/);
  assert.match(aviso.mensaje, /vehículo/);
  assert.match(aviso.mensaje, /recorrido/);
  assert.equal(aviso.turno_id, turno.id);
  assert.equal(aviso.turno.vehiculo.id, vehiculoNuevo.id);
  assert.equal(aviso.turno.viajes[0].linea_codigo, '107');
  assert.deepEqual(aviso.relacionado, { tipo: 'turno', id: turno.id });

  const campos = aviso.cambio_asignacion.cambios.map((c) => c.campo);
  assert.ok(campos.includes('vehiculo'));
  assert.ok(campos.includes('recorridos'));
  assert.ok(campos.includes('termino_planificado'));
  assert.ok(campos.includes('horario_viajes'));

  // Guardar de nuevo los mismos datos no inventa otro cambio.
  assert.equal(
    (await call('PUT', `/admin/turnos/${turno.id}`, { token: tokenPara(1), body })).status,
    200,
  );
  assert.equal((await listar(conductor)).body.meta.total, 1);
});

test('NTF-02: si el turno cambia de conductor, avisa al anterior y al nuevo', async () => {
  poner('2026-12-21T09:00:00Z');
  const anterior = await crearConductor('Conductor anterior');
  const nuevo = await crearConductor('Conductor nuevo');
  const vehiculo = await crearVehiculo();
  const { turno } = await crearTurno({
    conductor: anterior,
    vehiculo,
    inicio: '2026-12-21T10:00:00.000Z',
    termino: '2026-12-21T14:00:00.000Z',
  });

  const body = {
    conductor_id: nuevo.id,
    vehiculo_id: vehiculo.id,
    inicio_planificado: '2026-12-21T10:00:00.000Z',
    termino_planificado: '2026-12-21T14:00:00.000Z',
    viajes: [
      {
        recorrido_id: 1,
        inicio_planificado: '2026-12-21T10:00:00.000Z',
        termino_planificado: '2026-12-21T14:00:00.000Z',
      },
    ],
  };
  assert.equal(
    (await call('PUT', `/admin/turnos/${turno.id}`, { token: tokenPara(1), body })).status,
    200,
  );

  const avisoAnterior = (await listar(anterior)).body.data[0];
  assert.equal(avisoAnterior.tipo, 'cambio_asignacion');
  assert.equal(avisoAnterior.cambio_asignacion.accion, 'retirado');
  assert.match(avisoAnterior.mensaje, /reasignado a otro conductor/);
  assert.ok(avisoAnterior.cambio_asignacion.cambios.some((c) => c.campo === 'conductor'));

  const avisoNuevo = (await listar(nuevo)).body.data[0];
  assert.equal(avisoNuevo.tipo, 'cambio_asignacion');
  assert.equal(avisoNuevo.cambio_asignacion.accion, 'asignado');
  assert.match(avisoNuevo.mensaje, /Se te asignó un turno/);
});

test('NTF-02: las incidencias del recorrido se avisan una sola vez', async () => {
  poner('2026-12-17T09:00:00Z');
  const conductor = await crearConductor();
  const vehiculo = await crearVehiculo();
  const { turno } = await crearTurno({
    conductor,
    vehiculo,
    inicio: '2026-12-17T08:50:00.000Z',
    termino: '2026-12-17T12:00:00.000Z',
    estado: 'en_curso',
    inicioReal: '2026-12-17T09:00:00.000Z',
  });

  const incidencia = await call('POST', `/conductor/turnos/${turno.id}/incidencias`, {
    token: tokenPara(conductor),
    body: { tipo: 'recorrido', descripcion: 'Calle cortada por obras' },
  });
  assert.equal(incidencia.status, 201);

  const r = await listar(conductor);
  assert.equal(r.body.meta.total, 1);
  const aviso = r.body.data[0];
  assert.equal(aviso.tipo, 'incidencia_recorrido');
  assert.match(aviso.mensaje, /Calle cortada por obras/);
  assert.equal(aviso.incidencia_id, incidencia.body.data.id);
  assert.equal(aviso.incidencia.descripcion, 'Calle cortada por obras');
  assert.deepEqual(aviso.relacionado, {
    tipo: 'incidencia',
    id: incidencia.body.data.id,
  });

  // Una incidencia del vehículo no es un aviso del recorrido.
  assert.equal(
    (
      await call('POST', `/conductor/turnos/${turno.id}/incidencias`, {
        token: tokenPara(conductor),
        body: { tipo: 'vehiculo', descripcion: 'Falla del aire acondicionado' },
      })
    ).status,
    201,
  );
  assert.equal((await listar(conductor)).body.meta.total, 1);
});

test('NTF-02: una pérdida persistente de GPS o conexión no repite el aviso', async () => {
  poner('2026-12-18T09:00:00Z');
  const conductor = await crearConductor();
  const vehiculo = await crearVehiculo();
  const { turno, viajes } = await crearTurno({
    conductor,
    vehiculo,
    inicio: '2026-12-18T08:50:00.000Z',
    termino: '2026-12-18T12:00:00.000Z',
    estado: 'en_curso',
    inicioReal: '2026-12-18T08:50:00.000Z',
  });

  const primera = await listar(conductor);
  assert.equal(primera.body.meta.total, 1);
  const aviso = primera.body.data[0];
  assert.equal(aviso.tipo, 'perdida_gps_conexion');
  assert.match(aviso.mensaje, /No se recibe la ubicación GPS/);
  assert.match(aviso.mensaje, /10 minutos/);
  assert.equal(aviso.viaje_id, viajes[0].id);
  assert.equal(aviso.turno_id, turno.id);
  assert.deepEqual(aviso.relacionado, { tipo: 'viaje', id: viajes[0].id });

  // Mientras siga sin llegar una ubicación nueva, el mismo problema no genera más avisos.
  poner('2026-12-18T09:10:00Z');
  assert.equal((await listar(conductor)).body.meta.total, 1);
  poner('2026-12-18T09:30:00Z');
  assert.equal((await listar(conductor)).body.meta.total, 1);

  // Al recuperarse la conexión y perderse otra vez, comienza un episodio nuevo.
  await models.UbicacionVehiculo.create({
    viaje_id: viajes[0].id,
    latitud: -23.636,
    longitud: -70.402,
    registrado_en: '2026-12-18T09:30:00.000Z',
  });
  poner('2026-12-18T09:40:00Z');
  const segunda = await listar(conductor);
  assert.equal(segunda.body.meta.total, 2);
  assert.ok(segunda.body.data.every((n) => n.tipo === 'perdida_gps_conexion'));
});

test('NTF-02: avisa los cambios de estado del vehículo asignado', async () => {
  poner('2026-12-19T09:00:00Z');
  const conductor = await crearConductor();
  const vehiculo = await crearVehiculo();
  await crearTurno({
    conductor,
    vehiculo,
    inicio: '2026-12-19T10:00:00.000Z',
    termino: '2026-12-19T14:00:00.000Z',
  });

  const cambio = await call('PUT', `/admin/flota/vehiculos/${vehiculo.id}/estado`, {
    token: tokenPara(1),
    body: { estado_operativo: 'fuera_de_servicio', motivo: 'Falla de frenos' },
  });
  assert.equal(cambio.status, 200);

  const r = await listar(conductor);
  assert.equal(r.body.meta.total, 1);
  const aviso = r.body.data[0];
  assert.equal(aviso.tipo, 'cambio_estado_vehiculo');
  assert.match(aviso.mensaje, new RegExp(vehiculo.identificador));
  assert.match(aviso.mensaje, /operativo a fuera_de_servicio/);
  assert.match(aviso.mensaje, /Falla de frenos/);
  assert.equal(aviso.vehiculo_id, vehiculo.id);
  assert.equal(aviso.cambio_estado_vehiculo.motivo, 'Falla de frenos');
  assert.equal(aviso.cambio_estado_vehiculo.responsable.id, 1);
  assert.deepEqual(aviso.relacionado, { tipo: 'vehiculo', id: vehiculo.id });

  assert.equal((await listar(conductor)).body.meta.total, 1);
});

test('NTF-02: cada conductor ve y modifica solo sus propios avisos', async () => {
  poner('2026-12-22T09:00:00Z');
  const ana = await crearConductor('Ana');
  const beto = await crearConductor('Beto');
  for (const conductor of [ana, beto]) {
    await crearTurno({
      conductor,
      vehiculo: await crearVehiculo(),
      inicio: '2026-12-22T09:15:00.000Z',
      termino: '2026-12-22T13:00:00.000Z',
    });
  }

  const avisoAna = (await listar(ana)).body.data[0];
  const avisoBeto = (await listar(beto)).body.data[0];
  assert.notEqual(avisoAna.id, avisoBeto.id);

  assert.equal(
    (
      await call('GET', `/conductor/notificaciones/${avisoBeto.id}`, {
        token: tokenPara(ana),
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await call('PATCH', `/conductor/notificaciones/${avisoBeto.id}`, {
        token: tokenPara(ana),
        body: { leida: true },
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await call('PATCH', `/conductor/notificaciones/${avisoAna.id}`, {
        token: tokenPara(ana),
        body: { leida: 'sí' },
      })
    ).status,
    400,
  );
  assert.equal(
    (await call('GET', `/conductor/notificaciones/${avisoAna.id}`, { token: tokenPara(ana) }))
      .status,
    200,
  );

  const todas = await call('PATCH', '/conductor/notificaciones/leidas', {
    token: tokenPara(ana),
  });
  assert.equal(todas.status, 200);
  assert.ok(todas.body.data.actualizadas >= 1);
  assert.equal((await listar(ana, '?leida=false')).body.meta.total, 0);
  assert.equal((await listar(beto, '?leida=false')).body.meta.total, 1);
});
