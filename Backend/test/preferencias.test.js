const test = require('node:test');
const assert = require('node:assert/strict');

process.env.JWT_SECRET = 'secreto-de-pruebas';

const { createApp } = require('../src/app');
const { createDatabase } = require('../src/config/database');
const { createMigrator } = require('../src/database/migrator');
const { initModels } = require('../src/database/models');
const { tokenPara } = require('./auth-helpers');

let server, api, sequelize, models;
const reloj = new Date('2026-12-06T10:00:00Z');

test.before(async () => {
  sequelize = createDatabase(':memory:');
  await createMigrator(sequelize).up();
  models = initModels(sequelize);
  server = createApp({ models, ahora: () => reloj }).listen(0);
  await new Promise((r) => server.once('listening', r));
  api = `http://127.0.0.1:${server.address().port}/api/v1`;
});

test.after(async () => {
  server.close();
  await sequelize.close();
});

async function pedir(metodo, ruta, { body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(api + ruta, {
    method: metodo,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let datos = null;
  try {
    datos = await res.json();
  } catch {
    /* sin cuerpo */
  }
  return { status: res.status, body: datos, headers: res.headers };
}

let contador = 0;
async function crearCuenta({ rol = 'pasajero', tipoAcceso = 'registrado' } = {}) {
  contador += 1;
  return models.Usuario.create({
    rol,
    nombre_visible: `Persona ${contador}`,
    correo: `preferencias${contador}@example.com`,
    estado: 'habilitado',
    tipo_acceso: tipoAcceso,
  });
}

const preferencias = (usuario) => pedir('GET', '/preferencias', { token: tokenPara(usuario) });
const actualizar = (usuario, body) =>
  pedir('PATCH', '/preferencias', { token: tokenPara(usuario), body });
const restablecer = (usuario) =>
  pedir('POST', '/preferencias/restablecer', { token: tokenPara(usuario) });
const opciones = (usuario) => pedir('GET', '/preferencias/opciones', { token: tokenPara(usuario) });

test('ACC-06: las preferencias exigen una cuenta registrada', async () => {
  const sinSesion = await pedir('GET', '/preferencias');
  assert.equal(sinSesion.status, 401);
  assert.equal(sinSesion.body.error.code, 'NO_AUTENTICADO');

  const invitado = await crearCuenta({ tipoAcceso: 'invitado' });
  const comoInvitado = await preferencias(invitado);
  assert.equal(comoInvitado.status, 403);
  assert.equal(comoInvitado.body.error.code, 'CUENTA_INVITADA');

  // Las preferencias son de la cuenta, no de un rol: cualquier cuenta registrada las tiene.
  for (const rol of ['pasajero', 'conductor', 'administrador']) {
    const cuenta = await crearCuenta({ rol });
    const respuesta = await preferencias(cuenta);
    assert.equal(respuesta.status, 200, rol);
    assert.equal(respuesta.body.data.idioma, 'es', rol);
  }
});

test('ACC-06: parte con valores seguros por defecto', async () => {
  const usuario = await crearCuenta();

  const inicial = await preferencias(usuario);
  assert.equal(inicial.status, 200, JSON.stringify(inicial.body));
  assert.deepEqual(inicial.body.data, {
    idioma: 'es',
    tema: 'automatico',
    notificaciones: {
      avisos_parada: true,
      estado_viaje: true,
      cambios_servicio: true,
      novedades: false,
    },
    privacidad: { mostrar_actividad: false },
    actualizado_en: null,
  });

  // La privacidad parte en el valor más protector y las novedades no se envían solas.
  const fila = await models.PreferenciaUsuario.findByPk(usuario.id);
  assert.ok(fila);
  assert.equal(fila.privacidad_mostrar_actividad, 0);
  assert.equal(fila.notif_novedades, 0);

  // Leer dos veces no duplica la fila de la cuenta.
  await preferencias(usuario);
  assert.equal(await models.PreferenciaUsuario.count({ where: { usuario_id: usuario.id } }), 1);
});

test('ACC-06: publica las opciones soportadas con una explicación corta', async () => {
  const usuario = await crearCuenta();

  const disponibles = await opciones(usuario);
  assert.equal(disponibles.status, 200, JSON.stringify(disponibles.body));
  const { idiomas, temas, notificaciones, privacidad } = disponibles.body.data;

  assert.deepEqual(
    idiomas.map((i) => i.valor),
    ['es', 'en'],
  );
  assert.deepEqual(
    temas.map((t) => t.valor),
    ['claro', 'oscuro', 'automatico'],
  );
  assert.deepEqual(
    notificaciones.map((n) => n.tipo),
    ['avisos_parada', 'estado_viaje', 'cambios_servicio', 'novedades'],
  );
  assert.deepEqual(
    privacidad.map((p) => p.clave),
    ['mostrar_actividad'],
  );

  for (const tema of temas) {
    assert.ok(tema.nombre);
    assert.ok(tema.descripcion.length > 0);
  }
  for (const tipo of notificaciones) {
    assert.ok(tipo.nombre);
    assert.ok(tipo.descripcion.length > 0);
    assert.equal(typeof tipo.predeterminado, 'boolean');
  }
  for (const opcion of privacidad) {
    assert.ok(opcion.nombre);
    assert.ok(opcion.descripcion.length > 0);
    assert.equal(opcion.predeterminado, false);
  }

  // Los valores publicados como predeterminados son los que entrega la cuenta nueva.
  const inicial = await preferencias(usuario);
  for (const tipo of notificaciones) {
    assert.equal(inicial.body.data.notificaciones[tipo.tipo], tipo.predeterminado);
  }
  for (const opcion of privacidad) {
    assert.equal(inicial.body.data.privacidad[opcion.clave], opcion.predeterminado);
  }

  // Todas las opciones de la lista se pueden guardar.
  for (const valor of idiomas.map((i) => i.valor)) {
    const r = await actualizar(usuario, { idioma: valor });
    assert.equal(r.status, 200, valor);
    assert.equal(r.body.data.idioma, valor);
  }
  for (const valor of temas.map((t) => t.valor)) {
    const r = await actualizar(usuario, { tema: valor });
    assert.equal(r.status, 200, valor);
    assert.equal(r.body.data.tema, valor);
  }
});

test('ACC-06: guarda los cambios parciales y los conserva entre consultas', async () => {
  const usuario = await crearCuenta();

  const cambio = await actualizar(usuario, {
    tema: 'oscuro',
    notificaciones: { novedades: true },
    privacidad: { mostrar_actividad: true },
  });
  assert.equal(cambio.status, 200, JSON.stringify(cambio.body));
  assert.equal(cambio.body.data.idioma, 'es');
  assert.equal(cambio.body.data.tema, 'oscuro');
  assert.equal(cambio.body.data.notificaciones.novedades, true);
  // Lo que no se envió conserva su valor.
  assert.equal(cambio.body.data.notificaciones.avisos_parada, true);
  assert.equal(cambio.body.data.privacidad.mostrar_actividad, true);
  assert.equal(cambio.body.data.actualizado_en, reloj.toISOString());

  // Un segundo cambio parcial no revierte los anteriores.
  const segundo = await actualizar(usuario, { idioma: 'en' });
  assert.equal(segundo.status, 200, JSON.stringify(segundo.body));
  assert.equal(segundo.body.data.idioma, 'en');
  assert.equal(segundo.body.data.tema, 'oscuro');
  assert.equal(segundo.body.data.privacidad.mostrar_actividad, true);

  const guardado = await preferencias(usuario);
  assert.equal(guardado.status, 200);
  assert.equal(guardado.body.data.idioma, 'en');
  assert.equal(guardado.body.data.tema, 'oscuro');
  assert.equal(guardado.body.data.notificaciones.novedades, true);

  const fila = await models.PreferenciaUsuario.findByPk(usuario.id);
  assert.equal(fila.idioma, 'en');
  assert.equal(fila.tema, 'oscuro');
  assert.equal(fila.notif_novedades, 1);
  assert.equal(fila.privacidad_mostrar_actividad, 1);
  assert.equal(fila.actualizado_en, reloj.toISOString());
});

test('ACC-06: rechaza valores no soportados sin guardar nada', async () => {
  const usuario = await crearCuenta();
  const antes = (await preferencias(usuario)).body.data;

  const casos = [
    [{ idioma: 'fr' }, 'body.idioma'],
    [{ idioma: 5 }, 'body.idioma'],
    [{ tema: 'azul' }, 'body.tema'],
    [{ notificaciones: { avisos_parada: 'si' } }, 'body.notificaciones.avisos_parada'],
    [{ notificaciones: { otra: true } }, 'body.notificaciones'],
    [{ privacidad: { mostrar_actividad: 1 } }, 'body.privacidad.mostrar_actividad'],
    [{ privacidad: { otra: true } }, 'body.privacidad'],
    [{ desconocida: true }, 'body'],
    [{}, 'body'],
    [{ notificaciones: {} }, 'body'],
    [{ privacidad: {} }, 'body'],
    [{ notificaciones: null }, 'body.notificaciones'],
  ];

  for (const [body, campo] of casos) {
    const r = await actualizar(usuario, body);
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.equal(r.body.error.code, 'VALIDACION', JSON.stringify(body));
    assert.ok(
      r.body.error.details.some((d) => d.campo === campo),
      `${JSON.stringify(body)} -> ${JSON.stringify(r.body.error.details)}`,
    );
  }

  // Ningún intento inválido cambió la fila.
  const despues = (await preferencias(usuario)).body.data;
  assert.deepEqual(despues, antes);
});

test('ACC-06: restablece los valores seguros por defecto', async () => {
  const usuario = await crearCuenta();
  await actualizar(usuario, {
    idioma: 'en',
    tema: 'oscuro',
    notificaciones: { avisos_parada: false, novedades: true },
    privacidad: { mostrar_actividad: true },
  });

  const restablecido = await restablecer(usuario);
  assert.equal(restablecido.status, 200, JSON.stringify(restablecido.body));
  assert.equal(restablecido.body.data.idioma, 'es');
  assert.equal(restablecido.body.data.tema, 'automatico');
  assert.equal(restablecido.body.data.notificaciones.avisos_parada, true);
  assert.equal(restablecido.body.data.notificaciones.novedades, false);
  assert.equal(restablecido.body.data.privacidad.mostrar_actividad, false);
  assert.equal(restablecido.body.data.actualizado_en, reloj.toISOString());

  const guardado = await preferencias(usuario);
  assert.deepEqual(guardado.body.data, restablecido.body.data);
});

test('ACC-06: las preferencias de una cuenta no afectan a otra', async () => {
  const uno = await crearCuenta();
  const dos = await crearCuenta();

  await actualizar(uno, {
    tema: 'claro',
    notificaciones: { novedades: true },
    privacidad: { mostrar_actividad: true },
  });

  const otro = await preferencias(dos);
  assert.equal(otro.status, 200);
  assert.equal(otro.body.data.tema, 'automatico');
  assert.equal(otro.body.data.notificaciones.novedades, false);
  assert.equal(otro.body.data.privacidad.mostrar_actividad, false);
  assert.equal(otro.body.data.actualizado_en, null);
});
