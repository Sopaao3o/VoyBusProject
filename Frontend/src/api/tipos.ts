// Formas de los datos que devuelve el backend (ver Backend/README.md).

export type EstadoServicio = 'activa' | 'suspendida';

export interface Linea {
  id: number;
  codigo: string;
  nombre: string;
  color: string;
  /** Color del número de la línea (el de su letrero real); null = automático. */
  color_texto?: string | null;
  estado_servicio: EstadoServicio;
  aviso?: string;
  /** Primer y último paradero del recorrido de ida (no vienen dentro del detalle de un paradero). */
  punto_inicio?: string | null;
  punto_termino?: string | null;
}

export interface Paradero {
  id: number;
  codigo: string;
  nombre: string;
  latitud: number;
  longitud: number;
}

export interface ParaderoDeRecorrido extends Paradero {
  orden: number;
}

export interface Recorrido {
  id: number;
  sentido: 'ida' | 'vuelta';
  dias_funcionamiento: string;
  horarios: string;
  paraderos: ParaderoDeRecorrido[];
  /** Camino por las calles, puntos [latitud, longitud]. null = tramos rectos entre paraderos. */
  trazado?: Trazado | null;
}

/** Puntos [latitud, longitud] de un recorrido por las calles. */
export type Trazado = [number, number][];

export interface LineaDetalle extends Linea {
  recorridos: Recorrido[];
}

export type Sentido = 'ida' | 'vuelta';

/** Una línea que pasa por un paradero, con los sentidos (recorridos) en que lo hace. */
export interface LineaDeParadero extends Linea {
  sentidos: Sentido[];
  recorridos: { id: number; sentido: Sentido }[];
}

export interface ParaderoDetalle extends Paradero {
  lineas: LineaDeParadero[];
}

export type Rol = 'administrador' | 'conductor' | 'pasajero';

// ───── ADM-03: turnos ─────

export type EstadoTurno = 'programado' | 'en_curso' | 'finalizado';

export interface TurnoResumen {
  id: number;
  conductor_id: number;
  conductor_nombre: string;
  vehiculo_id: number;
  vehiculo_identificador: string;
  inicio_planificado: string;
  termino_planificado: string;
  margen_tolerancia_min: number;
  estado: EstadoTurno;
}

export interface ViajeDeTurno {
  id: number;
  orden_en_turno: number;
  recorrido_id: number;
  inicio_planificado: string;
  termino_planificado: string;
  sentido: 'ida' | 'vuelta';
  linea_id: number;
  linea_codigo: string;
  linea_nombre: string;
  estado: string;
  inicio_real?: string | null;
  termino_real?: string | null;
  justificacion_atraso?: string | null;
}

export interface TurnoDetalle extends TurnoResumen {
  vehiculo: { identificador: string; patente: string; estado_operativo: string };
  viajes: ViajeDeTurno[];
}

export interface ConductorOpcion {
  id: number;
  nombre: string;
  habilitado: boolean;
}

export interface VehiculoOpcion {
  id: number;
  identificador: string;
  patente: string;
  capacidad: number;
  estado_operativo: string;
  asignable: boolean;
}

export interface ViajeNuevo {
  recorrido_id: number;
  inicio_planificado: string;
  termino_planificado: string;
}

export interface TurnoNuevo {
  conductor_id: number;
  vehiculo_id: number;
  inicio_planificado: string;
  termino_planificado: string;
  margen_tolerancia_min?: number;
  viajes: ViajeNuevo[];
}

export interface Configuracion {
  margen_tolerancia_min: number;
  actualizado_en: string | null;
}

// ───── VEH-03: vista del conductor ─────

export type EstadoPuntualidad = 'a_tiempo' | 'atraso' | 'termino_anticipado';

export interface Puntualidad {
  minutos: number;
  estado: EstadoPuntualidad;
}

export interface EvaluacionHoras {
  inicio: Puntualidad | null;
  termino: Puntualidad | null;
}

export type EstadoVehiculo =
  'operativo' | 'operativo_con_observaciones' | 'en_mantenimiento' | 'fuera_de_servicio';

export interface ViajeConductor extends ViajeDeTurno {
  evaluacion: EvaluacionHoras;
}

export interface TurnoConductor extends Omit<TurnoDetalle, 'viajes'> {
  inicio_real: string | null;
  termino_real: string | null;
  justificacion_atraso: string | null;
  estado_vehiculo_recibido: EstadoVehiculo | null;
  estado_vehiculo_entregado: EstadoVehiculo | null;
  evaluacion: EvaluacionHoras;
  viajes: ViajeConductor[];
}

export interface EstadoVehiculoBody {
  estado_vehiculo: 'operativo' | 'operativo_con_observaciones' | 'fuera_de_servicio';
  descripcion?: string;
}

export interface GrupoSolicitudes {
  paradero: { id: number; codigo: string; nombre: string; orden: number };
  total: number;
  solicitudes: { id: number; pasajero_nombre: string; estado: string; creada_en: string }[];
}

// ───── VIA-02: pasajero ─────

export type EstadoSolicitud = 'enviada' | 'proxima' | 'cerrada';

export interface SolicitudParada {
  id: number;
  viaje_id: number;
  estado: EstadoSolicitud;
  motivo_cierre: 'paradero_superado' | 'viaje_finalizado' | null;
  motivo_cierre_texto: string | null;
  creada_en: string;
  cerrada_en: string | null;
  paradero: { id: number; codigo: string; nombre: string; orden: number | null };
}

export interface ParaderosDisponibles {
  /** VIA-03: hora de la última ubicación de la micro y si la información está atrasada. */
  ubicacion_vehiculo: {
    /** Última posición conocida de la micro (null si todavía no envía). */
    latitud: number | null;
    longitud: number | null;
    registrado_en: string | null;
    segundos_desde_actualizacion: number | null;
    informacion_atrasada: boolean;
  };
  viaje: {
    id: number;
    estado: string;
    sentido: 'ida' | 'vuelta';
    linea_codigo: string;
    linea_nombre: string;
    ultimo_orden_superado: number;
    linea_color: string;
    linea_color_texto?: string | null;
  };
  /** Todo el recorrido, para el mapa. */
  recorrido: {
    id: number;
    paraderos: (ParaderoDeRecorrido & { superado: boolean })[];
    trazado: Trazado | null;
  };
  /** Los paraderos que faltan (donde todavía se puede pedir parada). */
  paraderos: ParaderoDeRecorrido[];
  mi_solicitud: SolicitudParada | null;
}

// ───── ACC-01: registro de pasajero ─────

export type CanalVerificacion = 'correo' | 'telefono';

/** Cuenta tal como la devuelve la API (sin contraseña ni código). */
export interface UsuarioSesion {
  id: number;
  nombre: string;
  correo: string | null;
  telefono: string | null;
  rol: Rol;
  estado: string;
  tipo_acceso: string;
  correo_verificado: boolean;
  telefono_verificado: boolean;
  dos_factores_activo: boolean;
  fecha_registro: string;
  /** ACC-05: la sesión de acceso no los incluye; se completan al abrir el perfil. */
  alias?: string | null;
  foto?: string | null;
}

export interface RegistroPasajeroBody {
  nombre: string;
  correo?: string;
  telefono?: string;
  password: string;
  confirmacion: string;
  acepta_terminos: true;
}

export interface VerificacionPendiente {
  requerida: boolean;
  canal: CanalVerificacion;
  expira_en: string;
  /** Solo en desarrollo: el backend no tiene servicio de correo/SMS todavía. */
  codigo_desarrollo?: string;
}

export interface RegistroPasajeroRespuesta {
  usuario: UsuarioSesion;
  verificacion: VerificacionPendiente;
}

export interface VerificarContactoBody {
  correo?: string;
  telefono?: string;
  codigo: string;
}

export interface SesionAutenticada {
  usuario: UsuarioSesion;
  token: string;
  token_type: 'Bearer';
  expira_en: string;
}

// ───── ACC-02 a ACC-04: sesión, 2FA y contraseña ─────

export interface InicioSesionBody {
  correo?: string;
  telefono?: string;
  password: string;
}

/** La contraseña fue correcta, pero la cuenta pide el código de la app autenticadora. */
export interface Desafio2fa {
  requiere_2fa: true;
  usuario: UsuarioSesion;
  desafio: string;
  expira_en: string;
}

export type RespuestaInicioSesion = SesionAutenticada | Desafio2fa;

export interface Configuracion2fa {
  secreto: string;
  cuenta: string;
  emisor: string;
  otpauth_url: string;
  instrucciones: string;
}

export interface Respuesta2fa {
  mensaje: string;
  usuario: UsuarioSesion;
}

export interface RespuestaRecuperacion {
  mensaje: string;
  /** Solo en desarrollo: el backend no tiene servicio de correo todavía. */
  token_desarrollo?: string;
  expira_en?: string;
}

export interface CambioPasswordBody {
  password_actual: string;
  password: string;
  confirmacion: string;
}

export interface RespuestaCambioPassword {
  mensaje: string;
  token: string;
  token_type: 'Bearer';
  expira_en: string;
}

// ───── ACC-05: configurar perfil ─────

/** Perfil completo del pasajero (incluye alias, foto y correo pendiente). */
export interface Perfil {
  id: number;
  nombre: string;
  alias: string | null;
  correo: string | null;
  telefono: string | null;
  foto: string | null;
  rol: Rol;
  estado: string;
  tipo_acceso: string;
  correo_verificado: boolean;
  telefono_verificado: boolean;
  dos_factores_activo: boolean;
  fecha_registro: string;
  correo_pendiente: { correo: string; expira_en: string | null } | null;
}

/** Un campo omitido no cambia; null o '' quitan el alias o la foto. */
export interface ActualizarPerfilBody {
  nombre?: string;
  alias?: string | null;
  foto?: string | null;
}

/** Respuesta tras pedir el cambio de correo. El código solo llega en desarrollo. */
export interface SolicitudCambioCorreo {
  mensaje: string;
  correo_pendiente: string;
  verificacion: { requerida: boolean; canal: CanalVerificacion; expira_en: string };
  codigo_desarrollo?: string;
}

/** Línea favorita tal como la devuelve /favoritos/lineas. */
export interface LineaFavorita {
  id: number;
  codigo: string;
  nombre: string;
  color: string;
  color_texto?: string | null;
  /** Activa, suspendida o desactivada (el administrador puede desactivarla). */
  estado_servicio: string;
}

// ───── VEH-03: lo que informan los conductores, visto por el administrador ─────

export interface Incidencia {
  id: number;
  conductor_id: number;
  conductor_nombre: string;
  vehiculo_id: number;
  vehiculo_identificador: string;
  turno_id: number;
  tipo: 'vehiculo' | 'recorrido';
  descripcion: string;
  fecha: string;
}

export interface CambioEstadoVehiculo {
  id: number;
  vehiculo_id: number;
  responsable_id: number;
  responsable_nombre: string;
  estado_anterior: string;
  estado_nuevo: string;
  motivo: string | null;
  fecha: string;
}

// ───── ADM-02: conductores y vehículos (administrador) ─────

export type EstadoCuentaConductor = 'habilitado' | 'deshabilitado';

/** Conductor tal como lo devuelve /admin/flota/conductores. */
export interface ConductorAdmin {
  id: number;
  nombre: string;
  identificador: string | null;
  correo: string | null;
  telefono: string | null;
  datos_contacto: string | null;
  estado: EstadoCuentaConductor;
  habilitado: boolean;
  dos_factores_activo: boolean;
  fecha_registro: string | null;
}

export interface ConductorNuevo {
  nombre: string;
  identificador: string;
  correo?: string;
  telefono?: string;
  datos_contacto?: string;
  password: string;
  estado?: EstadoCuentaConductor;
}

/** Un campo omitido conserva su valor actual; la contraseña no se cambia al editar. */
export interface ConductorCambios {
  nombre?: string;
  identificador?: string;
  correo?: string;
  telefono?: string;
  datos_contacto?: string;
}

export interface FiltrosConductores {
  q?: string;
  estado?: EstadoCuentaConductor;
}

/** Vehículo del listado de ADM-02, con sus incidencias acumuladas. */
export interface VehiculoAdmin {
  id: number;
  identificador: string;
  patente: string;
  capacidad: number;
  estado_operativo: EstadoVehiculo;
  habilitado: boolean;
  /** Habilitado y con un estado que permite asignarlo a turnos nuevos. */
  asignable: boolean;
  total_incidencias: number;
}

export interface VehiculoAdminDetalle extends VehiculoAdmin {
  historial_estados: CambioEstadoVehiculo[];
  incidencias: Incidencia[];
}

export interface VehiculoNuevo {
  identificador: string;
  patente: string;
  capacidad: number;
  estado_operativo?: EstadoVehiculo;
  habilitado?: boolean;
}

/** Un campo omitido conserva su valor actual; el estado y la habilitación tienen su ruta. */
export interface VehiculoCambios {
  identificador?: string;
  patente?: string;
  capacidad?: number;
}

export interface CambioEstadoVehiculoBody {
  estado_operativo: EstadoVehiculo;
  /** Obligatorio: explica por qué cambió el estado (3 a 500 caracteres). */
  motivo: string;
}

export interface FiltrosVehiculos {
  q?: string;
  estado_operativo?: EstadoVehiculo;
  habilitado?: boolean;
}

// ───── VEH-01: ubicación del vehículo ─────

export type OrigenUbicacion = 'gps' | 'simulador';

export interface UbicacionBody {
  latitud: number;
  longitud: number;
  precision_m?: number;
  origen?: OrigenUbicacion;
}

/** Lo que responde el servidor a cada posición: hasta dónde llegó el vehículo. */
export interface AvanceViaje {
  viaje_id: number;
  registrado_en: string;
  origen: OrigenUbicacion;
  ultimo_orden_superado: number;
  siguiente_paradero: ParaderoDeRecorrido | null;
  precision_insuficiente: boolean;
  fuera_de_recorrido: boolean;
  solicitudes_cerradas: number;
}

// ───── RED-03 y ADM-04: vehículos en circulación ─────

export interface VehiculoCirculacion {
  viaje_id: number;
  vehiculo: { id: number; identificador: string };
  linea: {
    id: number;
    codigo: string;
    nombre: string;
    color: string;
    color_texto?: string | null;
  };
  recorrido: { id: number; sentido: Sentido; destino: string | null };
  ultima_ubicacion: { latitud: number; longitud: number; registrado_en: string } | null;
  segundos_desde_actualizacion: number | null;
  /** Más de 30 s sin datos: se muestra la última posición conocida, avisando que está atrasada. */
  ubicacion_atrasada: boolean;
  ultimo_orden_superado: number;
  siguiente_paradero: ParaderoDeRecorrido | null;
}

/** Una micro que se dirige a un paradero. */
export interface MicroProxima extends VehiculoCirculacion {
  /** Paraderos que le faltan antes de llegar (0 = este es su próximo paradero). */
  paraderos_antes: number;
  distancia_m: number | null;
}

export interface ParaderoCercano extends Paradero {
  distancia_m: number;
}

export interface VehiculoMonitoreo extends VehiculoCirculacion {
  conductor: { id: number; nombre: string };
  turno: {
    id: number;
    estado: EstadoTurno;
    inicio_planificado: string;
    termino_planificado: string;
    inicio_real: string | null;
  };
  estado_vehiculo: EstadoVehiculo;
  solicitudes_pendientes: {
    paradero: { id: number; codigo: string; nombre: string; orden: number };
    total: number;
  }[];
  incidencias: { id: number; tipo: 'vehiculo' | 'recorrido'; descripcion: string; fecha: string }[];
}

export interface Monitoreo {
  resumen: {
    en_circulacion: number;
    con_ubicacion_atrasada: number;
    con_incidencias: number;
    solicitudes_pendientes: number;
  };
  vehiculos: VehiculoMonitoreo[];
}

export interface EstadoFlotaSimulada {
  activa: boolean;
  vehiculos: { identificador: string; linea: string; viaje_id: number; avance: number }[];
}

// ───── VIA-01: vinculación con un vehículo ─────

/** La micro con su viaje en curso, tal como se muestra para confirmar. */
export interface MicroParaVincular {
  viaje_id: number;
  vehiculo: { id: number; identificador: string };
  linea: {
    id: number;
    codigo: string;
    nombre: string;
    color: string;
    color_texto?: string | null;
  };
  recorrido: { id: number; sentido: Sentido };
  destino: string | null;
}

export interface Vinculacion extends MicroParaVincular {
  id: number;
  creada_en: string;
}

// ───── VEH-02: avisos de parada para el conductor ─────

export interface ParaderoSolicitado {
  paradero: { id: number; codigo: string; nombre: string; orden: number };
  total: number;
}

export interface AlertasParada {
  /** Paraderos con solicitudes pendientes, en el orden del recorrido. */
  pendientes: ParaderoSolicitado[];
  /** Solicitudes que todavía no se le habían avisado (no se repiten). */
  nuevas: (ParaderoSolicitado & { nuevas: number })[];
  total_pendientes: number;
}

// ───── ADM-01: gestión de la red (administrador) ─────

export type EstadoLinea = 'activa' | 'suspendida' | 'desactivada';

export interface LineaAdmin {
  id: number;
  codigo: string;
  nombre: string;
  color: string;
  color_texto?: string | null;
  estado_servicio: EstadoLinea;
  recorridos: { id: number; sentido: Sentido; activo: boolean; total_paraderos: number }[];
}

export interface ParaderoDeRecorridoAdmin extends ParaderoDeRecorrido {
  activo: boolean;
}

export interface RecorridoAdmin {
  id: number;
  linea_id: number;
  sentido: Sentido;
  dias_funcionamiento: string;
  horarios: string;
  activo: boolean;
  viajes_en_curso: number;
  paraderos: ParaderoDeRecorridoAdmin[];
  trazado: Trazado | null;
  trazado_actualizado_en: string | null;
}

export interface LineaAdminDetalle extends Omit<LineaAdmin, 'recorridos'> {
  recorridos: RecorridoAdmin[];
}

export interface ParaderoAdmin extends Paradero {
  activo: boolean;
  total_recorridos: number;
}

export interface ParaderoAdminDetalle extends Paradero {
  activo: boolean;
  recorridos: { id: number; linea_codigo: string; sentido: Sentido; orden: number }[];
  viajes_en_curso: number;
}

export interface LineaBody {
  codigo: string;
  nombre: string;
  color: string;
  color_texto?: string | null;
  estado_servicio?: EstadoLinea;
}

export interface RecorridoBody {
  sentido: Sentido;
  dias_funcionamiento: string;
  horarios: string;
  activo?: boolean;
  paraderos: number[];
}

export interface ParaderoBody {
  codigo: string;
  nombre: string;
  latitud: number;
  longitud: number;
  activo?: boolean;
}

// ───── ADM-01: cambiar toda la red (red real de Antofagasta o de prueba) ─────

export interface ResultadoCambioRed {
  lineas_creadas: number;
  lineas_actualizadas: number;
  lineas_desactivadas: number;
  paraderos_creados: number;
  paraderos_actualizados: number;
  paraderos_desactivados: number;
}

export interface TareaGenerarRed {
  estado: 'inactiva' | 'en_curso' | 'lista' | 'error';
  fase?: 'descargando' | 'trazando' | 'aplicando' | 'lista';
  mensaje?: string;
  /** Recorridos trazados de `total`. */
  hechos?: number;
  total?: number;
  avisos?: string[];
  resultado?: ResultadoCambioRed;
  iniciada_en?: string;
  terminada_en?: string;
}

export interface EstadoRed {
  red_actual: 'antofagasta' | 'prueba';
  /** La red de Antofagasta ya generada, o null si todavía no se genera. */
  archivo: { generado_en: string | null; lineas: string[]; total_paraderos: number } | null;
  tarea: TareaGenerarRed;
}

// ───── ACC-06: preferencias de cuenta ─────

export type Idioma = 'es' | 'en';
export type Tema = 'claro' | 'oscuro' | 'automatico';
export type TipoNotificacion = 'avisos_parada' | 'estado_viaje' | 'cambios_servicio' | 'novedades';
export type ClavePrivacidad = 'mostrar_actividad';

/** Preferencias de la cuenta tal como las devuelve la API. */
export interface Preferencias {
  idioma: Idioma;
  tema: Tema;
  notificaciones: Record<TipoNotificacion, boolean>;
  privacidad: Record<ClavePrivacidad, boolean>;
  actualizado_en: string | null;
}

export interface OpcionIdioma {
  valor: Idioma;
  nombre: string;
}

export interface OpcionTema {
  valor: Tema;
  nombre: string;
  descripcion: string;
}

export interface OpcionNotificacion {
  tipo: TipoNotificacion;
  nombre: string;
  descripcion: string;
  predeterminado: boolean;
}

export interface OpcionPrivacidad {
  clave: ClavePrivacidad;
  nombre: string;
  descripcion: string;
  predeterminado: boolean;
}

/** Catálogo de opciones que la app soporta (GET /preferencias/opciones). */
export interface OpcionesPreferencias {
  idiomas: OpcionIdioma[];
  temas: OpcionTema[];
  notificaciones: OpcionNotificacion[];
  privacidad: OpcionPrivacidad[];
}

/** Cambio parcial: lo que no se envía conserva su valor. */
export interface ActualizarPreferenciasBody {
  idioma?: Idioma;
  tema?: Tema;
  notificaciones?: Partial<Record<TipoNotificacion, boolean>>;
  privacidad?: Partial<Record<ClavePrivacidad, boolean>>;
}

// ───── ACC-07: historial personal ─────

/** Línea tal como quedó guardada en un registro del historial (puede estar desactivada). */
export interface LineaHistorial {
  id: number;
  codigo: string;
  nombre: string;
  color: string;
  color_texto?: string | null;
  estado_servicio: EstadoLinea;
}

export interface RecorridoHistorial {
  id: number;
  sentido: Sentido;
  activo: boolean;
}

/** Paradero solicitado en el historial; no incluye coordenadas. */
export interface ParaderoHistorial {
  id: number;
  codigo: string;
  nombre: string;
  activo: boolean;
  orden: number | null;
}

export type MotivoCierreSolicitud =
  'paradero_superado' | 'viaje_finalizado' | 'pasajero_desvinculado';

export interface SolicitudHistorial {
  id: number;
  estado: EstadoSolicitud;
  estado_texto: string;
  motivo_cierre: MotivoCierreSolicitud | null;
  motivo_cierre_texto: string | null;
  creada_en: string;
  cerrada_en: string | null;
  paradero: ParaderoHistorial | null;
  /** Recuerda que el paradero es el solicitado, no una bajada confirmada. */
  nota: string;
}

export interface VinculacionHistorial {
  creada_en: string;
  terminada_en: string | null;
  motivo_termino: 'desvinculado' | 'viaje_finalizado' | null;
  motivo_termino_texto: string | null;
  activa: boolean;
}

/** Un viaje vinculado de la cuenta, con todas sus solicitudes de parada. */
export interface RegistroHistorial {
  id: number;
  fecha: string;
  linea: LineaHistorial;
  recorrido: RecorridoHistorial;
  paradero_solicitado: ParaderoHistorial | null;
  solicitud: SolicitudHistorial | null;
  solicitudes: SolicitudHistorial[];
  total_solicitudes: number;
  vinculacion: VinculacionHistorial;
  aclaracion: string;
}

export interface ViajeHistorial {
  id: number;
  estado: string;
  inicio_planificado: string;
  termino_planificado: string;
  inicio_real: string | null;
  termino_real: string | null;
  ultimo_orden_superado: number;
}

export interface HistorialDetalle extends RegistroHistorial {
  viaje: ViajeHistorial;
  vehiculo: { id: number; identificador: string; patente: string } | null;
}

/** Filtros de GET /historial; la fecha es un día local AAAA-MM-DD. */
export interface FiltrosHistorial {
  fecha?: string;
  linea_id?: number;
}

// ───── NTF-01: notificaciones al pasajero ─────

export type TipoAvisoPasajero =
  | 'parada_proxima'
  | 'viaje_finalizado_antes_destino'
  | 'incidencia_recorrido'
  | 'linea_favorita_suspendida';

/** Línea relacionada con un aviso de NTF-01. */
export interface LineaAviso {
  id: number;
  codigo: string;
  nombre: string;
  color: string;
  color_texto?: string | null;
  estado_servicio: EstadoLinea;
}

/** Viaje relacionado con un aviso de NTF-01, con lo necesario para consultarlo. */
export interface ViajeAviso {
  id: number;
  estado: string;
  inicio_real: string | null;
  termino_real: string | null;
  linea: Pick<Linea, 'id' | 'codigo' | 'nombre' | 'color'> | null;
  recorrido: { id: number; sentido: Sentido } | null;
  vehiculo: { id: number; identificador: string; patente: string } | null;
  destino: { id: number; codigo: string; nombre: string } | null;
}

/**
 * NTF-01: aviso dentro de la app. Incluye una descripción breve, fecha y hora, y el viaje
 * o la línea que se puede consultar al abrirlo. `relacionado` resume el enlace principal.
 */
export interface NotificacionPasajero {
  id: number;
  tipo: TipoAvisoPasajero;
  mensaje: string;
  creada_en: string;
  leida: boolean;
  viaje_id: number | null;
  linea_id: number | null;
  solicitud_parada_id: number | null;
  incidencia_id: number | null;
  viaje: ViajeAviso | null;
  linea: LineaAviso | null;
  relacionado: { tipo: 'viaje' | 'linea'; id: number } | null;
}

/** Respuesta de GET /notificaciones: la lista y el total de avisos sin leer. */
export interface ListaNotificaciones {
  notificaciones: NotificacionPasajero[];
  total: number;
  no_leidas: number;
}

export interface FiltrosNotificaciones {
  /** true = leídas, false = sin leer. Omitido = todas. */
  leida?: boolean;
  tipo?: TipoAvisoPasajero;
}

// ───── NTF-02: notificaciones al conductor ─────

export type TipoAvisoConductor =
  | 'turno_proximo'
  | 'cambio_asignacion'
  | 'incidencia_recorrido'
  | 'perdida_gps_conexion'
  | 'cambio_estado_vehiculo';

/** Vehículo relacionado con un aviso del conductor. */
export interface VehiculoAvisoConductor {
  id: number;
  identificador: string;
  patente: string;
  estado_operativo: EstadoVehiculo;
  habilitado: boolean;
}

/** Viaje de un turno, con la línea y el sentido para poder consultarlo. */
export interface ViajeAvisoConductor {
  id: number;
  orden_en_turno: number;
  estado: string;
  recorrido_id: number;
  linea_id: number | null;
  linea_codigo: string | null;
  linea_nombre: string | null;
  sentido: Sentido | null;
  inicio_planificado: string;
  termino_planificado: string;
  inicio_real: string | null;
  termino_real: string | null;
}

/** Turno relacionado con un aviso de NTF-02. */
export interface TurnoAvisoConductor {
  id: number;
  estado: EstadoTurno;
  inicio_planificado: string;
  termino_planificado: string;
  inicio_real: string | null;
  termino_real: string | null;
  margen_tolerancia_min: number;
  vehiculo: VehiculoAvisoConductor | null;
  viajes: ViajeAvisoConductor[];
}

/** Viaje en curso de un aviso de pérdida de GPS o conexión. */
export interface ViajeRelacionadoAvisoConductor {
  id: number;
  estado: string;
  recorrido_id: number;
  inicio_planificado: string;
  termino_planificado: string;
  inicio_real: string | null;
  termino_real: string | null;
}

export interface IncidenciaAvisoConductor {
  id: number;
  tipo: 'vehiculo' | 'recorrido';
  descripcion: string;
  fecha: string;
  turno_id: number | null;
  vehiculo_id: number;
}

export interface CambioEstadoVehiculoAvisoConductor {
  id: number;
  estado_anterior: string;
  estado_nuevo: string;
  motivo: string | null;
  fecha: string;
  responsable: { id: number; nombre: string } | null;
}

/** Un campo que cambió en la asignación del turno, con su valor anterior y el nuevo. */
export interface CambioDeAsignacion {
  campo: string;
  etiqueta: string;
  anterior: unknown;
  nuevo: unknown;
}

export interface CambioAsignacion {
  id: number;
  accion: 'modificacion' | 'asignado' | 'retirado';
  fecha: string;
  cambios: CambioDeAsignacion[];
}

/**
 * NTF-02: aviso dentro de la app para el conductor. Incluye la información relacionada
 * (turno, vehículo, viaje, incidencia o cambio) para poder consultarla al abrirlo.
 */
export interface NotificacionConductor {
  id: number;
  tipo: TipoAvisoConductor;
  mensaje: string;
  creada_en: string;
  leida: boolean;
  turno_id: number | null;
  vehiculo_id: number | null;
  viaje_id: number | null;
  incidencia_id: number | null;
  historial_estado_vehiculo_id: number | null;
  cambio_turno_id: number | null;
  turno: TurnoAvisoConductor | null;
  vehiculo: VehiculoAvisoConductor | null;
  incidencia: IncidenciaAvisoConductor | null;
  cambio_estado_vehiculo: CambioEstadoVehiculoAvisoConductor | null;
  cambio_asignacion: CambioAsignacion | null;
  viaje: ViajeRelacionadoAvisoConductor | null;
  relacionado: { tipo: 'incidencia' | 'viaje' | 'turno' | 'vehiculo'; id: number } | null;
}

/** Respuesta de GET /conductor/notificaciones: la lista y el total de avisos sin leer. */
export interface ListaNotificacionesConductor {
  notificaciones: NotificacionConductor[];
  total: number;
  no_leidas: number;
}

export interface FiltrosNotificacionesConductor {
  /** true = leídas, false = sin leer. Omitido = todas. */
  leida?: boolean;
  tipo?: TipoAvisoConductor;
}

// ───── NTF-03: notificaciones al administrador ─────

export type TipoAvisoAdministrador =
  | 'turno_no_iniciado'
  | 'incidencia_reportada'
  | 'vehiculo_fuera_de_servicio'
  | 'viaje_sin_ubicacion';

/** Conductor o responsable que aparece en un aviso del administrador. */
export interface PersonaAvisoAdmin {
  id: number;
  nombre: string;
}

/** Vehículo relacionado con un aviso del administrador. */
export interface VehiculoAvisoAdmin {
  id: number;
  identificador: string;
  patente: string;
  capacidad: number;
  estado_operativo: EstadoVehiculo;
  habilitado: boolean;
}

/** Viaje de un turno, con la línea y el sentido para poder consultarlo. */
export interface ViajeDeTurnoAvisoAdmin {
  id: number;
  orden_en_turno: number;
  estado: string;
  recorrido_id: number;
  linea_id: number | null;
  linea_codigo: string | null;
  linea_nombre: string | null;
  sentido: Sentido | null;
  inicio_planificado: string;
  termino_planificado: string;
  inicio_real: string | null;
  termino_real: string | null;
}

/** Turno relacionado con un aviso del administrador. */
export interface TurnoAvisoAdmin {
  id: number;
  estado: EstadoTurno;
  inicio_planificado: string;
  termino_planificado: string;
  inicio_real: string | null;
  termino_real: string | null;
  margen_tolerancia_min: number;
  conductor: PersonaAvisoAdmin | null;
  vehiculo: VehiculoAvisoAdmin | null;
  viajes: ViajeDeTurnoAvisoAdmin[];
}

/** Viaje en curso de un aviso de falta de actualización de ubicación. */
export interface ViajeAvisoAdmin {
  id: number;
  estado: string;
  turno_id: number;
  recorrido_id: number;
  linea: Pick<Linea, 'id' | 'codigo' | 'nombre' | 'color'> | null;
  recorrido: { id: number; sentido: Sentido } | null;
  inicio_planificado: string;
  termino_planificado: string;
  inicio_real: string | null;
  termino_real: string | null;
  conductor: PersonaAvisoAdmin | null;
  vehiculo: VehiculoAvisoAdmin | null;
}

/** Incidencia informada por un conductor que originó un aviso del administrador. */
export interface IncidenciaAvisoAdmin {
  id: number;
  tipo: 'vehiculo' | 'recorrido';
  descripcion: string;
  fecha: string;
  turno_id: number | null;
  vehiculo_id: number;
  conductor: PersonaAvisoAdmin | null;
  vehiculo: VehiculoAvisoAdmin | null;
}

/** Cambio de estado operativo de un vehículo que originó un aviso del administrador. */
export interface CambioEstadoVehiculoAvisoAdmin {
  id: number;
  estado_anterior: string;
  estado_nuevo: string;
  motivo: string | null;
  fecha: string;
  vehiculo: VehiculoAvisoAdmin | null;
  responsable: PersonaAvisoAdmin | null;
}

/**
 * NTF-03: aviso dentro de la app para el administrador. Incluye el motivo, la fecha y la
 * información relacionada (turno, viaje, incidencia o vehículo) para poder revisarla al abrirlo.
 */
export interface NotificacionAdministrador {
  id: number;
  tipo: TipoAvisoAdministrador;
  mensaje: string;
  creada_en: string;
  leida: boolean;
  turno_id: number | null;
  vehiculo_id: number | null;
  viaje_id: number | null;
  incidencia_id: number | null;
  historial_estado_vehiculo_id: number | null;
  conductor: PersonaAvisoAdmin | null;
  vehiculo: VehiculoAvisoAdmin | null;
  turno: TurnoAvisoAdmin | null;
  viaje: ViajeAvisoAdmin | null;
  incidencia: IncidenciaAvisoAdmin | null;
  cambio_estado_vehiculo: CambioEstadoVehiculoAvisoAdmin | null;
  relacionado: { tipo: 'incidencia' | 'vehiculo' | 'viaje' | 'turno'; id: number } | null;
}

/** Respuesta de GET /admin/notificaciones: la lista y el total de avisos sin leer. */
export interface ListaNotificacionesAdministrador {
  notificaciones: NotificacionAdministrador[];
  total: number;
  no_leidas: number;
}

export interface FiltrosNotificacionesAdministrador {
  /** true = leídas, false = sin leer. Omitido = todas. */
  leida?: boolean;
  tipo?: TipoAvisoAdministrador;
}
