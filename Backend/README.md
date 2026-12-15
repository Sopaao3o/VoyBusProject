# VoyBus · Backend

API REST de VoyBus con Node.js (v22 o superior), Express 5 y SQLite (Sequelize + Umzug).
Todo el proyecto funciona sin servicios de pago: la base de datos es un archivo local.

## Ejecutar

```bash
cd Backend
npm install
cp .env.example .env        # en Windows (PowerShell): Copy-Item .env.example .env
npm run catalogo:antofagasta   # una sola vez, con internet: genera las líneas reales (ver abajo)
npm run db:reset            # crea la base con las migraciones y los datos de ejemplo
npm run dev                 # reinicia solo al guardar cambios
```

Comprobar: <http://localhost:3000/api/health> y <http://localhost:3000/api/v1/lineas>.

## Scripts

| Comando                        | Qué hace                                                       |
| ------------------------------ | -------------------------------------------------------------- |
| `npm start`                    | Arranca el servidor                                            |
| `npm run dev`                  | Arranca con recarga automática                                 |
| `npm run db:migrar`            | Aplica las migraciones pendientes                              |
| `npm run db:reset`             | Borra la base, aplica las migraciones y carga datos de ejemplo |
| `npm run catalogo:antofagasta` | Genera el catálogo de líneas reales de Antofagasta             |
| `npm test`                     | Ejecuta las pruebas automáticas (287)                          |
| `npm run lint`                 | Revisa el código con ESLint                                    |
| `npm run format`               | Da formato a todos los archivos con Prettier                   |
| `npm run format:check`         | Comprueba el formato sin modificar nada                        |

## Estructura

```
Backend/
├── src/
│   ├── app.js                  # Express: middlewares, rutas y manejo de errores
│   ├── server.js               # arranque: base de datos, migraciones y servidor
│   ├── config/                 # conexión SQLite y configuración de Zod (mensajes en español)
│   ├── database/
│   │   ├── migrations/         # una migración por cambio de esquema (Umzug)
│   │   ├── models/             # modelos Sequelize y sus relaciones
│   │   ├── seeders/            # datos de ejemplo
│   │   └── run.js              # npm run db:migrar / db:reset
│   ├── middleware/
│   │   ├── auth.js             # autenticación JWT y roles de las rutas privadas
│   │   └── validar.js          # valida params, query y body con Zod
│   ├── modules/
│   │   ├── auth/               # ACC-01 a ACC-04
│   │   ├── red/                # RED-01, RED-02 y ADM-01 (gestión de la red)
│   │   ├── favoritos/          # RED-02 y ACC-05: líneas y paraderos favoritos
│   │   ├── perfil/             # ACC-05: perfil, foto y cambio de correo verificado
│   │   ├── preferencias/       # ACC-06: idioma, tema, notificaciones y privacidad
│   │   ├── historial/          # ACC-07: viajes vinculados y solicitudes anteriores
│   │   ├── notificaciones/     # NTF-01: avisos del pasajero
│   │   ├── notificaciones-conductor/ # NTF-02: avisos del conductor
│   │   ├── notificaciones-admin/ # NTF-03: avisos del administrador
│   │   ├── flota/              # ADM-02: conductores y vehículos
│   │   ├── turnos/             # ADM-03
│   │   ├── conductor/          # VEH-03
│   │   ├── ubicacion/          # VEH-01 GPS, RED-03 vehículos, ADM-04 monitoreo, simulador de flota
│   │   ├── vinculacion/        # VIA-01
│   │   └── viajes/             # VIA-02 y simulador
│   ├── routes/health.routes.js
│   └── utils/httpErrors.js
└── test/                       # pruebas con node:test
```

Cada módulo sigue las capas `routes → controller → service → models`:
las rutas validan, el controlador responde y el servicio guarda las reglas de negocio.

## Convenciones de la API

- Prefijo `/api/v1`. Las respuestas correctas son `{ "data": ..., "meta": ... }`.
- Los errores son `{ "error": { "code", "message", "details" } }` con estos códigos:
  `400 SOLICITUD_INVALIDA / VALIDACION`, `401 NO_AUTENTICADO / TOKEN_INVALIDO / SESION_CERRADA`,
  `403 SIN_PERMISO`, `404 NO_ENCONTRADO`, `409 CONFLICTO`, `429 DEMASIADOS_INTENTOS`.
- Las fechas se guardan y envían en formato ISO 8601.

## Autenticación

ACC-01, ACC-02 y ACC-03 emiten, validan y cierran JWT (`Authorization: Bearer <token>`); ACC-04
usa ese mismo token para cambiar la contraseña. La verificación en dos pasos de ACC-01 y ACC-02
usa además un desafío temporal que **no** es una sesión. En `src/middleware/auth.js`:

- `crearAutenticacion({ models })` exige el JWT en las rutas privadas (`/admin`, `/conductor` y
  `/viajes`). Sin `Authorization` responde `401 NO_AUTENTICADO`; un token inválido, expirado o
  cerrado responde `401`; el válido deja la identidad en `req.auth`.
- `requireRole(...roles)` exige que `req.auth.rol` esté entre los roles permitidos
  (`403 SIN_PERMISO`).
- `usuarioActual(req)` devuelve el `usuarioId` del token; ya no existe el encabezado `x-user-id`.
- Cada JWT incluye `token_version`, la versión de sesiones de la cuenta, y el middleware la compara
  con `usuarios.token_version`. Si no coinciden, responde `401 SESION_CERRADA`: al cambiar o
  restablecer la contraseña se incrementa la versión y todos los tokens emitidos antes dejan de
  servir, aunque su firma y su vencimiento sigan siendo válidos.

El frontend debe enviar `Authorization: Bearer <token>` en todas las rutas privadas. Las cuentas
de ejemplo del selector de usuario todavía no tienen token: hasta que exista el login de ACC-02 en
la app, esas pantallas responderán `401`.

Al cerrar sesión se guarda la huella SHA-256 del token en `sesiones_revocadas` hasta que expira,
así que el token deja de servir también después de reiniciar el servidor. No se borra nada de la
cuenta: perfil, favoritos e historial se conservan.

Las cuentas de ejemplo usan la contraseña `Clave123!` y correos `@voybus.cl`; se cargan con
`npm run db:reset`:

- `1` Admin VoyBus · administrador · `admin@voybus.cl`
- `2` Carlos Rojas · conductor · `carlos.rojas@voybus.cl`
- `3` María Soto · conductor · `maria.soto@voybus.cl`
- `4` Luis Pérez · conductor deshabilitado · `luis.perez@voybus.cl`
- `5` Ana Pasajera · pasajero · `ana.pasajera@voybus.cl`

## Inicio de sesión con Google (ACC-01, ACC-02)

Funciona en Expo Go (Android y iPhone) y no tiene costo. La app pide al backend la dirección de
Google y un código propio, abre Google en el navegador del teléfono y, al volver (o al cerrar la
pestaña), cambia su código por el JWT de siempre. La clave secreta de Google y el JWT nunca viajan
en una URL.

| Método y ruta                       | Descripción                                                                                                     |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/auth/google/preparar` | Cuerpo `{ "retorno" }` (enlace `exp://` o `voybus://` de la app). Responde `{ url, codigo }`.                   |
| `GET /api/v1/auth/google/callback`  | Google vuelve aquí. En iPhone regresa solo a la app; en Android (Expo Go) pide cerrar la pestaña.               |
| `POST /api/v1/auth/google/canjear`  | Cuerpo `{ "codigo" }`. Responde igual que `iniciar-sesion`; `409 GOOGLE_PENDIENTE` si aún no termina en Google. |

Reglas: solo pasajeros (conductores y administradores usan su contraseña); si el correo ya tiene
cuenta de pasajero se vincula en vez de duplicarla; una cuenta deshabilitada no entra; con 2FA
activo se pide el código igual que en ACC-02.

**Configuración (una vez):**

1. **Túnel HTTPS gratis.** Google solo vuelve a direcciones `https`. Crea una cuenta gratis en
   ngrok, copia tu dominio fijo (`tu-dominio.ngrok-free.dev`) y ejecuta `ngrok http --url=tu-dominio.ngrok-free.dev 3000`
   mientras pruebas. La primera vez ngrok muestra un aviso en el navegador: pulsa **Visit**.
2. **Google Cloud Console** (gratis): crea un proyecto → _Google Auth Platform_ → pantalla de
   consentimiento **Externa** en modo **Prueba**, y agrega como usuarios de prueba los correos que
   van a entrar (el equipo y los profesores).
3. **Cliente OAuth** de tipo **Aplicación web**, con este URI de redireccionamiento autorizado:
   `https://tu-dominio.ngrok-free.dev/api/v1/auth/google/callback`.
4. En `Backend/.env`: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` y `URL_PUBLICA=https://tu-dominio.ngrok-free.dev`.
   El `.env` no se sube al repositorio.

Seguridad de las cuentas:

- En producción (`NODE_ENV=production`) **no** se cargan las cuentas de ejemplo. El primer
  administrador se crea con `ADMIN_CORREO` y `ADMIN_PASSWORD` (ver `.env.example`).
- Una cuenta deshabilitada pierde el acceso de inmediato (`403 CUENTA_DESHABILITADA`), aunque su
  token siga vigente.
- Tras 5 códigos de verificación incorrectos hay que esperar, igual que en el inicio de sesión
  (`429 DEMASIADOS_INTENTOS`).

## Endpoints

### Registro de pasajero (ACC-01) · público

| Método y ruta                          | Descripción                                                                                                                                            |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /api/v1/auth/registro`           | Crea una cuenta de pasajero y envía un código al contacto (ver abajo).                                                                                 |
| `POST /api/v1/auth/verificar-contacto` | Confirma el código, habilita la cuenta y devuelve un JWT.                                                                                              |
| `POST /api/v1/auth/reenviar-codigo`    | Envía un código nuevo a una cuenta sin verificar (`{ "correo" }` o `{ "telefono" }`). El anterior deja de servir; hay que esperar 60 s entre reenvíos. |
| `POST /api/v1/auth/invitado`           | Crea una cuenta temporal de pasajero invitado y devuelve un JWT.                                                                                       |

Cuerpo de `POST /api/v1/auth/registro`:

```json
{
  "nombre": "Ana Pérez",
  "correo": "ana@example.com",
  "password": "Clave123!",
  "confirmacion": "Clave123!",
  "acepta_terminos": true
}
```

También se acepta `"telefono": "+56912345678"` en lugar de `correo` (o ambos; se verifica el
correo si está presente). Reglas de ACC-01:

- Correo o teléfono no pueden repetir una cuenta existente (409 `CUENTA_DUPLICADA`).
- Contraseña de 8 a 15 caracteres con mayúscula, minúscula, número y símbolo.
- La confirmación debe coincidir y los términos de privacidad son obligatorios.
- El registro público siempre crea `rol: "pasajero"`; cualquier `rol` enviado se ignora.
- La cuenta queda `sin_verificar` hasta confirmar el código de 6 dígitos.

En desarrollo (`NODE_ENV` distinto de `production`) la respuesta incluye
`data.verificacion.codigo_desarrollo` para poder probar sin un servicio de correo/SMS.
En producción ese código se enviaría al contacto y no se expondría en la respuesta.

Cuerpo de `POST /api/v1/auth/verificar-contacto`:

```json
{ "correo": "ana@example.com", "codigo": "123456" }
```

### Inicio de sesión (ACC-02) · público

| Método y ruta                      | Descripción                                                      |
| ---------------------------------- | ---------------------------------------------------------------- |
| `POST /api/v1/auth/iniciar-sesion` | Ingresa con el correo o teléfono del registro y devuelve un JWT. |

Cuerpo (un solo medio de contacto y la contraseña):

```json
{ "correo": "ana@example.com", "password": "Clave123!" }
```

También se acepta `{ "telefono": "+56912345678", "password": "Clave123!" }`.

La respuesta tiene la misma forma que la verificación de ACC-01:
`{ "data": { "usuario": ..., "token": ..., "token_type": "Bearer", "expira_en": ... } }`.

Si la cuenta tiene la verificación en dos pasos activa, la respuesta no incluye `token`: incluye
`requiere_2fa` y un `desafio` que se cambia por la sesión en `/auth/2fa/verificar` (ver la sección
siguiente).

Reglas de ACC-02:

- El medio de contacto debe ser el usado al registrarse.
- Credenciales incorrectas responden `401 CREDENCIALES_INVALIDAS` con un mensaje general que no
  distingue si falló el contacto o la contraseña.
- Tras `LOGIN_MAX_INTENTOS` fallos dentro de `LOGIN_VENTANA_MINUTOS`, la cuenta espera
  `LOGIN_BLOQUEO_MINUTOS` y responde `429 DEMASIADOS_INTENTOS` con el encabezado `Retry-After`.
- Las cuentas `sin_verificar` responden `403 CUENTA_SIN_VERIFICAR` con instrucciones para
  completar la verificación; las `deshabilitadas` responden `403 CUENTA_DESHABILITADA`.
- Cuando la verificación en dos pasos está activa, la contraseña sola no inicia sesión: se exige el
  código de la aplicación autenticadora.

### Verificación en dos pasos (ACC-01 / ACC-02) · requiere JWT

ACC-01 permite activar la verificación en dos pasos con una aplicación autenticadora (TOTP,
SHA-1, 6 dígitos y pasos de 30 segundos). ACC-02 la exige al iniciar sesión si está activa.

| Método y ruta                      | Descripción                                                           |
| ---------------------------------- | --------------------------------------------------------------------- |
| `POST /api/v1/auth/2fa/iniciar`    | Genera el secreto y la URL `otpauth://` para el QR (requiere JWT).    |
| `POST /api/v1/auth/2fa/confirmar`  | Activa la 2FA al confirmar un código de 6 dígitos (requiere JWT).     |
| `POST /api/v1/auth/2fa/desactivar` | Desactiva la 2FA con la contraseña actual y un código (requiere JWT). |
| `POST /api/v1/auth/2fa/verificar`  | Cambia el desafío de ACC-02 por la sesión (público).                  |

**Iniciar:** sin cuerpo. Responde el secreto en base32, la URL para el QR y los datos que necesita
la aplicación autenticadora:

```json
{
  "data": {
    "secreto": "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP",
    "cuenta": "ana@example.com",
    "emisor": "VoyBus",
    "algoritmo": "SHA1",
    "digitos": 6,
    "periodo": 30,
    "otpauth_url": "otpauth://totp/VoyBus%3Aana%40example.com?secret=...&issuer=VoyBus&algorithm=SHA1&digits=6&period=30",
    "instrucciones": "Escanea el código QR con tu aplicación autenticadora y confirma el código de 6 dígitos"
  }
}
```

**Confirmar:** `{ "codigo": "123456" }`. Activa la cuenta (`usuario.dos_factores_activo: true`).
Un código incorrecto responde `400 CODIGO_2FA_INVALIDO` y no activa nada.

**Inicio de sesión con 2FA:** con la 2FA activa, `iniciar-sesion` responde `200` con
`{ "requiere_2fa": true, "desafio": "...", "expira_en": "..." }` y **no** entrega el token de
sesión. El desafío vence a los `DOS_FACTORES_MINUTOS` (5 por defecto) y no sirve para las rutas
privadas (`401 SEGUNDO_FACTOR_PENDIENTE`). Después se envía:

```json
{ "desafio": "...", "codigo": "123456" }
```

a `POST /api/v1/auth/2fa/verificar`; solo entonces se devuelve el JWT de sesión.

**Desactivar:** `{ "password_actual": "Clave123!", "codigo": "123456" }`.

Reglas de la 2FA:

- El código es de 6 dígitos, SHA-1 y cambia cada 30 s; se acepta un paso de margen por desfase de
  reloj. Cada código se puede usar una sola vez (`dos_factores_ultimo_paso`).
- Tras `LOGIN_MAX_INTENTOS` códigos incorrectos se aplica la misma espera de ACC-02
  (`429 DEMASIADOS_INTENTOS` con `Retry-After`).
- Las cuentas de invitado no pueden activarla (`403 CUENTA_INVITADA`).
- Si una cuenta tiene `dos_factores_activo` pero no tiene secreto (datos antiguos), el inicio de
  sesión responde `403 SEGUNDO_FACTOR_NO_CONFIGURADO` en vez de omitir el segundo factor.
- El secreto se guarda en la cuenta para poder validar los códigos. En producción conviene
  cifrarlo en la base de datos.

### Cierre de sesión (ACC-03) · requiere JWT

| Método y ruta                     | Descripción                                      |
| --------------------------------- | ------------------------------------------------ |
| `POST /api/v1/auth/cerrar-sesion` | Cierra la sesión del token y lo deja sin acceso. |

Encabezado `Authorization: Bearer <token>` y cuerpo con la confirmación explícita:

```json
{ "confirmar": true }
```

Respuesta `200`:

```json
{
  "data": {
    "sesion_cerrada": true,
    "ya_estaba_cerrada": false,
    "cerrada_en": "2026-11-13T12:00:00.000Z"
  }
}
```

Reglas de ACC-03:

- `confirmar: true` es obligatorio; sin él responde `400 VALIDACION` en `body.confirmar`.
- Sin `Authorization` responde `401 NO_AUTENTICADO`; con un encabezado mal formado o un token con
  firma inválida responde `401 TOKEN_INVALIDO`.
- Es idempotente: cerrar dos veces (o con un token ya vencido) responde `200` con
  `ya_estaba_cerrada: true`. Así el reintento tras un fallo de conexión nunca deja un error.
- El token cerrado responde `401 SESION_CERRADA` en cualquier ruta privada, aunque el cliente
  vuelva con el botón "atrás"; la huella queda guardada en `sesiones_revocadas` hasta su
  expiración.
- Solo se cierra la sesión de ese token: otros inicios de sesión de la misma cuenta siguen
  vigentes. No se elimina el perfil, ni los favoritos, ni el historial.
- La confirmación en pantalla y el borrado del token en el dispositivo pertenecen al frontend de
  ACC-03 (aún no implementado).

### Recuperar y cambiar contraseña (ACC-04)

| Método y ruta                            | Descripción                                                        |
| ---------------------------------------- | ------------------------------------------------------------------ |
| `POST /api/v1/auth/recuperar-password`   | Envía un enlace temporal al correo verificado (público).           |
| `POST /api/v1/auth/restablecer-password` | Consume el enlace temporal y define la nueva contraseña (público). |
| `POST /api/v1/auth/cambiar-password`     | Cambia la contraseña desde el perfil (requiere JWT).               |

**Recuperar:** cuerpo `{ "correo": "ana@example.com" }`. La respuesta es siempre la misma para no
revelar si el correo tiene cuenta:

```json
{
  "data": {
    "mensaje": "Si el correo pertenece a una cuenta verificada, enviamos un enlace temporal para restablecer la contraseña"
  }
}
```

En desarrollo (`NODE_ENV` distinto de `production`) se agrega `data.token_desarrollo` y
`data.expira_en` para poder probar sin un servicio de correo; en producción el enlace solo se
enviaría al correo. El enlace vence según `RECUPERACION_EXPIRA_MINUTOS` (30 por defecto) y solo se
genera para cuentas `habilitado` con `correo_verificado`.

**Restablecer:** cuerpo `{ "token": "...", "password": "NuevaClave1", "confirmacion": "NuevaClave1" }`.
Responde `{ "data": { "mensaje": "Tu contraseña fue actualizada" } }`. El token es de un solo uso,
por lo que un enlace ya usado o vencido responde `400 TOKEN_RECUPERACION_INVALIDO` /
`TOKEN_RECUPERACION_EXPIRADO`.

**Cambiar:** cuerpo `{ "password_actual": "...", "password": "NuevaClave1", "confirmacion": "..." }`
con `Authorization: Bearer <token>`. No acepta `x-user-id`: sin JWT responde `401 NO_AUTENTICADO`.
La respuesta incluye un `token` nuevo para la sesión actual; el token usado en la petición deja de
servir, igual que las demás sesiones abiertas de la cuenta.

Reglas de ACC-04:

- La contraseña actual es obligatoria para cambiar; si no coincide, `401 PASSWORD_ACTUAL_INCORRECTA`
  con un mensaje general, y los fallos repetidos responden `429 DEMASIADOS_INTENTOS` con
  `Retry-After` (mismos `LOGIN_MAX_INTENTOS`, `LOGIN_VENTANA_MINUTOS` y `LOGIN_BLOQUEO_MINUTOS`
  que ACC-02).
- La nueva contraseña debe tener entre 8 y 64 caracteres, con al menos una letra y un número; el
  símbolo es recomendado, no obligatorio.
- La confirmación debe coincidir exactamente y la nueva contraseña debe ser distinta a la actual
  (`400 PASSWORD_REPETIDA`).
- Restablecer o cambiar la contraseña invalida cualquier enlace de recuperación pendiente y limpia
  el bloqueo de intentos de inicio de sesión de esa cuenta.
- Al cambiar la contraseña se incrementa `token_version`: las demás sesiones quedan cerradas y la
  respuesta entrega un token nuevo para que la sesión actual continúe. Al restablecerla con el
  enlace se cierran todas las sesiones abiertas.

### Perfil y favoritos (ACC-05) · pasajero registrado

Requieren `Authorization: Bearer <token>` y rol `pasajero`; los invitados responden
`403 CUENTA_INVITADA` y los demás roles `403 SIN_PERMISO`. La foto se envía como data URL
(`data:image/png`, `image/jpeg` o `image/webp`, hasta 2 MB); la vista previa es del frontend antes
de guardar.

| Método y ruta                            | Descripción                                                           |
| ---------------------------------------- | --------------------------------------------------------------------- |
| `GET /api/v1/perfil`                     | Perfil: nombre, alias, correo, foto y cambio de correo pendiente.     |
| `PATCH /api/v1/perfil`                   | Cambia `nombre`, `alias` y/o `foto` en una sola operación.            |
| `POST /api/v1/perfil/correo`             | Pide cambiar el correo; envía un código de 6 dígitos al correo nuevo. |
| `POST /api/v1/perfil/correo/verificar`   | Body `{ "codigo": "123456" }`; reemplaza el correo anterior.          |
| `DELETE /api/v1/perfil/correo/pendiente` | Descarta el cambio pendiente y conserva el correo actual.             |

Reglas:

- El alias es opcional, único sin distinguir mayúsculas, sin espacios y de hasta 15 caracteres
  alfanuméricos (`409 ALIAS_EN_USO`). Se quita enviando `null` o `""`.
- `PATCH` es estricto: el correo no se cambia ahí; enviarlo responde `400 VALIDACION`.
- El correo nuevo queda en `correo_pendiente` y la cuenta conserva el anterior hasta confirmar el
  código (`400 CODIGO_INVALIDO`, `409 CODIGO_EXPIRADO`, `409 SIN_CAMBIO_PENDIENTE`). Al confirmar,
  `correo_verificado` pasa a `true` y el correo nuevo es el de inicio de sesión.
- El código vence a los `CODIGO_VERIFICACION_MINUTOS`; tras `LOGIN_MAX_INTENTOS` intentos fallidos
  responde `429 DEMASIADOS_INTENTOS` con `Retry-After`. Se puede pedir otro cada
  `REENVIO_ESPERA_SEGUNDOS`.
- En desarrollo, `POST /perfil/correo` incluye `codigo_desarrollo`; en producción el código solo se
  enviaría al correo nuevo.
- Los cambios de nombre, alias y foto se guardan juntos o no se guarda ninguno. Descartar un
  borrador es decisión del frontend (no se envía el `PATCH`). El cambio de correo pendiente se
  descarta con `DELETE /perfil/correo/pendiente`.

### Preferencias de cuenta (ACC-06) · cualquier cuenta registrada

Requieren `Authorization: Bearer <token>`. Las tienen pasajeros, conductores y administradores;
los invitados responden `403 CUENTA_INVITADA` porque su cuenta es temporal.

| Método y ruta                           | Descripción                                                      |
| --------------------------------------- | ---------------------------------------------------------------- |
| `GET /api/v1/preferencias`              | Idioma, tema, notificaciones por tipo y privacidad de la cuenta. |
| `PATCH /api/v1/preferencias`            | Cambia solo las opciones enviadas (cuerpo parcial).              |
| `POST /api/v1/preferencias/restablecer` | Vuelve a los valores seguros por defecto.                        |
| `GET /api/v1/preferencias/opciones`     | Opciones soportadas, con una frase corta y su valor por defecto. |

Cuerpo de `PATCH` (todos los campos son opcionales, pero debe venir al menos uno):

```json
{
  "idioma": "es",
  "tema": "oscuro",
  "notificaciones": { "avisos_parada": true, "novedades": false },
  "privacidad": { "mostrar_actividad": false }
}
```

Reglas:

- Valores aceptados: idioma `es` o `en`; tema `claro`, `oscuro` o `automatico`. Cualquier otro
  valor, una clave desconocida o un booleano mal formado responde `400 VALIDACION` sin guardar
  nada. `GET /preferencias/opciones` es la lista que el frontend debe mostrar.
- Notificaciones por tipo: `avisos_parada`, `estado_viaje` y `cambios_servicio` (activas por
  defecto) y `novedades` (desactivada). Privacidad: `mostrar_actividad`, desactivada por defecto;
  la actividad reciente no se comparte hasta que la persona lo habilite.
- El cambio es inmediato: `PATCH` responde con los valores ya guardados y `actualizado_en`.
- La primera consulta crea la fila de la cuenta con los valores por defecto; la migración también
  crea una fila para las cuentas que ya existían.
- Si el teléfono no permite notificaciones, el frontend debe explicar cómo activarlas en los
  ajustes del sistema; el backend solo guarda la preferencia.

### Historial personal (ACC-07) · pasajero registrado

Requiere `Authorization: Bearer <token>`. Los invitados responden `403 CUENTA_INVITADA` y los
demás roles `403 SIN_PERMISO`. Solo se devuelve actividad de la propia cuenta.

| Método y ruta               | Descripción                                                         |
| --------------------------- | ------------------------------------------------------------------- |
| `GET /api/v1/historial`     | Viajes vinculados de la cuenta, del más reciente al más antiguo.    |
| `GET /api/v1/historial/:id` | Detalle de uno de esos viajes, con todas sus solicitudes de parada. |

Filtros de `GET /historial` (ambos opcionales y combinables):

| Query      | Formato / significado                                                     |
| ---------- | ------------------------------------------------------------------------- |
| `fecha`    | Día de la vinculación en UTC, `AAAA-MM-DD`. Ej.: `2026-12-02`.            |
| `linea_id` | Identificador de la línea. Un valor inexistente devuelve una lista vacía. |

Cada registro trae `fecha`, `linea`, `recorrido`, `paradero_solicitado`, `solicitud` (la más
reciente, con `estado`, `estado_texto`, `motivo_cierre` y `motivo_cierre_texto`), el arreglo
`solicitudes` con todas las solicitudes del viaje y `vinculacion` con su inicio, término y motivo.
El detalle agrega `viaje` y `vehiculo`.

Reglas:

- El historial se arma con `vinculaciones` y `solicitudes_parada`; no hay una tabla nueva.
- `paradero_solicitado` es el paradero que la persona pidió. Ningún campo lo presenta como una
  bajada confirmada: el sistema solo sabe que se solicitó la parada.
- Desactivar una línea, un recorrido o un paradero no elimina el registro. Se sigue mostrando con
  `estado_servicio`/`activo` en el estado actual, para que el frontend pueda avisarlo.
- Las solicitudes abiertas conservan su estado (`enviada` o `proxima`); las cerradas incluyen su
  motivo: `paradero_superado`, `viaje_finalizado` o `pasajero_desvinculado`.
- Un viaje sin solicitudes de parada igual aparece, con `solicitud: null` y
  `total_solicitudes: 0`.

### Notificaciones al pasajero (NTF-01) · pasajero registrado o invitado

Requiere `Authorization: Bearer <token>`. Los invitados reciben los avisos de su viaje actual;
los avisos de líneas favoritas solo llegan a cuentas registradas.

| Método y ruta                         | Descripción                                                  |
| ------------------------------------- | ------------------------------------------------------------ |
| `GET /api/v1/notificaciones`          | Bandeja del pasajero, del aviso más reciente al más antiguo. |
| `GET /api/v1/notificaciones/:id`      | Un aviso propio, con el viaje o la línea relacionada.        |
| `PATCH /api/v1/notificaciones/:id`    | Marca leído/no leído: `{ "leida": true \| false }`.          |
| `PATCH /api/v1/notificaciones/leidas` | Marca todos los avisos de la cuenta como leídos.             |

Filtros de `GET /notificaciones` (opcionales y combinables):

| Query   | Formato / significado                                                                                     |
| ------- | --------------------------------------------------------------------------------------------------------- |
| `leida` | `true` o `false`; devuelve solo leídos o solo pendientes.                                                 |
| `tipo`  | `parada_proxima`, `viaje_finalizado_antes_destino`, `incidencia_recorrido` o `linea_favorita_suspendida`. |

Cada aviso incluye `id`, `tipo`, `mensaje` (descripción breve), `creada_en` (fecha y hora ISO),
`leida`, los identificadores `viaje_id`/`linea_id` y el objeto `viaje` o `linea` con lo necesario
para consultarlo. `relacionado` indica `{ "tipo": "viaje" | "linea", "id": ... }`.

Reglas:

- Los avisos se calculan con el estado del viaje y de la red al consultar la bandeja, y quedan
  guardados en `notificaciones`. Cada hecho tiene una `clave_evento`; el índice único
  `(usuario_id, clave_evento)` impide que el mismo evento genere avisos duplicados, aunque se
  consulte muchas veces.
- Se avisa cuando el paradero solicitado pasa a ser el siguiente, cuando el viaje termina antes de
  llegar al destino, cuando hay una incidencia en el turno del recorrido y cuando una línea
  favorita está suspendida.
- Los avisos de viaje respetan las preferencias de ACC-06: `avisos_parada`, `estado_viaje` y
  `cambios_servicio`. Los invitados no tienen preferencias y reciben los de su viaje. Los avisos
  de favoritos requieren una cuenta registrada.
- Un aviso de otra cuenta responde `404`; conductores y administradores reciben `403 SIN_PERMISO`.

### Notificaciones al conductor (NTF-02) · conductor habilitado

Requiere `Authorization: Bearer <token>` de un conductor habilitado. Cada conductor ve y modifica
solo sus propios avisos.

| Método y ruta                                   | Descripción                                                   |
| ----------------------------------------------- | ------------------------------------------------------------- |
| `GET /api/v1/conductor/notificaciones`          | Bandeja del conductor, del aviso más reciente al más antiguo. |
| `GET /api/v1/conductor/notificaciones/:id`      | Un aviso propio, con el turno, vehículo o hecho relacionado.  |
| `PATCH /api/v1/conductor/notificaciones/:id`    | Marca leído/no leído: `{ "leida": true \| false }`.           |
| `PATCH /api/v1/conductor/notificaciones/leidas` | Marca todos los avisos del conductor como leídos.             |

Filtros de `GET /conductor/notificaciones` (opcionales y combinables):

| Query   | Formato / significado                                                                                            |
| ------- | ---------------------------------------------------------------------------------------------------------------- |
| `leida` | `true` o `false`; devuelve solo leídos o solo pendientes.                                                        |
| `tipo`  | `turno_proximo`, `cambio_asignacion`, `incidencia_recorrido`, `perdida_gps_conexion` o `cambio_estado_vehiculo`. |

Cada aviso incluye `id`, `tipo`, `mensaje`, `creada_en`, `leida`, los identificadores
`turno_id`, `vehiculo_id`, `viaje_id`, `incidencia_id`, `historial_estado_vehiculo_id` y
`cambio_turno_id`, además de los objetos `turno`, `vehiculo`, `viaje`, `incidencia`,
`cambio_estado_vehiculo` y `cambio_asignacion` que permiten consultar la información
correspondiente. `relacionado` indica `{ "tipo", "id" }` con el registro principal del aviso.

Reglas:

- Igual que NTF-01, los avisos se calculan con el estado real de la operación al consultar la
  bandeja y quedan guardados en `notificaciones`. La `clave_evento` y el índice único
  `(usuario_id, clave_evento)` impiden que el mismo hecho genere avisos duplicados.
- `turno_proximo` se genera cuando faltan 30 minutos o menos para el inicio de un turno
  `programado`, una sola vez por turno.
- `cambio_asignacion` usa el historial `cambios_turno`, que registra cada modificación de un turno
  programado. El aviso incluye un arreglo `cambios` con `campo`, `etiqueta`, `anterior` y `nuevo`;
  así se indica si cambió el horario, el vehículo o el recorrido. Si el turno cambia de conductor,
  el anterior recibe la acción `retirado` y el nuevo `asignado`.
- `incidencia_recorrido` avisa las incidencias de tipo `recorrido` ocurridas en los turnos del
  conductor o en su vehículo asignado.
- `perdida_gps_conexion` se genera tras 2 minutos sin una ubicación nueva durante un viaje en
  curso. La clave del aviso se basa en la última ubicación (o en el inicio del viaje): mientras el
  problema siga sin una posición nueva no se repite, y solo un nuevo episodio genera otro aviso.
- `cambio_estado_vehiculo` se genera con los registros de `historial_estado_vehiculo` del vehículo
  asignado, desde 24 horas antes del turno y hasta su término.
- Las alertas de parada del conductor siguen exactamente el funcionamiento de VEH-02
  (`POST /conductor/viajes/:id/alertas-parada`); NTF-02 no las modifica.
- Un aviso de otra cuenta responde `404`; pasajeros, administradores y cuentas deshabilitadas
  reciben `403 SIN_PERMISO`.

### Notificaciones al administrador (NTF-03) · administrador

Requiere `Authorization: Bearer <token>` de un administrador habilitado. Cada administrador ve y
modifica solo sus propios avisos.

| Método y ruta                               | Descripción                                                              |
| ------------------------------------------- | ------------------------------------------------------------------------ |
| `GET /api/v1/admin/notificaciones`          | Bandeja del administrador, del aviso más reciente al más antiguo.        |
| `GET /api/v1/admin/notificaciones/:id`      | Un aviso propio, con el turno, viaje, incidencia o vehículo relacionado. |
| `PATCH /api/v1/admin/notificaciones/:id`    | Marca leído/no leído: `{ "leida": true \| false }`.                      |
| `PATCH /api/v1/admin/notificaciones/leidas` | Marca todos los avisos del administrador como leídos.                    |

Filtros de `GET /admin/notificaciones` (opcionales y combinables):

| Query   | Formato / significado                                                                              |
| ------- | -------------------------------------------------------------------------------------------------- |
| `leida` | `true` o `false`; devuelve solo leídos o solo pendientes.                                          |
| `tipo`  | `turno_no_iniciado`, `incidencia_reportada`, `vehiculo_fuera_de_servicio` o `viaje_sin_ubicacion`. |

Cada aviso incluye `id`, `tipo`, `mensaje` (motivo), `creada_en` (fecha y hora ISO), `leida`, los
identificadores `turno_id`, `vehiculo_id`, `viaje_id`, `incidencia_id` y
`historial_estado_vehiculo_id`, además de `conductor`, `vehiculo`, `turno`, `viaje`, `incidencia`
y `cambio_estado_vehiculo` con el registro relacionado. `relacionado` indica `{ "tipo", "id" }`
con el registro principal que se puede abrir.

Reglas:

- Igual que NTF-01 y NTF-02, los avisos se calculan con el estado real de la operación al consultar
  la bandeja y quedan guardados en `notificaciones`. La `clave_evento` y el índice único
  `(usuario_id, clave_evento)` impiden que la misma situación pendiente genere avisos duplicados.
- `turno_no_iniciado` se genera cuando un turno sigue `programado` después de su
  `inicio_planificado` más su `margen_tolerancia_min` (el margen del turno o, si no se indicó, el
  configurado en ADM-03). Se revisan los turnos cuyo inicio cae en las últimas 24 horas. La clave
  incluye el inicio planificado, así que una reprogramación que vuelve a incumplir genera un
  aviso nuevo.
- `incidencia_reportada` avisa cada incidencia informada por un conductor en los últimos 7 días,
  tanto del recorrido como del vehículo. Incluye la descripción, el conductor y el vehículo.
- `vehiculo_fuera_de_servicio` avisa cada registro de `historial_estado_vehiculo` con
  `estado_nuevo = "fuera_de_servicio"` de los últimos 7 días, con el motivo y el responsable del
  reporte.
- `viaje_sin_ubicacion` se genera tras 2 minutos sin una ubicación nueva durante un viaje en
  curso. La clave se basa en la última ubicación (o en el inicio del viaje): mientras el problema
  siga sin una posición nueva no se repite, y solo un nuevo episodio genera otro aviso. El mensaje
  lo describe como un problema de actualización de la señal y aclara que no implica incumplimiento
  del conductor.
- Marcar un aviso como leído solo cambia `leida`: no resuelve la incidencia ni modifica el estado
  del vehículo o del turno.
- Un aviso de otra cuenta responde `404`; conductores, pasajeros y cuentas deshabilitadas reciben
  `403 SIN_PERMISO`.

### Red de transporte (RED-01, RED-02) · públicos

| Método y ruta                | Descripción                                                                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/lineas?q=`      | Líneas activas y suspendidas (con aviso), con su punto de inicio y de término. `q` busca por código o nombre, sin tildes. |
| `GET /api/v1/lineas/:id`     | Línea con sus recorridos (ida/vuelta), días, horarios y paraderos en orden.                                               |
| `GET /api/v1/recorridos/:id` | Un recorrido con sus paraderos ordenados.                                                                                 |
| `GET /api/v1/paraderos?q=`   | Paraderos activos con coordenadas.                                                                                        |
| `GET /api/v1/paraderos/:id`  | Paradero y las líneas que pasan por él, con los sentidos (recorridos) de cada una.                                        |

### Favoritos (RED-02 / ACC-05) · pasajero registrado

Requieren `Authorization: Bearer <token>`. Los invitados responden `403 CUENTA_INVITADA`.

| Método y ruta                            | Descripción                                              |
| ---------------------------------------- | -------------------------------------------------------- |
| `GET /api/v1/favoritos/paraderos`        | Paraderos favoritos de la cuenta, por nombre.            |
| `PUT /api/v1/favoritos/paraderos/:id`    | Guarda el paradero como favorito (repetirlo no falla).   |
| `DELETE /api/v1/favoritos/paraderos/:id` | Lo quita de los favoritos (si no estaba, tampoco falla). |
| `GET /api/v1/favoritos/lineas`           | Líneas favoritas de la cuenta, por código.               |
| `PUT /api/v1/favoritos/lineas/:id`       | Guarda la línea como favorita (repetirla no falla).      |
| `DELETE /api/v1/favoritos/lineas/:id`    | La quita de los favoritos (si no estaba, tampoco falla). |

ACC-05 usa estos endpoints desde el perfil para consultar y quitar los accesos frecuentes.

### Gestión de conductores y vehículos (ADM-02) · administrador

| Método y ruta                                          | Descripción                                                                       |
| ------------------------------------------------------ | --------------------------------------------------------------------------------- |
| `GET /api/v1/admin/flota/conductores`                  | Conductores con su estado de cuenta; filtros `q` y `estado`.                      |
| `POST /api/v1/admin/flota/conductores`                 | Registra un conductor con contraseña inicial.                                     |
| `GET /api/v1/admin/flota/conductores/:id`              | Detalle de un conductor.                                                          |
| `PUT /api/v1/admin/flota/conductores/:id`              | Edita nombre, identificador o datos de contacto.                                  |
| `PUT /api/v1/admin/flota/conductores/:id/habilitacion` | Habilita o deshabilita la cuenta: `{ "habilitado": true \| false }`.              |
| `GET /api/v1/admin/flota/vehiculos`                    | Vehículos con estado operativo e incidencias; filtros `q`, estado y habilitación. |
| `POST /api/v1/admin/flota/vehiculos`                   | Registra un vehículo.                                                             |
| `GET /api/v1/admin/flota/vehiculos/:id`                | Detalle con `historial_estados` e `incidencias`.                                  |
| `PUT /api/v1/admin/flota/vehiculos/:id`                | Edita identificador, patente o capacidad.                                         |
| `PUT /api/v1/admin/flota/vehiculos/:id/estado`         | Cambia el estado operativo; exige `motivo`.                                       |
| `PUT /api/v1/admin/flota/vehiculos/:id/habilitacion`   | Habilita o deshabilita el vehículo para nuevas asignaciones.                      |

Reglas:

- El identificador de cada conductor y la patente de cada vehículo no se repiten (se comparan sin
  distinguir mayúsculas). El correo y el teléfono tampoco pueden pertenecer a otra cuenta.
- La contraseña inicial del conductor sigue las reglas de ACC-01 (8 a 15 caracteres, con mayúscula,
  minúscula, número y símbolo). La edición no la cambia.
- Deshabilitar un conductor le quita el acceso de inmediato (`403 CUENTA_DESHABILITADA`), y solo los
  conductores habilitados pueden recibir turnos (ADM-03).
- El estado operativo (`operativo`, `operativo_con_observaciones`, `en_mantenimiento`,
  `fuera_de_servicio`) solo se cambia por su ruta propia: cada cambio guarda fecha, responsable y
  motivo en el historial. Un vehículo deshabilitado o no operativo no se asigna a turnos nuevos.
- El detalle del vehículo reúne el historial de estados y las incidencias que informaron los
  conductores, para que el administrador pueda revisarlas.

### Gestión de turnos (ADM-03) · administrador

| Método y ruta                     | Descripción                                                                    |
| --------------------------------- | ------------------------------------------------------------------------------ |
| `GET /api/v1/admin/turnos`        | Lista turnos, con filtros por fecha y conductor.                               |
| `GET /api/v1/admin/turnos/:id`    | Detalle de un turno con sus viajes.                                            |
| `POST /api/v1/admin/turnos`       | Crea un turno con sus viajes. Rechaza superposiciones de conductor o vehículo. |
| `PUT /api/v1/admin/turnos/:id`    | Modifica un turno que aún no empieza.                                          |
| `GET /api/v1/admin/configuracion` | Margen de tolerancia por defecto.                                              |
| `PUT /api/v1/admin/configuracion` | Cambia el margen por defecto (cada turno guarda el suyo).                      |

### Turnos y vehículo (VEH-03) · conductor

| Método y ruta                                         | Descripción                                                           |
| ----------------------------------------------------- | --------------------------------------------------------------------- |
| `GET /api/v1/conductor/turnos`                        | Mis turnos con vehículo y recorridos.                                 |
| `GET /api/v1/conductor/turnos/:id`                    | Detalle de uno de mis turnos.                                         |
| `POST /api/v1/conductor/turnos/:id/iniciar`           | Inicia el turno y registra el estado del vehículo.                    |
| `POST /api/v1/conductor/turnos/:id/finalizar`         | Finaliza el turno y registra el estado del vehículo.                  |
| `POST /api/v1/conductor/turnos/:id/estado-vehiculo`   | Cambia el estado del vehículo (con observación si corresponde).       |
| `POST /api/v1/conductor/turnos/:id/incidencias`       | Registra una incidencia del vehículo o del recorrido.                 |
| `PUT /api/v1/conductor/turnos/:id/justificacion`      | Justifica atraso o término anticipado del turno.                      |
| `POST /api/v1/conductor/viajes/:id/iniciar`           | Inicia un viaje (en orden y con el turno en curso).                   |
| `POST /api/v1/conductor/viajes/:id/finalizar`         | Finaliza el viaje y cierra sus solicitudes de parada.                 |
| `GET /api/v1/conductor/viajes/:id/solicitudes-parada` | Solicitudes abiertas agrupadas por paradero, en orden.                |
| `POST /api/v1/conductor/viajes/:id/alertas-parada`    | (VEH-02) Pendientes por paradero y las solicitudes nuevas sin avisar. |
| `PUT /api/v1/conductor/viajes/:id/justificacion`      | Justifica atraso o término anticipado del viaje.                      |
| `GET /api/v1/admin/incidencias`                       | (administrador) Incidencias registradas por los conductores.          |
| `GET /api/v1/admin/vehiculos/:id/historial`           | (administrador) Historial de estados de un vehículo.                  |

### Vinculación con un vehículo (VIA-01) · pasajero (registrado o invitado)

| Método y ruta                               | Descripción                                                              |
| ------------------------------------------- | ------------------------------------------------------------------------ |
| `GET /api/v1/vinculacion/vehiculos/:codigo` | Consulta la micro antes de confirmar: vehículo, línea, sentido, destino. |
| `POST /api/v1/vinculacion`                  | Vincula. Body: `{ "codigo": "BUS-01" }` (o el texto del QR).             |
| `GET /api/v1/vinculacion`                   | Mi vinculación activa, o `null`.                                         |
| `DELETE /api/v1/vinculacion`                | Me desvinculo; cierra mi solicitud de parada pendiente de ese viaje.     |

- El código es el identificador del vehículo; el QR contiene `voybus://vehiculo/BUS-01`. Se
  acepta cualquiera de las dos formas, sin importar mayúsculas.
- Código inexistente → 404; vehículo sin viaje en curso → 409. En ambos casos no se vincula.
- Una sola vinculación activa por pasajero (índice único en la base): para cambiar de micro hay
  que desvincularse primero (409 si no).
- Termina sola cuando el conductor finaliza el viaje.

### Solicitud de parada (VIA-02) · pasajero vinculado al viaje

| Método y ruta                                   | Descripción                                                             |
| ----------------------------------------------- | ----------------------------------------------------------------------- |
| `GET /api/v1/viajes/:id/paraderos-disponibles`  | Paraderos del recorrido que el vehículo aún no supera.                  |
| `POST /api/v1/viajes/:id/solicitudes-parada`    | Solicita parada. Body: `{ "paradero_id": 3 }`. Una pendiente por viaje. |
| `GET /api/v1/viajes/:id/solicitudes-parada/mia` | Mi solicitud y su estado.                                               |

Sin vinculación activa con ese viaje, responden 403 con código `NO_VINCULADO`.

Estados de una solicitud: `enviada` → `proxima` (es el siguiente paradero) → `cerrada`
(motivo `paradero_superado`, `viaje_finalizado` o `pasajero_desvinculado`). Cambian solos con cada posición del GPS.

### Ubicación del vehículo (VEH-01) · conductor

| Método y ruta                                 | Descripción                                                          |
| --------------------------------------------- | -------------------------------------------------------------------- |
| `POST /api/v1/conductor/viajes/:id/ubicacion` | Posición del teléfono durante un viaje en curso. Devuelve el avance. |

Body: `{ "latitud": -23.63, "longitud": -70.40, "precision_m": 8, "origen": "gps" }`
(`precision_m` y `origen` son opcionales; `origen: "simulador"` solo en desarrollo).

- La app la envía cada 5 segundos. Cada posición se proyecta sobre el recorrido (tramos rectos
  entre paraderos) y un paradero queda **superado** cuando el vehículo pasa 25 m más allá de él.
  Con eso se ponen al día las solicitudes de parada.
- El avance nunca retrocede. Una posición con precisión peor que 100 m, o a más de 250 m del
  recorrido, se guarda pero no cambia el avance (la respuesta lo indica con
  `precision_insuficiente` o `fuera_de_recorrido`).
- El último paradero no se "supera": sus solicitudes se cierran al finalizar el viaje.

### Vehículos en circulación (RED-03) · públicos

| Método y ruta                        | Descripción                                                                |
| ------------------------------------ | -------------------------------------------------------------------------- |
| `GET /api/v1/vehiculos?linea_id=1`   | Vehículos con viaje en curso (todos o de una línea), con última ubicación. |
| `GET /api/v1/paraderos/cercanos`     | Paraderos a menos de 1,5 km. Query: `latitud`, `longitud`, `limite`.       |
| `GET /api/v1/paraderos/:id/proximas` | Micros que se dirigen al paradero: paraderos y metros que les faltan.      |

Cada vehículo trae identificador, línea, sentido, destino, `ultima_ubicacion` con
`registrado_en`, `segundos_desde_actualizacion` y `ubicacion_atrasada` (más de 30 s sin datos:
se conserva la última posición y se avisa). Los viajes finalizados dejan de aparecer.

### Monitoreo de la operación (ADM-04) · administrador

| Método y ruta                 | Descripción                                                                                                                    |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/v1/admin/monitoreo` | Resumen y vehículos en circulación con conductor, turno, ubicación, solicitudes pendientes por paradero, estado e incidencias. |

La falta de señal solo se informa (`ubicacion_atrasada`): no marca al conductor como ausente ni
finaliza el viaje.

### Simulador (solo desarrollo)

Existe mientras `NODE_ENV` no sea `production`. Sirve para probar sin salir a la calle: la app
del conductor puede enviar posiciones simuladas por el recorrido (`origen: "simulador"`) por la
misma ruta del GPS, y además está esta ruta para saltar al siguiente paradero:

| Método y ruta                               | Descripción                               |
| ------------------------------------------- | ----------------------------------------- |
| `POST /api/v1/simulador/viajes/:id/avanzar` | Avanza el vehículo al siguiente paradero. |
| `GET /api/v1/simulador/flota`               | Estado del simulador de flota.            |
| `POST /api/v1/simulador/flota/iniciar`      | Pone 4 micros de demostración en ruta.    |
| `POST /api/v1/simulador/flota/detener`      | Cierra sus viajes y turnos.               |

El **simulador de flota** mueve BUS-02 a BUS-05 por las líneas 103 y 107 (ida y vuelta) y envía
sus posiciones por la misma ruta del GPS. BUS-04 deja de enviar a ratos para mostrar una ubicación
atrasada. Usa conductores de demostración sin contraseña (no se puede entrar con ellos). Con
`SIMULAR_FLOTA=1` en `.env` arranca solo junto al servidor, y al reiniciar se limpia lo que haya
quedado de una simulación anterior.

## Base de datos

- SQLite en modo WAL, con una sola conexión y transacciones inmediatas.
- Dentro de `sequelize.transaction(...)` toda consulta debe recibir `{ transaction }`;
  si no, queda esperando la única conexión.
- Cambios de esquema: crear una migración nueva en `src/database/migrations/`
  (no editar las ya aplicadas).

## Gestión de la red (ADM-01) · administrador

| Método y ruta                                  | Descripción                                                                                  |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `GET /api/v1/admin/red/lineas`                 | Todas las líneas (también desactivadas) con sus recorridos.                                  |
| `POST /api/v1/admin/red/lineas`                | Crea. Body: `codigo`, `nombre`, `color` (#RRGGBB), `estado_servicio`.                        |
| `GET /api/v1/admin/red/lineas/:id`             | Línea con sus recorridos y paraderos en orden.                                               |
| `PUT /api/v1/admin/red/lineas/:id`             | Edita cualquiera de esos campos.                                                             |
| `POST /api/v1/admin/red/lineas/:id/recorridos` | Crea un recorrido: `sentido`, `dias_funcionamiento`, `horarios`, `paraderos` (ids en orden). |
| `GET /api/v1/admin/red/recorridos/:id`         | Recorrido con paraderos y viajes en curso.                                                   |
| `PUT /api/v1/admin/red/recorridos/:id`         | Edita días, horarios, `activo` o el orden de `paraderos`.                                    |
| `GET /api/v1/admin/red/paraderos`              | Todos los paraderos con cuántos recorridos los usan.                                         |
| `POST /api/v1/admin/red/paraderos`             | Crea: `codigo`, `nombre`, `latitud`, `longitud`.                                             |
| `GET /api/v1/admin/red/paraderos/:id`          | Paradero con los recorridos que lo usan.                                                     |
| `PUT /api/v1/admin/red/paraderos/:id`          | Edita, mueve o activa/desactiva.                                                             |

| `POST /api/v1/admin/red/recorridos/:id/trazado` | Traza el recorrido por las calles, por sus paraderos en orden (OSRM). |
| `DELETE /api/v1/admin/red/recorridos/:id/trazado` | Quita el trazado: vuelve a tramos rectos entre paraderos. |

- Los códigos de líneas y de paraderos no se repiten (sin distinguir mayúsculas): 409.
- Un recorrido necesita al menos 2 paraderos activos, sin repetir; uno por sentido y línea.
- Desactivar una línea, un recorrido o un paradero lo oculta de las consultas públicas e impide
  usarlo en turnos y recorridos nuevos.
- **Los cambios no alteran los viajes en curso:** mientras un recorrido tenga viajes en curso no
  se cambian sus paraderos, y un paradero en uso no se mueve ni se desactiva (409, indicando
  cuántos viajes hay). Días, horarios, nombres y colores se pueden cambiar siempre.
- **Trazado por las calles:** se calcula con OSRM (gratis, sobre OpenStreetMap; respeta los
  sentidos del tránsito). Si se cambian los paraderos del recorrido o se mueve uno más de 15 m,
  el trazado se borra y hay que volver a generarlo. Con viajes en curso no se cambia (409). Un
  paradero a más de 50 m de una calle se informa por su nombre (422); sin internet, 503.
  Las consultas públicas entregan `trazado` (puntos `[lat, lng]`) o `null` (tramos rectos), y
  el avance de las micros (VEH-01) y las distancias de RED-03 se miden por ese trazado.

## Catálogo "Antofagasta real"

**Desde la app (administrador):** pestaña Red → "Red real de Antofagasta". Ahí se genera
(el servidor descarga las calles y traza las líneas en segundo plano, con avance en pantalla),
se vuelve a cargar la ya generada o se vuelve a la red de prueba. Nada se borra: lo que no es
de la red elegida queda desactivado. Con viajes en curso no se cambia (409; detén antes el
simulador de flota).

| Método y ruta                                | Descripción                                                       |
| -------------------------------------------- | ----------------------------------------------------------------- |
| `GET /api/v1/admin/red/importacion`          | Red activa, catálogo generado (si hay) y avance de la generación. |
| `POST /api/v1/admin/red/importacion/generar` | Genera y aplica la red real (202). Body opcional: `descargar`.    |
| `POST /api/v1/admin/red/importacion/archivo` | Aplica la red ya generada (404 si no hay).                        |
| `POST /api/v1/admin/red/importacion/prueba`  | Vuelve a la red de prueba.                                        |

**Desde la terminal:** `npm run db:reset` carga la red indicada en `CATALOGO` (`.env`): `antofagasta` (por defecto)
o `prueba` (la red pequeña que usan las pruebas automáticas). El catálogo de Antofagasta tiene
6 líneas reales (102, 103, 107, 108, 119 y 129) con ida y vuelta por las calles, y se genera
**una vez** con internet:

```bash
npm run catalogo:antofagasta      # unos 2 minutos; crea src/database/seeders/antofagasta.json
npm run db:reset
```

- **Itinerarios:** Letreros Únicos de Recorrido del Perímetro de Exclusión de Antofagasta
  (DTPR, Ministerio de Transportes). Están en `src/modules/red/antofagasta/lineas.js`.
- **Calles y paraderos:** © colaboradores de OpenStreetMap (licencia ODbL), con la API Overpass.
- **Trazado:** OSRM. El generador busca cada calle del itinerario, calcula dónde se cruzan,
  traza el camino y ubica paraderos cada 350 a 900 m (los de OpenStreetMap, las esquinas donde
  la micro dobla y, si falta, intermedios), con nombres como "Avenida Angamos / Uribe".
- Al terminar muestra lo que conviene revisar y deja `data/antofagasta-vista-previa.geojson`
  para verlo en <https://geojson.io>. Cualquier detalle se corrige después desde la app (ADM-01).
- Después de trazar, el generador **depura** el catálogo: corta los rodeos (tramos en que la
  micro vuelve a un punto por el que ya pasó), quita los paraderos que quedaban en ellos y
  ordena los nombres de los terminales. Para depurar el catálogo ya generado sin internet:
  `npm run catalogo:antofagasta -- --depurar`.
- Trazados y paraderos son aproximados; días, horarios y colores son de demostración.

## Avisos de parada (VEH-02)

`POST /conductor/viajes/:id/alertas-parada` devuelve `pendientes` (paraderos con solicitudes
abiertas, en orden del recorrido, con su total) y `nuevas` (las que todavía no se le habían
avisado al conductor, que quedan marcadas en `solicitudes_parada.avisada_en`). Así un aviso nunca
se repite, tampoco al reconectarse, y los paraderos superados no aparecen porque sus solicitudes
ya se cerraron. La app lo consulta cada 5 segundos durante el viaje.

`GET /viajes/:id/paraderos-disponibles` (pasajero) incluye `ubicacion_vehiculo` con la hora de la
última posición e `informacion_atrasada` (VIA-03).
