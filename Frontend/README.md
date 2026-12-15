# VoyBus · App móvil

App móvil de VoyBus con React Native, Expo (SDK 58), TypeScript y Expo Router.
Funciona sin servicios de pago: se prueba con **Expo Go** y el backend local.

## Ejecutar

1. Levanta el backend (ver [`Backend/README.md`](../Backend/README.md)): `npm run db:reset` y `npm run dev`.
2. Configura la dirección del backend:

   ```bash
   cd Frontend
   npm install
   cp .env.example .env        # en Windows (PowerShell): Copy-Item .env.example .env
   ```

   Edita `.env` y pon la IP de tu PC en la red Wi-Fi (`ipconfig` → Dirección IPv4):

   ```
   EXPO_PUBLIC_API_URL=http://192.168.1.50:3000
   ```

   Con un emulador de Android usa `http://10.0.2.2:3000`.

3. Arranca la app:

   ```bash
   npx expo start
   ```

   Escanea el QR con **Expo Go** (el celular y el PC deben estar en la misma red). Si cambias el
   `.env`, reinicia con `npx expo start -c`.

   Para comprobar la conexión, abre `http://TU_IP:3000/api/health` en el navegador del celular.

### Versión web (para probar desde el PC)

```bash
npx expo start --web
```

Sirve para probar formularios, cuentas, turnos, la red y los avisos sin celular. En la web:

- El mapa no se muestra (react-native-maps solo funciona en Android e iOS): en su lugar aparece
  un aviso, y el resto de la pantalla funciona igual.
- La app busca el backend en el mismo PC (`localhost:3000`), sin importar la IP del `.env`.
- La sesión se guarda en el navegador, así que sobrevive a recargar la página.

Si el servidor no responde en 15 segundos, cualquier acción muestra un mensaje con la dirección
a la que intentó conectarse (en vez de quedarse cargando).

## Scripts

| Comando                | Qué hace                                     |
| ---------------------- | -------------------------------------------- |
| `npm start`            | Arranca Expo                                 |
| `npm run web`          | Arranca la versión web                       |
| `npm run typecheck`    | Revisa los tipos de TypeScript               |
| `npm run lint`         | Revisa el código con ESLint (reglas de Expo) |
| `npm run format`       | Da formato a todos los archivos con Prettier |
| `npm run format:check` | Comprueba el formato sin modificar nada      |

## Sesión y cuentas

La pantalla principal es un **mapa** con los paraderos y un panel deslizable para buscar líneas y
paraderos; se usa sin cuenta. El botón redondo de arriba a la izquierda abre **Tu cuenta** (iniciar
sesión, crear cuenta, seguridad). La app envía el JWT en el encabezado
`Authorization: Bearer <token>`.

Cuentas de ejemplo (`npm run db:reset` en el backend), todas con la contraseña `Clave123!`:

| Rol           | Correo                   | Qué ve                                                |
| ------------- | ------------------------ | ----------------------------------------------------- |
| Pasajero      | `ana.pasajera@voybus.cl` | Mapa sin pestañas, con el botón **Subir a una micro** |
| Conductor     | `carlos.rojas@voybus.cl` | Pestañas Mapa y Mis turnos                            |
| Conductor     | `maria.soto@voybus.cl`   | Pestañas Mapa y Mis turnos                            |
| Administrador | `admin@voybus.cl`        | Pestañas Monitoreo, Red, Turnos y Flota               |

- La sesión se guarda cifrada en el teléfono (`expo-secure-store`): al reabrir la app sigue
  iniciada. Al cerrar sesión, o si el servidor la rechaza, se borra y la app vuelve al acceso.
- Como el backend no tiene servicio de correo ni SMS, en desarrollo el código de verificación y
  el código del enlace de recuperación llegan en la respuesta y la app los muestra.
- **Continuar con Google** (en Iniciar sesión y en Crear cuenta) abre el navegador del teléfono y
  vuelve a la app. Necesita que el backend tenga Google configurado (ver `Backend/README.md`).
- El mapa usa `react-native-maps`, que funciona en Expo Go sin clave: Google Maps en Android y
  Apple Maps en iOS. El botón de ubicación pide permiso recién al tocarlo (`expo-location`).
- **GPS del conductor (VEH-01):** al iniciar un viaje la app pide el permiso de ubicación (sin
  él no se inicia) y envía la posición del teléfono cada 5 segundos hasta finalizarlo, con la
  pantalla encendida. Funciona en Expo Go con la app abierta; en segundo plano necesitaría un
  _development build_. Si la app se cierra con un viaje en curso, al volver sigue enviando.
- **Simular recorrido (solo desarrollo):** en el turno del conductor hay un interruptor que
  envía posiciones falsas que avanzan por los paraderos a unos 36 km/h, por la misma ruta del
  GPS. Sirve para probar y grabar sin salir a la calle.
- **Micros en vivo (RED-03):** el mapa de inicio, la línea y el paradero muestran las micros en
  circulación y se actualizan solos cada 5 segundos. Una micro con la ubicación atrasada (más de
  30 s sin datos) se ve gris y con borde punteado en su última posición, con la hora.
- **Tu paradero más cercano:** si ya diste permiso de ubicación, el inicio muestra el paradero más
  cercano y las micros que vienen hacia él (cuántos paraderos y metros les faltan).
- **Monitoreo (ADM-04):** el administrador abre la app en el mapa de la operación; al tocar una
  micro ve conductor, turno, ubicación, solicitudes pendientes, estado e incidencias.
- **Simulador de flota (solo desarrollo):** desde el monitoreo se pueden poner en ruta BUS-02 a
  BUS-05 (o con `SIMULAR_FLOTA=1` en el backend), para ver el mapa con varias micros.
- **Subir a una micro (VIA-01):** se escanea el QR de la micro con la cámara (`expo-camera`) o se
  escribe su código (`BUS-01`), se ve la línea y el sentido y se confirma. Solo se puede ir en
  una micro a la vez; el botón del inicio pasa a "Ver mi viaje". En el viaje está **Bajarme de
  esta micro**. El administrador ve el QR de cada micro en Flota → vehículo, para imprimirlo. En
  desarrollo, la pantalla ofrece los códigos de las micros en ruta (útil en el emulador).
- **Avisos de parada (VEH-02):** durante el viaje, cuando un pasajero pide parada, el conductor
  recibe una franja roja arriba de cualquier pantalla con vibración y sonido (`expo-audio`, con un
  tono propio en `assets/sonidos/parada.wav`). No bloquea ni pide confirmación y se va sola. Una
  nueva solicitud para el mismo paradero actualiza el contador; los avisos no se repiten, tampoco
  al reconectarse. El turno muestra las paradas pendientes en orden del recorrido.
- **Información atrasada (VIA-03):** si la micro deja de enviar su ubicación, el pasajero ve el
  aviso con la hora de la última actualización y se conserva el último estado de su solicitud.
- **Gestión de la red (ADM-01):** el administrador tiene la pestaña **Red** con todas las líneas y
  paraderos (también los desactivados). Crea y edita líneas (código, nombre, color y estado),
  sus recorridos de ida y vuelta (días, horarios, activo y paraderos en orden, con vista previa
  en el mapa) y los paraderos (código, nombre, activo y ubicación, que se marca tocando el mapa o
  arrastrando el marcador). Con viajes en curso, la app explica qué no se puede cambiar todavía.
- **Gestión de conductores y vehículos (ADM-02):** la pestaña **Flota** reúne conductores,
  vehículos e incidencias, con búsqueda y filtros. El administrador registra y edita conductores
  (identificador único, correo o teléfono y contraseña inicial con las reglas de ACC-01), los
  habilita o deshabilita (deshabilitado pierde el acceso de inmediato y no recibe turnos nuevos) y
  consulta sus datos de contacto. En vehículos registra identificador, patente única y capacidad,
  cambia el estado operativo con un motivo obligatorio (cada cambio conserva fecha, responsable y
  motivo), los habilita para turnos nuevos y revisa su QR, historial e incidencias.
- Los términos y la política de privacidad (`app/terminos.tsx`) son un borrador pendiente de
  aprobación del cliente.
- La verificación en dos pasos usa una aplicación autenticadora (Google Authenticator, Authy...).
  La app muestra el código QR, y también permite abrir la aplicación instalada en el mismo
  teléfono o copiar la clave a mano.
- **Configurar perfil (ACC-05):** desde **Tu cuenta**, el pasajero registrado cambia su nombre
  visible, alias opcional y foto (eligiéndola de la galería con vista previa antes de guardar).
  Los cambios se guardan juntos o se descartan; si intenta salir con cambios pendientes, la app
  ofrece guardarlos o descartarlos. El correo nuevo se verifica con un código antes de reemplazar
  al anterior, y desde el perfil se consultan y quitan las líneas y paraderos favoritos.
- **Preferencias de cuenta (ACC-06):** desde **Tu cuenta**, cualquier cuenta registrada elige
  idioma, tema (claro, oscuro o automático), qué notificaciones recibir y si muestra su actividad
  reciente. Cada opción viene con una frase corta que la explica y solo se ofrecen los valores que
  soporta el backend (`GET /preferencias/opciones`). Los cambios se guardan al instante y el tema
  se aplica de inmediato en todas las pantallas (también al mapa, que se oscurece). Si
  el teléfono bloquea las notificaciones, la pantalla lo detecta y explica cómo habilitarlas en
  los ajustes del sistema. La privacidad parte con la actividad no compartida y el botón
  **Restablecer preferencias** vuelve a los valores seguros.
- **Notificaciones al pasajero (NTF-01):** la campana del mapa y la sección **Notificaciones** de
  **Tu cuenta** abren la bandeja de avisos. Cada aviso muestra una descripción breve, fecha y hora,
  y el viaje o la línea relacionada para consultarlos. Se avisa cuando el destino es la siguiente
  parada, el viaje termina antes de llegar, hay una incidencia en el recorrido o se suspende una
  línea favorita. El mismo evento no genera avisos repetidos. Los invitados reciben solo los avisos
  de su viaje actual; los de líneas favoritas requieren una cuenta registrada. El mapa revisa los
  avisos sin leer cada 30 segundos y el detalle se marca como leído al abrirlo.
- **Notificaciones al conductor (NTF-02):** el conductor tiene la pestaña **Avisos** y una campana
  en el mapa con la cantidad de avisos sin leer. Recibe avisos cuando se acerca el inicio de su
  turno, cambia la asignación de su turno (con el detalle exacto de qué cambió: horas, vehículo,
  recorridos, horario de viajes, tolerancia o conductor, con los valores **Antes/Ahora**), hay una
  incidencia en su recorrido, se pierde el GPS o la conexión, o cambia el estado del vehículo que
  tiene asignado. Cada aviso abre un detalle con la información relacionada para consultarla: el
  turno con sus viajes, el viaje en curso, el vehículo, la incidencia o el cambio de asignación.
  Una pérdida persistente de GPS o conexión no repite avisos mientras no llegue una ubicación nueva;
  solo se avisa otra vez si el problema se recupera y vuelve a ocurrir. Las alertas de parada
  (VEH-02) siguen funcionando igual y son independientes de esta bandeja. El mapa y la pestaña
  revisan los avisos sin leer cada 30 segundos; al abrir un aviso se marca como leído.
- **Notificaciones al administrador (NTF-03):** el administrador tiene la pestaña **Avisos** y una
  campana en el monitoreo con la cantidad de avisos pendientes. Recibe avisos cuando un turno no
  se inicia dentro del horario y la tolerancia, un conductor informa una nueva incidencia, un
  vehículo es reportado fuera de servicio o un viaje en curso deja de actualizar su ubicación. Cada
  aviso muestra el motivo, la fecha y hora, y el conductor o vehículo relacionado. El detalle abre
  el registro correspondiente: el turno o el vehículo (la incidencia se revisa en el vehículo y la
  falta de ubicación en el turno del viaje). Marcar un aviso como leído no resuelve la situación ni
  cambia el estado del turno, del vehículo o de la incidencia; mientras la situación continúe no se
  duplican avisos. La falta de ubicación se presenta como un problema de actualización de la señal,
  no como incumplimiento del conductor. La bandeja y la pestaña revisan los avisos sin leer cada 30
  segundos; al abrir un aviso se marca como leído.
- **Historial personal (ACC-07):** desde **Tu cuenta**, el pasajero registrado revisa sus viajes
  vinculados y las solicitudes de parada, del más reciente al más antiguo. Cada registro muestra
  fecha, línea, recorrido, paradero solicitado y el estado final de la solicitud con su motivo de
  cierre; se puede filtrar por fecha local o por línea y abrir el detalle con el viaje, el
  vehículo y todas las solicitudes. El paradero se presenta siempre como **solicitado**, nunca
  como una bajada confirmada. Desactivar una línea, un recorrido o un paradero no borra los
  registros anteriores.

## Estructura

```
Frontend/
├── app/                        # pantallas (Expo Router: cada archivo es una ruta)
│   ├── _layout.tsx             # navegación principal y sesión
│   ├── (tabs)/                 # mapa de inicio y pestañas de trabajo: turnos, flota, avisos del administrador, mis-turnos y avisos del conductor
│   ├── cuenta.tsx              # ACC-03: tu cuenta, seguridad y cierre de sesión
│   ├── terminos.tsx            # ACC-01: términos de uso y política de privacidad (borrador)
│   ├── viajar.tsx              # VIA-01: subir a una micro (QR o código)
│   ├── login.tsx               # ACC-02: iniciar sesión (con código 2FA si corresponde) y Google
│   ├── google.tsx              # ACC-01/02: retorno desde Google (solo se cierra)
│   ├── registro.tsx            # ACC-01: crear cuenta de pasajero
│   ├── verificar.tsx           # ACC-01: código de verificación del contacto (y reenvío)
│   ├── dos-factores.tsx        # ACC-01: activar o desactivar la verificación en dos pasos
│   ├── recuperar.tsx           # ACC-04: recuperar la contraseña
│   ├── cambiar-password.tsx    # ACC-04: cambiar la contraseña
│   ├── perfil.tsx              # ACC-05: configurar perfil y favoritos
│   ├── perfil-correo.tsx       # ACC-05: cambiar el correo con verificación
│   ├── preferencias.tsx        # ACC-06: idioma, tema, notificaciones y privacidad
│   ├── historial/              # ACC-07: historial personal (lista y detalle)
│   ├── notificaciones/         # NTF-01: bandeja de avisos y detalle del viaje o la línea
│   ├── avisos/[id].tsx         # NTF-02: detalle del aviso del conductor
│   ├── linea/[id].tsx          # RED-01: recorrido de la línea dibujado en el mapa
│   ├── paradero/[id].tsx       # RED-02: paradero en el mapa con sus líneas
│   ├── turno/                  # ADM-03: detalle y formulario de turnos
│   ├── admin/                  # ADM-01/ADM-02: líneas, recorridos, paraderos y conductores; NTF-03: detalle del aviso
│   ├── conductor/              # VEH-03: turno del conductor y solicitudes de parada
│   ├── vehiculo/[id].tsx       # ADM-02/VEH-03: vehículo, estado, QR, historial e incidencias
│   └── viaje/[id].tsx          # VIA-02: elegir destino y solicitar parada
├── src/
│   ├── api/                    # cliente de la API y una función por consulta
│   ├── components/             # piezas reutilizables (formularios, estados, etiquetas)
│   │   ├── mapa/               # mapa, marcadores, panel deslizable y botones flotantes
│   │   ├── perfil/             # avatar y filas de favoritos (ACC-05)
│   │   ├── preferencias/       # opciones e interruptores de ACC-06
│   │   ├── historial/          # tarjeta del viaje y solicitudes de ACC-07
│   │   └── notificaciones/     # campana con insignia y tarjeta de aviso (NTF-01, NTF-02 y NTF-03)
│   ├── session/                # sesión (UsuarioContext), preferencias y tema (ACC-06), GPS (GpsConductor) y avisos del conductor (NTF-02) y del administrador (NTF-03)
│   ├── hooks/                  # useApi, useBusqueda, useFavoritos, useMiUbicacion, usePantallaMapa...
│   ├── theme/colors.ts         # paletas clara y oscura de VoyBus
│   └── utils/                  # fechas, textos y cálculos sobre el recorrido
└── .env.example
```

## Requisitos cubiertos

| Requisito | Pantallas                                                                                                                                                                       |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ACC-01    | Crear cuenta con correo, teléfono o Google; verificar código, invitado y verificación en dos pasos                                                                              |
| ACC-02    | Iniciar sesión con correo, teléfono o Google, con código 2FA si la cuenta lo tiene                                                                                              |
| ACC-03    | Tu cuenta: cerrar sesión                                                                                                                                                        |
| ACC-04    | Recuperar la contraseña y cambiarla desde la cuenta                                                                                                                             |
| ACC-05    | Configurar perfil: nombre, alias, foto con vista previa, correo verificado y favoritos (líneas y paraderos)                                                                     |
| ACC-06    | Preferencias de cuenta: idioma, tema claro/oscuro/automático, notificaciones por tipo y privacidad, con cambios inmediatos y permiso del teléfono                               |
| ACC-07    | Historial personal: viajes vinculados y solicitudes de parada, filtros por fecha o línea y detalle del viaje, siempre como parada solicitada                                    |
| RED-01    | Mapa de inicio (lista de líneas) y detalle con el recorrido en el mapa, sentido, días y horarios                                                                                |
| RED-02    | Paraderos en el mapa y en el panel (con favoritos); detalle: líneas, sentidos y favorito                                                                                        |
| VIA-01    | Subir a una micro: escanear el QR o escribir el código, confirmar y bajarse                                                                                                     |
| VIA-02    | Mi viaje: elegir destino (nombre, código y orden) y solicitar parada                                                                                                            |
| VEH-03    | Pestaña Mis turnos: iniciar/finalizar turno y viaje, estado, incidencias. Pestaña Flota (administrador): incidencias e historial de estados de cada vehículo                    |
| RED-03    | Micros en vivo en el inicio, la línea (solo las de esa línea) y el paradero (las que se acercan)                                                                                |
| ADM-04    | Monitoreo del administrador: mapa con las micros y detalle de cada una                                                                                                          |
| VEH-02    | Aviso de parada al conductor (franja, vibración y sonido) y paradas pendientes en orden                                                                                         |
| VEH-01    | Turno del conductor: comparte el GPS durante el viaje y muestra señal, última hora y siguiente paradero                                                                         |
| ADM-01    | Pestaña Red: crear, editar y activar o desactivar líneas, recorridos y paraderos                                                                                                |
| ADM-02    | Pestaña Flota: registrar, editar y habilitar conductores y vehículos; estados con motivo e historial, QR e incidencias                                                          |
| ADM-03    | Pestaña Turnos: lista, creación, modificación y margen de tolerancia                                                                                                            |
| NTF-01    | Notificaciones del pasajero: campana con avisos sin leer, bandeja con filtro, detalle con fecha y hora, y consulta del viaje o la línea relacionada                             |
| NTF-02    | Notificaciones del conductor: pestaña Avisos, turno próximo, cambios de asignación con Antes/Ahora, incidencias, GPS/conexión y estado del vehículo                             |
| NTF-03    | Notificaciones del administrador: pestaña Avisos, turno no iniciado, incidencias reportadas, vehículos fuera de servicio y viajes sin ubicación; detalle con acceso al registro |

## Pendiente

- Un recorrido sin trazado por las calles se dibuja con líneas rectas entre paraderos (las
  líneas de la red de Antofagasta sí lo tienen; el administrador lo genera en cada recorrido).
- Los textos de la app están en español; el idioma elegido en ACC-06 se guarda en la cuenta para
  cuando se agreguen las traducciones.
