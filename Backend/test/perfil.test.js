const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');

process.env.BCRYPT_ROUNDS = '4';
process.env.JWT_SECRET = 'secreto-de-pruebas';
process.env.LOGIN_MAX_INTENTOS = '3';
process.env.LOGIN_VENTANA_MINUTOS = '15';
process.env.LOGIN_BLOQUEO_MINUTOS = '5';
process.env.REENVIO_ESPERA_SEGUNDOS = '60';
process.env.CODIGO_VERIFICACION_MINUTOS = '15';

const { createApp } = require('../src/app');
const { createDatabase } = require('../src/config/database');
const { createMigrator } = require('../src/database/migrator');
const { initModels } = require('../src/database/models');
const { cargarDatosEjemplo } = require('../src/database/seeders/datos-ejemplo');
const { tokenPara } = require('./auth-helpers');

let server, base, api, sequelize, models;
let reloj = new Date('2026-12-01T09:00:00Z');
const avanzar = (ms) => {
  reloj = new Date(reloj.getTime() + ms);
};

const PASSWORD = 'Clave123!';
const FOTO_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test.before(async () => {
  sequelize = createDatabase(':memory:');
  await createMigrator(sequelize).up();
  models = initModels(sequelize);
  await cargarDatosEjemplo(models);
  server = createApp({ models, ahora: () => reloj }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
  api = base;
});

test.after(async () => {
  server.close();
  await sequelize.close();
});

let contador = 0;
const correoUnico = () => `perfil${++contador}@example.com`;

async function crearPasajero({ alias = null, correo, conPassword = true } = {}) {
  return models.Usuario.create({
    rol: 'pasajero',
    nombre_visible: 'Pasajero de Prueba',
    alias,
    correo: correo ?? correoUnico(),
    password_hash: conPassword ? await bcrypt.hash(PASSWORD, 4) : null,
    estado: 'habilitado',
    tipo_acceso: 'registrado',
    correo_verificado: 1,
  });
}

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

const perfil = (usuario) => pedir('GET', '/perfil', { token: tokenPara(usuario) });
const actualizar = (usuario, body) =>
  pedir('PATCH', '/perfil', { token: tokenPara(usuario), body });
const solicitarCorreo = (usuario, correo) =>
  pedir('POST', '/perfil/correo', { token: tokenPara(usuario), body: { correo } });
const verificarCorreo = (usuario, codigo) =>
  pedir('POST', '/perfil/correo/verificar', { token: tokenPara(usuario), body: { codigo } });
const cancelarCorreo = (usuario) =>
  pedir('DELETE', '/perfil/correo/pendiente', { token: tokenPara(usuario) });

/** Un código de 6 dígitos distinto al verdadero. */
const codigoErroneo = (codigo) => (codigo === '000000' ? '111111' : '000000');

test('ACC-05: el perfil exige un pasajero registrado', async () => {
  const sinSesion = await pedir('GET', '/perfil');
  assert.equal(sinSesion.status, 401);
  assert.equal(sinSesion.body.error.code, 'NO_AUTENTICADO');

  // 2 = Carlos, conductor; 1 = administrador.
  const conductor = await perfil(2);
  assert.equal(conductor.status, 403);
  assert.equal(conductor.body.error.code, 'SIN_PERMISO');

  const invitado = await models.Usuario.create({
    rol: 'pasajero',
    nombre_visible: 'Invitado',
    estado: 'habilitado',
    tipo_acceso: 'invitado',
  });
  const comoInvitado = await perfil(invitado);
  assert.equal(comoInvitado.status, 403);
  assert.equal(comoInvitado.body.error.code, 'CUENTA_INVITADA');

  const ana = await perfil(5); // 5 = Ana, pasajera registrada
  assert.equal(ana.status, 200);
  assert.equal(ana.body.data.alias, 'ana');
  assert.equal(ana.body.data.correo, 'ana.pasajera@voybus.cl');
  assert.equal(ana.body.data.correo_verificado, true);
  assert.equal(ana.body.data.foto, null);
  assert.equal(ana.body.data.correo_pendiente, null);
});

test('ACC-05: cambia nombre, alias y foto; el alias se puede quitar', async () => {
  const usuario = await crearPasajero({ alias: 'inicial1' });

  const cambio = await actualizar(usuario, {
    nombre: '  Nombre Nuevo  ',
    alias: 'NuevoAlias1',
    foto: FOTO_PNG,
  });
  assert.equal(cambio.status, 200, JSON.stringify(cambio.body));
  assert.equal(cambio.body.data.nombre, 'Nombre Nuevo');
  assert.equal(cambio.body.data.alias, 'NuevoAlias1');
  assert.equal(cambio.body.data.foto, FOTO_PNG);

  const guardado = await perfil(usuario);
  assert.equal(guardado.body.data.nombre, 'Nombre Nuevo');
  assert.equal(guardado.body.data.alias, 'NuevoAlias1');
  assert.equal(guardado.body.data.foto, FOTO_PNG);

  const quitado = await actualizar(usuario, { alias: '', foto: '' });
  assert.equal(quitado.status, 200, JSON.stringify(quitado.body));
  assert.equal(quitado.body.data.alias, null);
  assert.equal(quitado.body.data.foto, null);

  const sinCambios = await actualizar(usuario, {});
  assert.equal(sinCambios.status, 400);
  assert.equal(sinCambios.body.error.code, 'VALIDACION');

  // El correo no se puede cambiar por PATCH: primero se verifica.
  const porPatch = await actualizar(usuario, { correo: 'otro@example.com' });
  assert.equal(porPatch.status, 400);
  assert.equal(porPatch.body.error.code, 'VALIDACION');
});

test('ACC-05: valida alias y foto antes de guardar', async () => {
  const usuario = await crearPasajero();

  for (const alias of ['con espacio', 'con-guion', 'masde15caracteres', 'alias@correo']) {
    const r = await actualizar(usuario, { alias });
    assert.equal(r.status, 400, alias);
    assert.equal(r.body.error.code, 'VALIDACION');
    assert.ok(
      r.body.error.details.some((d) => d.campo === 'body.alias'),
      alias,
    );
  }

  for (const foto of [
    'data:text/plain;base64,AAAA',
    'no-es-una-imagen',
    'data:image/png;base64,',
  ]) {
    const r = await actualizar(usuario, { foto });
    assert.equal(r.status, 400, foto);
    assert.ok(
      r.body.error.details.some((d) => d.campo === 'body.foto'),
      foto,
    );
  }

  const guardado = await models.Usuario.findByPk(usuario.id);
  assert.equal(guardado.alias, null);
  assert.equal(guardado.foto, null);
});

test('ACC-05: el alias es único sin distinguir mayúsculas', async () => {
  const primero = await crearPasajero({ alias: 'unico1' });
  const segundo = await crearPasajero();

  const ocupado = await actualizar(segundo, { alias: 'UNICO1' });
  assert.equal(ocupado.status, 409);
  assert.equal(ocupado.body.error.code, 'ALIAS_EN_USO');

  const guardado = await models.Usuario.findByPk(segundo.id);
  assert.equal(guardado.alias, null);

  // La misma cuenta sí puede ajustar las mayúsculas de su propio alias.
  const propio = await actualizar(primero, { alias: 'Unico1' });
  assert.equal(propio.status, 200, JSON.stringify(propio.body));
  assert.equal(propio.body.data.alias, 'Unico1');
});

test('ACC-05: el correo nuevo se verifica antes de reemplazar al anterior', async () => {
  const usuario = await crearPasajero();
  const correoNuevo = correoUnico();

  const mismo = await solicitarCorreo(usuario, usuario.correo);
  assert.equal(mismo.status, 409);
  assert.equal(mismo.body.error.code, 'CORREO_SIN_CAMBIOS');

  const ajeno = await solicitarCorreo(usuario, 'ana.pasajera@voybus.cl');
  assert.equal(ajeno.status, 409);
  assert.equal(ajeno.body.error.code, 'CUENTA_DUPLICADA');

  const solicitud = await solicitarCorreo(usuario, `  ${correoNuevo.toUpperCase()}  `);
  assert.equal(solicitud.status, 200, JSON.stringify(solicitud.body));
  assert.equal(solicitud.body.data.correo_pendiente, correoNuevo);
  assert.equal(solicitud.body.data.verificacion.requerida, true);
  assert.equal(solicitud.body.data.verificacion.canal, 'correo');
  assert.match(solicitud.body.data.codigo_desarrollo, /^\d{6}$/);

  // Mientras no se confirme, la cuenta conserva el correo anterior.
  const pendiente = await perfil(usuario);
  assert.equal(pendiente.body.data.correo, usuario.correo);
  assert.equal(pendiente.body.data.correo_pendiente.correo, correoNuevo);
  assert.equal((await models.Usuario.findByPk(usuario.id)).correo, usuario.correo);

  const malo = await verificarCorreo(usuario, codigoErroneo(solicitud.body.data.codigo_desarrollo));
  assert.equal(malo.status, 400);
  assert.equal(malo.body.error.code, 'CODIGO_INVALIDO');
  assert.equal((await models.Usuario.findByPk(usuario.id)).correo, usuario.correo);

  const confirmado = await verificarCorreo(usuario, solicitud.body.data.codigo_desarrollo);
  assert.equal(confirmado.status, 200, JSON.stringify(confirmado.body));
  assert.equal(confirmado.body.data.correo, correoNuevo);
  assert.equal(confirmado.body.data.correo_verificado, true);
  assert.equal(confirmado.body.data.correo_pendiente, null);

  const guardado = await models.Usuario.findByPk(usuario.id);
  assert.equal(guardado.correo, correoNuevo);
  assert.equal(guardado.correo_pendiente, null);
  assert.equal(guardado.codigo_correo_pendiente, null);

  // El correo nuevo es ahora el de inicio de sesión.
  const conViejo = await pedir('POST', '/auth/iniciar-sesion', {
    body: { correo: usuario.correo, password: PASSWORD },
  });
  assert.equal(conViejo.status, 401);
  const conNuevo = await pedir('POST', '/auth/iniciar-sesion', {
    body: { correo: correoNuevo, password: PASSWORD },
  });
  assert.equal(conNuevo.status, 200, JSON.stringify(conNuevo.body));

  const sinPendiente = await verificarCorreo(usuario, '123456');
  assert.equal(sinPendiente.status, 409);
  assert.equal(sinPendiente.body.error.code, 'SIN_CAMBIO_PENDIENTE');
});

test('ACC-05: se puede descartar un cambio de correo pendiente', async () => {
  const usuario = await crearPasajero();
  const solicitud = await solicitarCorreo(usuario, correoUnico());
  assert.equal(solicitud.status, 200);

  const descartado = await cancelarCorreo(usuario);
  assert.equal(descartado.status, 200, JSON.stringify(descartado.body));
  assert.equal(descartado.body.data.correo, usuario.correo);

  const guardado = await models.Usuario.findByPk(usuario.id);
  assert.equal(guardado.correo, usuario.correo);
  assert.equal(guardado.correo_pendiente, null);
  assert.equal(guardado.codigo_correo_pendiente, null);

  // Descartar dos veces tampoco falla.
  assert.equal((await cancelarCorreo(usuario)).status, 200);

  const ingreso = await pedir('POST', '/auth/iniciar-sesion', {
    body: { correo: usuario.correo, password: PASSWORD },
  });
  assert.equal(ingreso.status, 200);
});

test('ACC-05: el código de correo vence y no se puede adivinar probando', async () => {
  const vencido = await crearPasajero();
  const solicitud = await solicitarCorreo(vencido, correoUnico());
  avanzar(16 * 60 * 1000);

  const expirado = await verificarCorreo(vencido, solicitud.body.data.codigo_desarrollo);
  assert.equal(expirado.status, 409);
  assert.equal(expirado.body.error.code, 'CODIGO_EXPIRADO');

  const objetivo = await crearPasajero();
  const nueva = await solicitarCorreo(objetivo, correoUnico());
  const correcto = nueva.body.data.codigo_desarrollo;

  for (let i = 0; i < 3; i += 1) {
    const fallo = await verificarCorreo(objetivo, codigoErroneo(correcto));
    assert.equal(fallo.status, 400);
    assert.equal(fallo.body.error.code, 'CODIGO_INVALIDO');
  }

  const bloqueado = await verificarCorreo(objetivo, correcto);
  assert.equal(bloqueado.status, 429);
  assert.equal(bloqueado.body.error.code, 'DEMASIADOS_INTENTOS');
  assert.ok(Number(bloqueado.headers.get('retry-after')) > 0);

  avanzar(5 * 60 * 1000 + 1000);
  const despues = await verificarCorreo(objetivo, correcto);
  assert.equal(despues.status, 200, JSON.stringify(despues.body));
});

test('ACC-05: no se puede pedir otro código de correo de inmediato', async () => {
  const usuario = await crearPasajero();
  assert.equal((await solicitarCorreo(usuario, correoUnico())).status, 200);

  const seguido = await solicitarCorreo(usuario, correoUnico());
  assert.equal(seguido.status, 429);
  assert.equal(seguido.body.error.code, 'DEMASIADOS_INTENTOS');
  assert.ok(Number(seguido.headers.get('retry-after')) > 0);
});
