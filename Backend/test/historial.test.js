const test = require('node:test');
const assert = require('node:assert/strict');

process.env.JWT_SECRET = 'secreto-de-pruebas';

const { createApp } = require('../src/app');
const { createDatabase } = require('../src/config/database');
const { createMigrator } = require('../src/database/migrator');
const { initModels } = require('../src/database/models');
const { cargarDatosEjemplo } = require('../src/database/seeders/datos-ejemplo');
const { tokenPara } = require('./auth-helpers');

let server, api, sequelize, models;
let contador = 0;
const reloj = new Date('2026-12-06T10:00:00Z');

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

async function pedir(metodo, ruta, { token } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(api + ruta, { method: metodo, headers });
  return { status: res.status, body: await res.json() };
}

async function crearPasajero({ tipoAcceso = 'registrado' } = {}) {
  contador += 1;
  return models.Usuario.create({
    rol: 'pasajero',
    nombre_visible: `Pasajera de prueba ${contador}`,
    tipo_acceso: tipoAcceso,
  });
}

/** Un turno y viaje finalizados; cada viaje usa su propio turno para no chocar con índices. */
async function crearViaje({ recorridoId = 1, vehiculo = 1, estado = 'finalizado' } = {}) {
  const turno = await models.Turno.create({
    conductor_id: 2,
    vehiculo_id: vehiculo,
    estado: 'finalizado',
    inicio_planificado: '2026-12-01T08:00:00.000Z',
    termino_planificado: '2026-12-01T12:00:00.000Z',
  });
  return models.Viaje.create({
    turno_id: turno.id,
    recorrido_id: recorridoId,
    orden_en_turno: 1,
    estado,
    inicio_planificado: '2026-12-01T08:00:00.000Z',
    termino_planificado: '2026-12-01T10:00:00.000Z',
  });
}

const idDe = (usuario) => (typeof usuario === 'number' ? usuario : usuario.id);

function vincular({ pasajero, viaje, creadaEn, terminadaEn = null, motivo = null }) {
  return models.Vinculacion.create({
    pasajero_id: idDe(pasajero),
    viaje_id: viaje.id,
    creada_en: creadaEn,
    terminada_en: terminadaEn,
    motivo_termino: motivo,
  });
}

function solicitar({
  pasajero,
  viaje,
  paraderoId,
  estado = 'cerrada',
  motivo = 'paradero_superado',
  creadaEn,
  cerradaEn = null,
}) {
  return models.SolicitudParada.create({
    viaje_id: viaje.id,
    pasajero_id: idDe(pasajero),
    paradero_id: paraderoId,
    estado,
    motivo_cierre: motivo,
    creada_en: creadaEn,
    cerrada_en: cerradaEn,
  });
}

test('ACC-07: lista los viajes del más reciente al más antiguo con línea, recorrido, parada y estado', async () => {
  const pasajera = await crearPasajero();
  const token = tokenPara(pasajera);

  const antiguo = await crearViaje({ recorridoId: 1 }); // línea 103
  const sinSolicitud = await crearViaje({ recorridoId: 1 });
  const reciente = await crearViaje({ recorridoId: 3 }); // línea 107

  await vincular({
    pasajero: pasajera,
    viaje: antiguo,
    creadaEn: '2026-11-28T09:00:00.000Z',
    terminadaEn: '2026-11-28T10:00:00.000Z',
    motivo: 'desvinculado',
  });
  await solicitar({
    pasajero: pasajera,
    viaje: antiguo,
    paraderoId: 4, // PA-004, orden 3 en el recorrido 1
    creadaEn: '2026-11-28T09:10:00.000Z',
    cerradaEn: '2026-11-28T09:20:00.000Z',
  });

  await vincular({
    pasajero: pasajera,
    viaje: sinSolicitud,
    creadaEn: '2026-12-01T09:00:00.000Z',
    terminadaEn: '2026-12-01T10:00:00.000Z',
    motivo: 'viaje_finalizado',
  });

  await vincular({
    pasajero: pasajera,
    viaje: reciente,
    creadaEn: '2026-12-02T09:00:00.000Z',
    terminadaEn: '2026-12-02T10:00:00.000Z',
    motivo: 'viaje_finalizado',
  });
  await solicitar({
    pasajero: pasajera,
    viaje: reciente,
    paraderoId: 4, // PA-004, orden 4 en el recorrido 3
    motivo: 'viaje_finalizado',
    creadaEn: '2026-12-02T09:10:00.000Z',
    cerradaEn: '2026-12-02T09:50:00.000Z',
  });

  const r = await pedir('GET', '/historial', { token });
  assert.equal(r.status, 200);
  assert.deepEqual(
    r.body.data.map((registro) => registro.fecha.slice(0, 10)),
    ['2026-12-02', '2026-12-01', '2026-11-28'],
  );
  assert.equal(r.body.meta.total, 3);

  const nuevo = r.body.data[0];
  assert.equal(nuevo.linea.codigo, '107');
  assert.equal(nuevo.recorrido.sentido, 'ida');
  assert.equal(nuevo.paradero_solicitado.codigo, 'PA-004');
  assert.equal(nuevo.paradero_solicitado.orden, 4);
  assert.equal(nuevo.solicitud.estado, 'cerrada');
  assert.equal(nuevo.solicitud.motivo_cierre, 'viaje_finalizado');
  assert.match(nuevo.solicitud.motivo_cierre_texto, /finalizó/);
  assert.equal(nuevo.total_solicitudes, 1);
  assert.equal('bajada' in nuevo, false);

  const sin = r.body.data[1];
  assert.equal(sin.solicitud, null);
  assert.equal(sin.paradero_solicitado, null);
  assert.equal(sin.total_solicitudes, 0);

  const viejo = r.body.data[2];
  assert.equal(viejo.linea.codigo, '103');
  assert.equal(viejo.solicitud.paradero.nombre, 'Hospital Regional');
  assert.equal(viejo.solicitud.paradero.orden, 3);
  assert.equal(viejo.solicitud.motivo_cierre, 'paradero_superado');
  assert.match(viejo.solicitud.motivo_cierre_texto, /superó tu paradero/);
  assert.match(viejo.solicitud.nota, /no confirma/);
  assert.match(viejo.aclaracion, /no confirma/);
});

test('ACC-07: solo muestra la actividad de la cuenta autenticada', async () => {
  const pasajera = await crearPasajero();
  const otra = await crearPasajero();

  const viajePropio = await crearViaje();
  const propio = await vincular({
    pasajero: pasajera,
    viaje: viajePropio,
    creadaEn: '2026-12-03T09:00:00.000Z',
    terminadaEn: '2026-12-03T10:00:00.000Z',
    motivo: 'desvinculado',
  });

  const viajeAjeno = await crearViaje();
  const ajeno = await vincular({
    pasajero: otra,
    viaje: viajeAjeno,
    creadaEn: '2026-12-04T09:00:00.000Z',
    terminadaEn: '2026-12-04T10:00:00.000Z',
    motivo: 'desvinculado',
  });
  await solicitar({
    pasajero: otra,
    viaje: viajeAjeno,
    paraderoId: 4,
    creadaEn: '2026-12-04T09:10:00.000Z',
    cerradaEn: '2026-12-04T09:20:00.000Z',
  });

  const token = tokenPara(pasajera);
  const lista = await pedir('GET', '/historial', { token });
  assert.equal(lista.status, 200);
  assert.equal(lista.body.data.length, 1);
  assert.equal(lista.body.data[0].id, propio.id);
  assert.equal(lista.body.data[0].solicitud, null);

  const ajenoDetalle = await pedir('GET', `/historial/${ajeno.id}`, { token });
  assert.equal(ajenoDetalle.status, 404);

  const invitada = await crearPasajero({ tipoAcceso: 'invitado' });
  const invitado = await pedir('GET', '/historial', { token: tokenPara(invitada) });
  assert.equal(invitado.status, 403);
  assert.equal(invitado.body.error.code, 'CUENTA_INVITADA');

  assert.equal((await pedir('GET', '/historial')).status, 401);
  assert.equal((await pedir('GET', '/historial', { token: tokenPara(2) })).status, 403); // conductor
});

test('ACC-07: filtra por fecha y por línea', async () => {
  const pasajera = await crearPasajero();
  const token = tokenPara(pasajera);

  const viajes = [
    { recorridoId: 1, fecha: '2026-12-01T09:00:00.000Z' }, // línea 103
    { recorridoId: 3, fecha: '2026-12-02T09:00:00.000Z' }, // línea 107
    { recorridoId: 1, fecha: '2026-12-02T11:00:00.000Z' }, // línea 103
  ];
  for (const { recorridoId, fecha } of viajes) {
    const viaje = await crearViaje({ recorridoId });
    await vincular({
      pasajero: pasajera,
      viaje,
      creadaEn: fecha,
      terminadaEn: new Date(new Date(fecha).getTime() + 3600_000).toISOString(),
      motivo: 'desvinculado',
    });
  }

  const porFecha = await pedir('GET', '/historial?fecha=2026-12-02', { token });
  assert.equal(porFecha.status, 200);
  assert.equal(porFecha.body.data.length, 2);
  assert.deepEqual(
    porFecha.body.data.map((r) => r.linea.codigo),
    ['103', '107'],
  );

  const porLinea = await pedir('GET', '/historial?linea_id=2', { token });
  assert.equal(porLinea.status, 200);
  assert.equal(porLinea.body.data.length, 1);
  assert.equal(porLinea.body.data[0].linea.codigo, '107');

  const ambas = await pedir('GET', '/historial?fecha=2026-12-02&linea_id=1', { token });
  assert.equal(ambas.body.data.length, 1);
  assert.equal(ambas.body.data[0].linea.codigo, '103');

  const vacio = await pedir('GET', '/historial?fecha=2025-01-01', { token });
  assert.equal(vacio.body.data.length, 0);

  // Un filtro vacío se ignora (el frontend puede enviarlo al limpiar el formulario).
  const sinFiltro = await pedir('GET', '/historial?fecha=&linea_id=', { token });
  assert.equal(sinFiltro.body.data.length, 3);

  assert.equal((await pedir('GET', '/historial?fecha=2026-02-30', { token })).status, 400);
  assert.equal((await pedir('GET', '/historial?linea_id=abc', { token })).status, 400);
});

test('ACC-07: el detalle incluye el viaje, el vehículo y todas las solicitudes', async () => {
  const pasajera = await crearPasajero();
  const viaje = await crearViaje();
  const vinculacion = await vincular({
    pasajero: pasajera,
    viaje,
    creadaEn: '2026-12-01T09:00:00.000Z',
    terminadaEn: '2026-12-01T11:00:00.000Z',
    motivo: 'desvinculado',
  });
  await solicitar({
    pasajero: pasajera,
    viaje,
    paraderoId: 4,
    creadaEn: '2026-12-01T09:10:00.000Z',
    cerradaEn: '2026-12-01T09:20:00.000Z',
  });
  await solicitar({
    pasajero: pasajera,
    viaje,
    paraderoId: 7,
    motivo: 'pasajero_desvinculado',
    creadaEn: '2026-12-01T10:00:00.000Z',
    cerradaEn: '2026-12-01T11:00:00.000Z',
  });

  const r = await pedir('GET', `/historial/${vinculacion.id}`, { token: tokenPara(pasajera) });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.id, vinculacion.id);
  assert.equal(r.body.data.solicitudes.length, 2);
  assert.deepEqual(
    r.body.data.solicitudes.map((s) => s.paradero.codigo),
    ['PA-007', 'PA-004'],
  );
  assert.equal(r.body.data.solicitud.id, r.body.data.solicitudes[0].id);
  assert.equal(r.body.data.paradero_solicitado.codigo, 'PA-007');
  assert.equal(r.body.data.solicitudes[0].motivo_cierre, 'pasajero_desvinculado');
  assert.match(r.body.data.solicitudes[0].motivo_cierre_texto, /desvinculaste/);
  assert.equal(r.body.data.viaje.id, viaje.id);
  assert.equal(r.body.data.viaje.estado, 'finalizado');
  assert.equal(r.body.data.vehiculo.identificador, 'BUS-01');
  assert.match(r.body.data.vinculacion.motivo_termino_texto, /desvinculaste/);
  assert.equal(r.body.data.vinculacion.activa, false);

  assert.equal(
    (await pedir('GET', '/historial/999999', { token: tokenPara(pasajera) })).status,
    404,
  );
});

test('ACC-07: desactivar la línea o el paradero no elimina el registro anterior', async () => {
  const pasajera = await crearPasajero();
  const linea = await models.Linea.create({
    codigo: '900',
    nombre: 'Línea que se desactiva',
    color: '#123456',
    estado_servicio: 'activa',
  });
  const recorrido = await models.Recorrido.create({
    linea_id: linea.id,
    sentido: 'ida',
    dias_funcionamiento: 'Lunes a domingo',
    horarios: '08:00 - 20:00',
  });
  const paradero = await models.Paradero.create({
    codigo: 'PX-900',
    nombre: 'Paradero que se desactiva',
    latitud: -23.63,
    longitud: -70.4,
  });
  await models.RecorridoParadero.create({
    recorrido_id: recorrido.id,
    paradero_id: paradero.id,
    orden: 1,
  });

  const viaje = await crearViaje({ recorridoId: recorrido.id });
  await vincular({
    pasajero: pasajera,
    viaje,
    creadaEn: '2026-12-05T09:00:00.000Z',
    terminadaEn: '2026-12-05T10:00:00.000Z',
    motivo: 'desvinculado',
  });
  await solicitar({
    pasajero: pasajera,
    viaje,
    paraderoId: paradero.id,
    creadaEn: '2026-12-05T09:10:00.000Z',
    cerradaEn: '2026-12-05T09:20:00.000Z',
  });

  await modelosDesactivar(linea.id, paradero.id);

  const token = tokenPara(pasajera);
  const lista = await pedir('GET', '/historial', { token });
  assert.equal(lista.status, 200);
  assert.equal(lista.body.data.length, 1);
  assert.equal(lista.body.data[0].linea.estado_servicio, 'desactivada');
  assert.equal(lista.body.data[0].solicitud.paradero.activo, false);

  const detalle = await pedir('GET', `/historial/${lista.body.data[0].id}`, { token });
  assert.equal(detalle.status, 200);
  assert.equal(detalle.body.data.solicitud.paradero.nombre, 'Paradero que se desactiva');
});

async function modelosDesactivar(lineaId, paraderoId) {
  await models.Linea.update({ estado_servicio: 'desactivada' }, { where: { id: lineaId } });
  await models.Paradero.update({ activo: 0 }, { where: { id: paraderoId } });
}

test('ACC-07: una solicitud abierta se muestra como solicitud, no como bajada confirmada', async () => {
  const pasajera = await crearPasajero();
  const viaje = await crearViaje({ estado: 'en_curso' });
  await vincular({
    pasajero: pasajera,
    viaje,
    creadaEn: '2026-12-04T09:00:00.000Z',
  });
  await solicitar({
    pasajero: pasajera,
    viaje,
    paraderoId: 4,
    estado: 'enviada',
    motivo: null,
    creadaEn: '2026-12-04T09:05:00.000Z',
  });

  const r = await pedir('GET', '/historial', { token: tokenPara(pasajera) });
  assert.equal(r.status, 200);
  const registro = r.body.data[0];
  assert.equal(registro.solicitud.estado, 'enviada');
  assert.equal(registro.solicitud.motivo_cierre, null);
  assert.equal(registro.solicitud.motivo_cierre_texto, null);
  assert.match(registro.solicitud.estado_texto, /Solicitud enviada/);
  assert.match(registro.solicitud.nota, /no confirma/);
  assert.match(registro.aclaracion, /no confirma/);
  assert.equal(registro.vinculacion.activa, true);
  assert.equal('bajada' in registro, false);
  assert.equal('bajada_confirmada' in registro, false);
});
