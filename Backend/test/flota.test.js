const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');

const { createApp } = require('../src/app');
const { createDatabase } = require('../src/config/database');
const { createMigrator } = require('../src/database/migrator');
const { initModels } = require('../src/database/models');
const { cargarDatosEjemplo } = require('../src/database/seeders/datos-ejemplo');
const { tokenPara } = require('./auth-helpers');

const AHORA = new Date('2026-12-07T12:00:00.000Z');

let server, base, raiz, sequelize, models;

test.before(async () => {
  sequelize = createDatabase(':memory:');
  await createMigrator(sequelize).up();
  models = initModels(sequelize);
  await cargarDatosEjemplo(models);
  server = createApp({ models, ahora: () => AHORA }).listen(0);
  await new Promise((r) => server.once('listening', r));
  const url = `http://127.0.0.1:${server.address().port}/api/v1`;
  raiz = url;
  base = `${url}/admin/flota`;
});

test.after(async () => {
  server.close();
  await sequelize.close();
});

const call = async (method, path, { body, token } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token === null ? {} : { Authorization: `Bearer ${token ?? tokenPara(1)}` }),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
};

let siguiente = 100;
const nuevoConductor = (over = {}) => {
  siguiente += 1;
  return {
    nombre: 'Diego Cortés',
    identificador: `COND-${siguiente}`,
    correo: `conductor${siguiente}@voybus.cl`,
    telefono: `+56 9 ${String(10000000 + siguiente).slice(-8)}`,
    datos_contacto: 'Turno de mañana',
    password: 'Clave123!',
    ...over,
  };
};

const vehiculo = (over = {}) => {
  siguiente += 1;
  return {
    identificador: `BUS-${siguiente}`,
    patente: `VB${siguiente}-${siguiente}`,
    capacidad: 45,
    ...over,
  };
};

/** Crea un conductor por la API y devuelve su respuesta. */
const crearConductor = async (over) => call('POST', '/conductores', { body: nuevoConductor(over) });

/** Crea un vehículo por la API y devuelve su respuesta. */
const crearVehiculo = async (over) => call('POST', '/vehiculos', { body: vehiculo(over) });

const iniciarSesion = async (correo, password) => {
  const res = await fetch(`${raiz}/auth/iniciar-sesion`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ correo, password }),
  });
  return { status: res.status, body: await res.json() };
};

test('ADM-02: las rutas exigen un JWT de administrador', async () => {
  const sinToken = await call('GET', '/conductores', { token: null });
  assert.equal(sinToken.status, 401);
  assert.equal(sinToken.body.error.code, 'NO_AUTENTICADO');

  for (const usuario of [2, 5]) {
    const r = await call('GET', '/vehiculos', { token: tokenPara(usuario) });
    assert.equal(r.status, 403);
    assert.equal(r.body.error.code, 'SIN_PERMISO');
  }
});

test('ADM-02: lista conductores, incluidos los deshabilitados, con filtros', async () => {
  const todos = await call('GET', '/conductores');
  assert.equal(todos.status, 200);
  assert.equal(todos.body.meta.total, 3);
  assert.deepEqual(todos.body.data.map((c) => c.identificador).sort(), [
    'COND-001',
    'COND-002',
    'COND-003',
  ]);

  const deshabilitados = await call('GET', '/conductores?estado=deshabilitado');
  assert.equal(deshabilitados.body.meta.total, 1);
  assert.equal(deshabilitados.body.data[0].nombre, 'Luis Pérez');

  const buscado = await call('GET', '/conductores?q=COND-002');
  assert.equal(buscado.body.meta.total, 1);
  assert.equal(buscado.body.data[0].nombre, 'María Soto');

  const invalido = await call('GET', '/conductores?estado=activo');
  assert.equal(invalido.status, 400);
});

test('ADM-02: registra un conductor con contraseña inicial y datos de contacto', async () => {
  const datos = nuevoConductor();
  const { status, body } = await call('POST', '/conductores', { body: datos });

  assert.equal(status, 201);
  assert.equal(body.data.nombre, datos.nombre);
  assert.equal(body.data.identificador, datos.identificador.toUpperCase());
  assert.equal(body.data.correo, datos.correo);
  assert.equal(body.data.telefono, datos.telefono.replace(/\D/g, ''));
  assert.equal(body.data.estado, 'habilitado');
  assert.equal(body.data.habilitado, true);
  assert.equal(body.data.password, undefined);
  assert.equal(body.data.password_hash, undefined);

  const guardado = await models.Usuario.findByPk(body.data.id);
  assert.equal(guardado.rol, 'conductor');
  assert.ok(await bcrypt.compare(datos.password, guardado.password_hash));

  const sesion = await iniciarSesion(datos.correo, datos.password);
  assert.equal(sesion.status, 200);
  assert.equal(sesion.body.data.usuario.rol, 'conductor');

  const detalle = await call('GET', `/conductores/${body.data.id}`);
  assert.equal(detalle.status, 200);
  assert.equal(detalle.body.data.identificador, body.data.identificador);
});

test('ADM-02: el conductor puede crearse sin correo si deja un teléfono', async () => {
  const datos = nuevoConductor({ correo: '' });
  const { status, body } = await call('POST', '/conductores', { body: datos });
  assert.equal(status, 201);
  assert.equal(body.data.correo, null);
  assert.equal(body.data.telefono, datos.telefono.replace(/\D/g, ''));
});

test('ADM-02: no se repiten identificadores de conductor (sin distinguir mayúsculas)', async () => {
  const primero = await crearConductor();
  assert.equal(primero.status, 201);

  const repetido = await crearConductor({
    identificador: primero.body.data.identificador.toLowerCase(),
  });
  assert.equal(repetido.status, 409);
  assert.match(repetido.body.error.message, /identificador/i);
});

test('ADM-02: no se repiten correo ni teléfono entre cuentas', async () => {
  const primero = await crearConductor();
  assert.equal(primero.status, 201);

  const mismoCorreo = await crearConductor({
    correo: primero.body.data.correo.toUpperCase(),
  });
  assert.equal(mismoCorreo.status, 409);
  assert.equal(mismoCorreo.body.error.code, 'CUENTA_DUPLICADA');
  assert.ok(mismoCorreo.body.error.details.some((d) => d.campo === 'body.correo'));

  const mismoTelefono = await crearConductor({
    telefono: primero.body.data.telefono,
  });
  assert.equal(mismoTelefono.status, 409);
  assert.ok(mismoTelefono.body.error.details.some((d) => d.campo === 'body.telefono'));
});

test('ADM-02: valida los datos del conductor y su contraseña', async () => {
  const sinContacto = await crearConductor({ correo: '', telefono: '' });
  assert.equal(sinContacto.status, 400);
  assert.ok(sinContacto.body.error.details.some((d) => d.campo === 'body.correo'));

  const claveDebil = await crearConductor({ password: 'corta' });
  assert.equal(claveDebil.status, 400);
  assert.ok(claveDebil.body.error.details.some((d) => d.campo === 'body.password'));

  const identificadorInvalido = await crearConductor({ identificador: 'COND 100' });
  assert.equal(identificadorInvalido.status, 400);

  const correoInvalido = await crearConductor({ correo: 'no-es-un-correo' });
  assert.equal(correoInvalido.status, 400);
});

test('ADM-02: edita un conductor sin tocar su contraseña ni su estado', async () => {
  const creado = await crearConductor();
  const id = creado.body.data.id;

  const editado = await call('PUT', `/conductores/${id}`, {
    body: { nombre: 'Nombre Nuevo', datos_contacto: 'Solo turnos de tarde' },
  });
  assert.equal(editado.status, 200);
  assert.equal(editado.body.data.nombre, 'Nombre Nuevo');
  assert.equal(editado.body.data.datos_contacto, 'Solo turnos de tarde');
  assert.equal(editado.body.data.estado, 'habilitado');

  const sinCambios = await call('PUT', `/conductores/${id}`, { body: {} });
  assert.equal(sinCambios.status, 400);

  const identificadorOcupado = await call('PUT', `/conductores/${id}`, {
    body: { identificador: 'COND-001' },
  });
  assert.equal(identificadorOcupado.status, 409);

  const correoOcupado = await call('PUT', `/conductores/${id}`, {
    body: { correo: 'carlos.rojas@voybus.cl' },
  });
  assert.equal(correoOcupado.status, 409);
  assert.equal(correoOcupado.body.error.code, 'CUENTA_DUPLICADA');

  const inexistente = await call('PUT', '/conductores/9999', { body: { nombre: 'Nadie' } });
  assert.equal(inexistente.status, 404);
  assert.equal((await call('GET', '/conductores/9999')).status, 404);
});

test('ADM-02: habilitar y deshabilitar un conductor controla su acceso', async () => {
  const datos = nuevoConductor();
  const creado = await call('POST', '/conductores', { body: datos });
  assert.equal(creado.status, 201);
  const id = creado.body.data.id;

  const deshabilitado = await call('PUT', `/conductores/${id}/habilitacion`, {
    body: { habilitado: false },
  });
  assert.equal(deshabilitado.status, 200);
  assert.equal(deshabilitado.body.data.estado, 'deshabilitado');
  assert.equal(deshabilitado.body.data.habilitado, false);

  const acceso = await iniciarSesion(datos.correo, datos.password);
  assert.equal(acceso.status, 403);
  assert.equal(acceso.body.error.code, 'CUENTA_DESHABILITADA');

  const habilitado = await call('PUT', `/conductores/${id}/habilitacion`, {
    body: { habilitado: true },
  });
  assert.equal(habilitado.status, 200);
  assert.equal(habilitado.body.data.estado, 'habilitado');
  assert.equal((await iniciarSesion(datos.correo, datos.password)).status, 200);

  const cuerpoInvalido = await call('PUT', `/conductores/${id}/habilitacion`, {
    body: { habilitado: 'sí' },
  });
  assert.equal(cuerpoInvalido.status, 400);

  // Solo se administran cuentas de conductor.
  const noConductor = await call('PUT', '/conductores/1/habilitacion', {
    body: { habilitado: false },
  });
  assert.equal(noConductor.status, 404);
});

test('ADM-02: lista vehículos con su estado operativo y filtros', async () => {
  const todos = await call('GET', '/vehiculos');
  assert.equal(todos.status, 200);
  assert.equal(todos.body.meta.total, 10);
  assert.equal(todos.body.data[0].identificador, 'BUS-01');
  assert.equal(todos.body.data[0].asignable, true);

  const mantenimiento = await call('GET', '/vehiculos?estado_operativo=en_mantenimiento');
  assert.equal(mantenimiento.body.meta.total, 1);
  assert.equal(mantenimiento.body.data[0].identificador, 'BUS-09');
  assert.equal(mantenimiento.body.data[0].asignable, false);

  const buscado = await call('GET', '/vehiculos?q=VB19-29');
  assert.equal(buscado.body.meta.total, 1);
  assert.equal(buscado.body.data[0].identificador, 'BUS-10');

  const habilitados = await call('GET', '/vehiculos?habilitado=false');
  assert.equal(habilitados.body.meta.total, 0);

  const invalido = await call('GET', '/vehiculos?habilitado=quizá');
  assert.equal(invalido.status, 400);
});

test('ADM-02: registra un vehículo y evita identificadores o patentes duplicadas', async () => {
  const datos = vehiculo();
  const creado = await call('POST', '/vehiculos', { body: datos });

  assert.equal(creado.status, 201);
  assert.equal(creado.body.data.identificador, datos.identificador.toUpperCase());
  assert.equal(creado.body.data.patente, datos.patente.toUpperCase());
  assert.equal(creado.body.data.capacidad, 45);
  assert.equal(creado.body.data.estado_operativo, 'operativo');
  assert.equal(creado.body.data.habilitado, true);
  assert.equal(creado.body.data.asignable, true);
  assert.deepEqual(creado.body.data.historial_estados, []);
  assert.deepEqual(creado.body.data.incidencias, []);

  const mismoIdentificador = await crearVehiculo({
    identificador: datos.identificador.toLowerCase(),
  });
  assert.equal(mismoIdentificador.status, 409);
  assert.match(mismoIdentificador.body.error.message, /identificador/i);

  const mismaPatente = await crearVehiculo({ patente: datos.patente.toLowerCase() });
  assert.equal(mismaPatente.status, 409);
  assert.match(mismaPatente.body.error.message, /patente/i);

  const capacidadInvalida = await crearVehiculo({ capacidad: 0 });
  assert.equal(capacidadInvalida.status, 400);
  const patenteCorta = await crearVehiculo({ patente: 'VB' });
  assert.equal(patenteCorta.status, 400);
});

test('ADM-02: edita los datos del vehículo sin cambiar su estado operativo', async () => {
  const creado = await crearVehiculo();
  const id = creado.body.data.id;

  const editado = await call('PUT', `/vehiculos/${id}`, {
    body: { capacidad: 60, patente: 'VB99-99', estado_operativo: 'en_mantenimiento' },
  });
  assert.equal(editado.status, 200);
  assert.equal(editado.body.data.capacidad, 60);
  assert.equal(editado.body.data.patente, 'VB99-99');
  // El estado solo cambia por su ruta propia, para que quede en el historial.
  assert.equal(editado.body.data.estado_operativo, 'operativo');

  const sinCambios = await call('PUT', `/vehiculos/${id}`, { body: {} });
  assert.equal(sinCambios.status, 400);

  const patenteOcupada = await call('PUT', `/vehiculos/${id}`, { body: { patente: 'VB10-20' } });
  assert.equal(patenteOcupada.status, 409);

  assert.equal((await call('PUT', '/vehiculos/9999', { body: { capacidad: 10 } })).status, 404);
  assert.equal((await call('GET', '/vehiculos/9999')).status, 404);
});

test('ADM-02: cada cambio de estado conserva fecha, responsable y motivo', async () => {
  const cambio = await call('PUT', '/vehiculos/1/estado', {
    body: { estado_operativo: 'en_mantenimiento', motivo: 'Falla de frenos' },
  });
  assert.equal(cambio.status, 200);
  assert.equal(cambio.body.data.estado_operativo, 'en_mantenimiento');
  assert.equal(cambio.body.data.asignable, false);

  const registro = cambio.body.data.historial_estados[0];
  assert.equal(registro.estado_anterior, 'operativo');
  assert.equal(registro.estado_nuevo, 'en_mantenimiento');
  assert.equal(registro.motivo, 'Falla de frenos');
  assert.equal(registro.fecha, AHORA.toISOString());
  assert.equal(registro.responsable_id, 1);
  assert.equal(registro.responsable_nombre, 'Admin VoyBus');

  // El historial también queda disponible en la consulta que ya usa el administrador.
  const historial = await fetch(`${raiz}/admin/vehiculos/1/historial`, {
    headers: { Authorization: `Bearer ${tokenPara(1)}` },
  });
  assert.equal(historial.status, 200);
  assert.equal((await historial.json()).data[0].motivo, 'Falla de frenos');

  const mismoEstado = await call('PUT', '/vehiculos/1/estado', {
    body: { estado_operativo: 'en_mantenimiento', motivo: 'Otra razón' },
  });
  assert.equal(mismoEstado.status, 409);

  const sinMotivo = await call('PUT', '/vehiculos/1/estado', {
    body: { estado_operativo: 'operativo' },
  });
  assert.equal(sinMotivo.status, 400);
  assert.ok(sinMotivo.body.error.details.some((d) => d.campo === 'body.motivo'));

  const estadoInvalido = await call('PUT', '/vehiculos/1/estado', {
    body: { estado_operativo: 'averiado', motivo: 'No aplica' },
  });
  assert.equal(estadoInvalido.status, 400);

  assert.equal(
    (
      await call('PUT', '/vehiculos/9999/estado', {
        body: { estado_operativo: 'operativo', motivo: 'No existe' },
      })
    ).status,
    404,
  );
});

test('ADM-02: el detalle del vehículo reúne las incidencias de los conductores', async () => {
  await models.Incidencia.create({
    conductor_id: 2,
    vehiculo_id: 2,
    turno_id: null,
    tipo: 'vehiculo',
    descripcion: 'El limpiaparabrisas no funciona',
    fecha: AHORA.toISOString(),
  });

  const detalle = await call('GET', '/vehiculos/2');
  assert.equal(detalle.status, 200);
  assert.equal(detalle.body.data.identificador, 'BUS-02');
  assert.equal(detalle.body.data.total_incidencias, 1);
  assert.equal(detalle.body.data.incidencias[0].descripcion, 'El limpiaparabrisas no funciona');
  assert.equal(detalle.body.data.incidencias[0].conductor_nombre, 'Carlos Rojas');
  assert.equal(detalle.body.data.incidencias[0].vehiculo_identificador, 'BUS-02');
});

test('ADM-02: habilitar y deshabilitar un vehículo lo saca o lo devuelve a las asignaciones', async () => {
  const creado = await crearVehiculo();
  const id = creado.body.data.id;

  const deshabilitado = await call('PUT', `/vehiculos/${id}/habilitacion`, {
    body: { habilitado: false },
  });
  assert.equal(deshabilitado.status, 200);
  assert.equal(deshabilitado.body.data.habilitado, false);
  assert.equal(deshabilitado.body.data.asignable, false);

  const filtrados = await call('GET', '/vehiculos?habilitado=false');
  assert.equal(filtrados.body.meta.total, 1);
  assert.equal(filtrados.body.data[0].id, id);

  const habilitado = await call('PUT', `/vehiculos/${id}/habilitacion`, {
    body: { habilitado: true },
  });
  assert.equal(habilitado.status, 200);
  assert.equal(habilitado.body.data.habilitado, true);
  assert.equal(habilitado.body.data.asignable, true);

  const cuerpoInvalido = await call('PUT', `/vehiculos/${id}/habilitacion`, {
    body: { habilitado: 1 },
  });
  assert.equal(cuerpoInvalido.status, 400);

  assert.equal(
    (
      await call('PUT', '/vehiculos/9999/habilitacion', {
        body: { habilitado: false },
      })
    ).status,
    404,
  );
});

test('ADM-02: un conductor con un turno en curso no se deshabilita hasta que lo termine', async () => {
  const turno = await models.Turno.create({
    conductor_id: 2,
    vehiculo_id: 6,
    estado: 'en_curso',
    inicio_planificado: '2027-06-01T08:00:00.000Z',
    termino_planificado: '2027-06-01T16:00:00.000Z',
  });
  const r = await call('PUT', '/conductores/2/habilitacion', { body: { habilitado: false } });
  assert.equal(r.status, 409);
  assert.equal(r.body.error.code, 'TURNO_EN_CURSO');
  assert.equal((await models.Usuario.findByPk(2)).estado, 'habilitado');

  await turno.update({ estado: 'finalizado' });
  const despues = await call('PUT', '/conductores/2/habilitacion', { body: { habilitado: false } });
  assert.equal(despues.status, 200);
  await call('PUT', '/conductores/2/habilitacion', { body: { habilitado: true } });
});
