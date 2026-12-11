const test = require('node:test');
const assert = require('node:assert/strict');

const { createApp } = require('../src/app');
const { createDatabase } = require('../src/config/database');
const { createMigrator } = require('../src/database/migrator');
const { initModels } = require('../src/database/models');
const { cargarDatosEjemplo } = require('../src/database/seeders/datos-ejemplo');
const { tokenPara } = require('./auth-helpers');

let server, api, sequelize, models;
const reloj = new Date('2026-12-11T09:00:00Z');
let pasajeros = 0;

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

async function crearPasajero({ invitado = false } = {}) {
  return models.Usuario.create({
    rol: 'pasajero',
    nombre_visible: `Pasajero NTF ${++pasajeros}`,
    estado: 'habilitado',
    tipo_acceso: invitado ? 'invitado' : 'registrado',
  });
}

/** Crea un turno y un viaje en curso. Antes cierra los que hayan quedado abiertos. */
async function crearViajeEnCurso({ recorridoId = 1, vehiculoId = 1 } = {}) {
  await models.Viaje.update({ estado: 'finalizado' }, { where: { estado: 'en_curso' } });
  await models.Turno.update({ estado: 'finalizado' }, { where: { estado: 'en_curso' } });

  const turno = await models.Turno.create({
    conductor_id: 2,
    vehiculo_id: vehiculoId,
    estado: 'en_curso',
    inicio_planificado: '2026-12-11T08:00:00.000Z',
    termino_planificado: '2026-12-11T16:00:00.000Z',
  });
  const viaje = await models.Viaje.create({
    turno_id: turno.id,
    recorrido_id: recorridoId,
    orden_en_turno: 1,
    estado: 'en_curso',
    inicio_planificado: '2026-12-11T08:30:00.000Z',
    termino_planificado: '2026-12-11T10:00:00.000Z',
  });
  return { turno, viaje };
}

function vincular(pasajero, viaje, extra = {}) {
  return models.Vinculacion.create({
    pasajero_id: pasajero.id,
    viaje_id: viaje.id,
    creada_en: reloj.toISOString(),
    ...extra,
  });
}

function solicitar(pasajero, viaje, paraderoId, extra = {}) {
  return models.SolicitudParada.create({
    viaje_id: viaje.id,
    pasajero_id: pasajero.id,
    paradero_id: paraderoId,
    estado: 'enviada',
    creada_en: reloj.toISOString(),
    ...extra,
  });
}

const listar = (pasajero, query = '') =>
  call('GET', `/notificaciones${query}`, { token: tokenPara(pasajero) });

// Recorrido 1: PA-001 (1) → PA-003 (3) → PA-004 (4) → PA-007 (7) → PA-005 (5)
const PA003 = { latitud: -23.636, longitud: -70.402 };
const PA004 = { latitud: -23.619, longitud: -70.4 };
const entre = (a, b, t) => ({
  latitud: a.latitud + (b.latitud - a.latitud) * t,
  longitud: a.longitud + (b.longitud - a.longitud) * t,
});

test('NTF-01: el invitado recibe el aviso cuando su destino es el siguiente', async () => {
  const { viaje } = await crearViajeEnCurso();
  const invitado = await crearPasajero({ invitado: true });
  await vincular(invitado, viaje);
  await solicitar(invitado, viaje, 4); // PA-004, orden 3

  // La micro supera PA-003: la solicitud de PA-004 pasa a "próxima".
  const avance = await call('POST', `/conductor/viajes/${viaje.id}/ubicacion`, {
    token: tokenPara(2),
    body: entre(PA003, PA004, 0.5),
  });
  assert.equal(avance.status, 201);
  assert.equal(avance.body.data.siguiente_paradero.codigo, 'PA-004');

  const r = await listar(invitado);
  assert.equal(r.status, 200);
  assert.equal(r.body.meta.total, 1);
  assert.equal(r.body.meta.no_leidas, 1);

  const aviso = r.body.data[0];
  assert.equal(aviso.tipo, 'parada_proxima');
  assert.match(aviso.mensaje, /Hospital Regional/);
  assert.match(aviso.mensaje, /siguiente/);
  assert.equal(aviso.creada_en, reloj.toISOString());
  assert.equal(aviso.viaje_id, viaje.id);
  assert.deepEqual(aviso.viaje.linea.codigo, '103');
  assert.deepEqual(aviso.viaje.destino.codigo, 'PA-004');
  assert.deepEqual(aviso.relacionado, { tipo: 'viaje', id: viaje.id });

  // Consultar de nuevo no duplica el mismo evento.
  assert.equal((await listar(invitado)).body.meta.total, 1);

  // Se puede marcar como leído y filtrar por estado.
  const leido = await call('PATCH', `/notificaciones/${aviso.id}`, {
    token: tokenPara(invitado),
    body: { leida: true },
  });
  assert.equal(leido.status, 200);
  assert.equal(leido.body.data.leida, true);
  assert.deepEqual((await listar(invitado, '?leida=false')).body.data, []);
  assert.equal((await listar(invitado, '?leida=true')).body.meta.total, 1);
  assert.equal((await listar(invitado, '?tipo=parada_proxima')).body.meta.total, 1);
});

test('NTF-01: el viaje finalizado antes del destino genera un solo aviso', async () => {
  const { viaje } = await crearViajeEnCurso();
  const invitado = await crearPasajero({ invitado: true });
  await vincular(invitado, viaje);
  await solicitar(invitado, viaje, 4); // PA-004, orden 3; quedan paraderos después

  const fin = await call('POST', `/conductor/viajes/${viaje.id}/finalizar`, {
    token: tokenPara(2),
  });
  assert.equal(fin.status, 200);

  const r = await listar(invitado);
  assert.equal(r.body.meta.total, 1);
  const aviso = r.body.data[0];
  assert.equal(aviso.tipo, 'viaje_finalizado_antes_destino');
  assert.match(aviso.mensaje, /finalizó antes de llegar/);
  assert.match(aviso.mensaje, /Hospital Regional/);
  assert.equal(aviso.viaje.estado, 'finalizado');
  assert.equal(aviso.viaje.destino.codigo, 'PA-004');
  assert.equal(aviso.creada_en, reloj.toISOString());

  assert.equal((await listar(invitado)).body.meta.total, 1);
});

test('NTF-01: terminar en el último paradero no se informa como destino no alcanzado', async () => {
  const { viaje } = await crearViajeEnCurso();
  const invitado = await crearPasajero({ invitado: true });
  await vincular(invitado, viaje);
  await solicitar(invitado, viaje, 5); // PA-005, orden 5 (último)
  await viaje.update({ ultimo_orden_superado: 4 }); // superó el penúltimo

  assert.equal(
    (
      await call('POST', `/conductor/viajes/${viaje.id}/finalizar`, {
        token: tokenPara(2),
      })
    ).status,
    200,
  );

  const r = await listar(invitado);
  assert.equal(r.body.data.filter((n) => n.tipo === 'viaje_finalizado_antes_destino').length, 0);
});

test('NTF-01: una incidencia del recorrido se avisa una sola vez', async () => {
  const { turno, viaje } = await crearViajeEnCurso();
  const pasajero = await crearPasajero();
  await vincular(pasajero, viaje);

  const incidencia = await call('POST', `/conductor/turnos/${turno.id}/incidencias`, {
    token: tokenPara(2),
    body: { tipo: 'recorrido', descripcion: 'Desvío por obras en la avenida' },
  });
  assert.equal(incidencia.status, 201);

  const r = await listar(pasajero);
  assert.equal(r.body.meta.total, 1);
  const aviso = r.body.data[0];
  assert.equal(aviso.tipo, 'incidencia_recorrido');
  assert.match(aviso.mensaje, /Desvío por obras/);
  assert.equal(aviso.viaje_id, viaje.id);
  assert.equal(aviso.incidencia_id, incidencia.body.data.id);
  assert.equal(aviso.creada_en, reloj.toISOString());

  // Una incidencia del vehículo no es un aviso del recorrido.
  const vehiculo = await call('POST', `/conductor/turnos/${turno.id}/incidencias`, {
    token: tokenPara(2),
    body: { tipo: 'vehiculo', descripcion: 'Falla del aire acondicionado' },
  });
  assert.equal(vehiculo.status, 201);
  assert.equal((await listar(pasajero)).body.meta.total, 1);
});

test('NTF-01: la línea favorita suspendida avisa solo a cuentas registradas', async () => {
  const linea = await models.Linea.findOne({ where: { codigo: '211' } });
  assert.equal(linea.estado_servicio, 'suspendida');

  const registrado = await crearPasajero();
  const favorito = await call('PUT', `/favoritos/lineas/${linea.id}`, {
    token: tokenPara(registrado),
  });
  assert.equal(favorito.status, 200);

  const r = await listar(registrado);
  assert.equal(r.body.meta.total, 1);
  const aviso = r.body.data[0];
  assert.equal(aviso.tipo, 'linea_favorita_suspendida');
  assert.match(aviso.mensaje, /211/);
  assert.match(aviso.mensaje, /suspendida/);
  assert.equal(aviso.linea_id, linea.id);
  assert.deepEqual(aviso.linea.estado_servicio, 'suspendida');
  assert.deepEqual(aviso.relacionado, { tipo: 'linea', id: linea.id });

  // El mismo evento no se repite.
  assert.equal((await listar(registrado)).body.meta.total, 1);

  // Marcar todos como leídos.
  const todas = await call('PATCH', '/notificaciones/leidas', {
    token: tokenPara(registrado),
  });
  assert.equal(todas.status, 200);
  assert.equal(todas.body.data.actualizadas, 1);
  assert.equal((await listar(registrado, '?leida=false')).body.meta.total, 0);

  // Un invitado no recibe avisos de favoritos, aunque tuviera una fila antigua.
  const invitado = await crearPasajero({ invitado: true });
  await models.Favorito.create({ usuario_id: invitado.id, linea_id: linea.id });
  assert.equal((await listar(invitado)).body.meta.total, 0);
});

test('NTF-01: respeta la preferencia de cambios en el servicio', async () => {
  const linea = await models.Linea.findOne({ where: { codigo: '211' } });
  const pasajero = await crearPasajero();
  await call('PUT', `/favoritos/lineas/${linea.id}`, { token: tokenPara(pasajero) });

  const preferencias = await call('PATCH', '/preferencias', {
    token: tokenPara(pasajero),
    body: { notificaciones: { cambios_servicio: false } },
  });
  assert.equal(preferencias.status, 200);
  assert.equal(preferencias.body.data.notificaciones.cambios_servicio, false);

  assert.equal((await listar(pasajero)).body.meta.total, 0);
});

test('NTF-01: cada pasajero ve y modifica solo sus avisos', async () => {
  const linea = await models.Linea.findOne({ where: { codigo: '211' } });
  const ana = await crearPasajero();
  const beto = await crearPasajero();
  await call('PUT', `/favoritos/lineas/${linea.id}`, { token: tokenPara(ana) });
  await call('PUT', `/favoritos/lineas/${linea.id}`, { token: tokenPara(beto) });

  const avisoAna = (await listar(ana)).body.data[0];
  const avisoBeto = (await listar(beto)).body.data[0];
  assert.notEqual(avisoAna.id, avisoBeto.id);

  assert.equal(
    (await call('GET', `/notificaciones/${avisoBeto.id}`, { token: tokenPara(ana) })).status,
    404,
  );
  assert.equal(
    (
      await call('PATCH', `/notificaciones/${avisoBeto.id}`, {
        token: tokenPara(ana),
        body: { leida: true },
      })
    ).status,
    404,
  );

  assert.equal((await call('GET', '/notificaciones')).status, 401);
  assert.equal((await call('GET', '/notificaciones', { token: tokenPara(2) })).status, 403);
  assert.equal((await call('GET', '/notificaciones/abc', { token: tokenPara(ana) })).status, 400);
  assert.equal(
    (
      await call('PATCH', `/notificaciones/${avisoAna.id}`, {
        token: tokenPara(ana),
        body: { leida: 'si' },
      })
    ).status,
    400,
  );
});

test('NTF-01: el invitado solo recibe avisos de su viaje actual', async () => {
  const invitado = await crearPasajero({ invitado: true });

  // Viaje anterior que terminó antes del destino: ya no es el viaje actual.
  const { viaje: anterior } = await crearViajeEnCurso();
  await vincular(invitado, anterior);
  await solicitar(invitado, anterior, 4);
  assert.equal(
    (await call('POST', `/conductor/viajes/${anterior.id}/finalizar`, { token: tokenPara(2) }))
      .status,
    200,
  );

  // Viaje actual, con el destino a punto de llegar.
  const { viaje: actual } = await crearViajeEnCurso({ vehiculoId: 7 });
  await vincular(invitado, actual);
  await solicitar(invitado, actual, 4);
  assert.equal(
    (
      await call('POST', `/conductor/viajes/${actual.id}/ubicacion`, {
        token: tokenPara(2),
        body: entre(PA003, PA004, 0.5),
      })
    ).status,
    201,
  );

  const r = await listar(invitado);
  assert.equal(r.body.meta.total, 1);
  assert.equal(r.body.data[0].tipo, 'parada_proxima');
  assert.equal(r.body.data[0].viaje_id, actual.id);
});
