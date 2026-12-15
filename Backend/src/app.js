require('./config/zod');
const express = require('express');
const { HttpError } = require('./utils/httpErrors');
const cors = require('cors');
const morgan = require('morgan');

const healthRoutes = require('./routes/health.routes');
const { crearAutenticacion } = require('./middleware/auth');
const { createAuthService } = require('./modules/auth/auth.service');
const { createAuthController } = require('./modules/auth/auth.controller');
const { createAuthRoutes } = require('./modules/auth/auth.routes');
const { createGoogleFlujo } = require('./modules/auth/google.flujo');
const { createGoogleOAuth } = require('./utils/google');
const { createRedService } = require('./modules/red/red.service');
const { createRedController } = require('./modules/red/red.controller');
const { createRedRoutes } = require('./modules/red/red.routes');
const { createRedAdminService } = require('./modules/red/red.admin.service');
const { createRedAdminController } = require('./modules/red/red.admin.controller');
const { createRedAdminRoutes } = require('./modules/red/red.admin.routes');
const { createImportacionRed } = require('./modules/red/antofagasta/importacion');
const { catalogoPrueba } = require('./database/seeders/datos-ejemplo');
const { createFavoritosService } = require('./modules/favoritos/favoritos.service');
const { createFavoritosController } = require('./modules/favoritos/favoritos.controller');
const { createFavoritosRoutes } = require('./modules/favoritos/favoritos.routes');
const { createTurnosService } = require('./modules/turnos/turnos.service');
const { createTurnosController } = require('./modules/turnos/turnos.controller');
const { createTurnosRoutes } = require('./modules/turnos/turnos.routes');
const { createFlotaService } = require('./modules/flota/flota.service');
const { createFlotaController } = require('./modules/flota/flota.controller');
const { createFlotaRoutes } = require('./modules/flota/flota.routes');
const { createConductorService } = require('./modules/conductor/conductor.service');
const { createConductorController } = require('./modules/conductor/conductor.controller');
const {
  createConductorRoutes,
  createConductorAdminRoutes,
} = require('./modules/conductor/conductor.routes');
const { createViajesService } = require('./modules/viajes/viajes.service');
const { createViajesController } = require('./modules/viajes/viajes.controller');
const { createViajesRoutes, createSimuladorRoutes } = require('./modules/viajes/viajes.routes');
const { createUbicacionService } = require('./modules/ubicacion/ubicacion.service');
const {
  createUbicacionController,
  createCirculacionController,
  createSimuladorFlotaController,
} = require('./modules/ubicacion/ubicacion.controller');
const {
  createUbicacionRoutes,
  createCirculacionRoutes,
  createMonitoreoRoutes,
  createSimuladorFlotaRoutes,
} = require('./modules/ubicacion/ubicacion.routes');
const { createCirculacionService } = require('./modules/ubicacion/circulacion.service');
const { createSimuladorFlota } = require('./modules/ubicacion/simulador-flota');
const { createVinculacionService } = require('./modules/vinculacion/vinculacion.service');
const { createVinculacionController } = require('./modules/vinculacion/vinculacion.controller');
const { createVinculacionRoutes } = require('./modules/vinculacion/vinculacion.routes');
const { createPerfilService } = require('./modules/perfil/perfil.service');
const { createPerfilController } = require('./modules/perfil/perfil.controller');
const { createPerfilRoutes } = require('./modules/perfil/perfil.routes');
const { createPreferenciasService } = require('./modules/preferencias/preferencias.service');
const { createPreferenciasController } = require('./modules/preferencias/preferencias.controller');
const { createPreferenciasRoutes } = require('./modules/preferencias/preferencias.routes');
const { createHistorialService } = require('./modules/historial/historial.service');
const { createHistorialController } = require('./modules/historial/historial.controller');
const { createHistorialRoutes } = require('./modules/historial/historial.routes');
const { createNotificacionesService } = require('./modules/notificaciones/notificaciones.service');
const {
  createNotificacionesController,
} = require('./modules/notificaciones/notificaciones.controller');
const { createNotificacionesRoutes } = require('./modules/notificaciones/notificaciones.routes');
const {
  createNotificacionesConductorService,
} = require('./modules/notificaciones-conductor/notificaciones-conductor.service');
const {
  createNotificacionesConductorController,
} = require('./modules/notificaciones-conductor/notificaciones-conductor.controller');
const {
  createNotificacionesConductorRoutes,
} = require('./modules/notificaciones-conductor/notificaciones-conductor.routes');
const {
  createNotificacionesAdminService,
} = require('./modules/notificaciones-admin/notificaciones-admin.service');
const {
  createNotificacionesAdminController,
} = require('./modules/notificaciones-admin/notificaciones-admin.controller');
const {
  createNotificacionesAdminRoutes,
} = require('./modules/notificaciones-admin/notificaciones-admin.routes');

/**
 * @param {object} deps
 * @param {ReturnType<import('./database/models').initModels>} deps.models modelos Sequelize
 * @param {boolean} [deps.registro] mostrar cada petición en la consola
 * @param {() => Date} [deps.ahora] reloj (las pruebas lo reemplazan para controlar la hora)
 * @param {boolean} [deps.simulador] activa el simulador de posiciones: sus rutas y el envío de
 *   posiciones simuladas desde la app del conductor (solo desarrollo)
 * @param {boolean} [deps.exponerCodigoVerificacion] devuelve el código de ACC-01 en la respuesta (solo desarrollo)
 * @param {boolean} [deps.exponerTokenRecuperacion] devuelve el enlace de ACC-04 en la respuesta (solo desarrollo)
 * @param {ReturnType<typeof createGoogleOAuth>} [deps.google] conexión con Google (las pruebas la reemplazan)
 * @param {ReturnType<typeof createSimuladorFlota>} [deps.flota] simulador de flota (si se omite y
 *   el simulador está activo, se crea uno)
 * @param {typeof import('./modules/red/trazado').trazarPorCalles} [deps.trazador] genera trazados
 *   por las calles (las pruebas lo reemplazan para no depender de internet)
 * @param {ReturnType<typeof createImportacionRed>} [deps.importacionRed] cambio de toda la red
 *   desde la app (las pruebas lo crean con fuentes falsas)
 */
function createApp({
  models,
  registro = false,
  ahora,
  simulador = false,
  exponerCodigoVerificacion = process.env.NODE_ENV !== 'production',
  exponerTokenRecuperacion = exponerCodigoVerificacion,
  google = createGoogleOAuth(),
  flota,
  trazador,
  importacionRed,
}) {
  const app = express();

  app.use(cors());
  // La foto de perfil de ACC-05 viaja como data URL; el límite por defecto (100 kb) no alcanza.
  app.use(express.json({ limit: '6mb' }));
  if (registro) app.use(morgan('dev'));

  app.use('/api/health', healthRoutes);

  const conductor = createConductorController(createConductorService(models, { ahora }));
  const authService = createAuthService(models, { ahora });
  const auth = createAuthController(authService, {
    exponerCodigoVerificacion,
    exponerTokenRecuperacion,
    googleFlujo: createGoogleFlujo({ google, service: authService, ahora }),
  });
  const v1 = express.Router();
  const autenticar = crearAutenticacion({ models });
  v1.use('/auth', createAuthRoutes(auth, { autenticar }));
  const circulacion = createCirculacionController(createCirculacionService(models, { ahora }));
  v1.use(createCirculacionRoutes(circulacion)); // antes que /paraderos/:id de la red
  v1.use(createRedRoutes(createRedController(createRedService(models))));
  v1.use(
    '/favoritos',
    autenticar,
    createFavoritosRoutes(createFavoritosController(createFavoritosService(models))),
  );
  v1.use(
    '/admin/flota',
    autenticar,
    createFlotaRoutes(createFlotaController(createFlotaService(models, { ahora }))),
  );
  v1.use(
    '/admin',
    autenticar,
    createTurnosRoutes(createTurnosController(createTurnosService(models, { ahora }))),
  );
  v1.use('/admin', autenticar, createConductorAdminRoutes(conductor));
  v1.use(
    '/admin/notificaciones',
    autenticar,
    createNotificacionesAdminRoutes(
      createNotificacionesAdminController(createNotificacionesAdminService(models, { ahora })),
    ),
  );
  v1.use(
    '/conductor/notificaciones',
    autenticar,
    createNotificacionesConductorRoutes(
      createNotificacionesConductorController(
        createNotificacionesConductorService(models, { ahora }),
      ),
    ),
  );
  v1.use('/conductor', autenticar, createConductorRoutes(conductor));
  const ubicacion = createUbicacionService(models, { ahora, permitirSimulacion: simulador });
  v1.use('/conductor', autenticar, createUbicacionRoutes(createUbicacionController(ubicacion)));
  v1.use('/admin', autenticar, createMonitoreoRoutes(circulacion));
  v1.use(
    '/admin/red',
    autenticar,
    createRedAdminRoutes(
      createRedAdminController(
        createRedAdminService(models, {
          ...(trazador ? { trazador } : {}),
          ...(ahora ? { ahora } : {}),
        }),
        importacionRed ??
          createImportacionRed(models, { ...(ahora ? { ahora } : {}), catalogoPrueba }),
      ),
    ),
  );
  const viajes = createViajesController(createViajesService(models, { ahora }));
  v1.use('/viajes', autenticar, createViajesRoutes(viajes));
  v1.use(
    '/vinculacion',
    autenticar,
    createVinculacionRoutes(
      createVinculacionController(createVinculacionService(models, { ahora })),
    ),
  );
  v1.use(
    '/perfil',
    autenticar,
    createPerfilRoutes(
      createPerfilController(createPerfilService(models, { ahora }), {
        exponerCodigoVerificacion,
      }),
    ),
  );
  v1.use(
    '/preferencias',
    autenticar,
    createPreferenciasRoutes(
      createPreferenciasController(createPreferenciasService(models, { ahora })),
    ),
  );
  v1.use(
    '/historial',
    autenticar,
    createHistorialRoutes(createHistorialController(createHistorialService(models))),
  );
  v1.use(
    '/notificaciones',
    autenticar,
    createNotificacionesRoutes(
      createNotificacionesController(createNotificacionesService(models, { ahora })),
    ),
  );
  if (simulador) {
    v1.use('/simulador', createSimuladorRoutes(viajes));
    flota ??= createSimuladorFlota(models, ubicacion, { ahora });
    v1.use('/simulador', createSimuladorFlotaRoutes(createSimuladorFlotaController(flota)));
    app.locals.flota = flota; // server.js lo limpia al arrancar y puede iniciarlo solo
  }
  app.use('/api/v1', v1);

  app.use((req, res) => {
    res.status(404).json({ error: { code: 'NO_ENCONTRADO', message: 'Recurso no encontrado' } });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    let { status, message, code, details } = err;
    if (err.type === 'entity.parse.failed') {
      status = 400;
      code = 'JSON_INVALIDO';
      message = 'El cuerpo de la petición no es un JSON válido';
    }
    // Un HttpError 5xx es intencional (por ejemplo, 503 si un servicio externo no responde).
    if (!status || (status >= 500 && !(err instanceof HttpError))) {
      console.error(err);
      status = 500;
      code = 'ERROR_INTERNO';
      message = 'Error interno del servidor';
      details = undefined;
    }
    res.status(status).json({ error: { code, message, details } });
  });

  return app;
}

module.exports = { createApp };
