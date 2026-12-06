// ACC-06: catálogo de preferencias de cuenta que la app soporta. El backend es la fuente de
// verdad: valida contra estas listas y las publica en GET /preferencias/opciones.

const IDIOMAS = [
  { valor: 'es', nombre: 'Español' },
  { valor: 'en', nombre: 'English' },
];

const TEMAS = [
  { valor: 'claro', nombre: 'Claro', descripcion: 'La app siempre usa colores claros.' },
  { valor: 'oscuro', nombre: 'Oscuro', descripcion: 'La app siempre usa colores oscuros.' },
  {
    valor: 'automatico',
    nombre: 'Automático',
    descripcion: 'Sigue el tema claro u oscuro configurado en el teléfono.',
  },
];

// Cada tipo de notificación es una columna de preferencias_usuario. Por defecto se avisa de
// lo necesario para el viaje; las novedades quedan desactivadas hasta que la persona las active.
const NOTIFICACIONES = [
  {
    tipo: 'avisos_parada',
    columna: 'notif_avisos_parada',
    nombre: 'Avisos de parada',
    descripcion: 'Te avisamos cuando la micro en la que vas se acerca a tu paradero.',
    predeterminado: true,
  },
  {
    tipo: 'estado_viaje',
    columna: 'notif_estado_viaje',
    nombre: 'Estado del viaje',
    descripcion: 'Cambios de asignación, inicio y término del viaje que estás haciendo.',
    predeterminado: true,
  },
  {
    tipo: 'cambios_servicio',
    columna: 'notif_cambios_servicio',
    nombre: 'Cambios en el servicio',
    descripcion: 'Avisos de líneas suspendidas, desvíos e incidencias que afectan tu recorrido.',
    predeterminado: true,
  },
  {
    tipo: 'novedades',
    columna: 'notif_novedades',
    nombre: 'Novedades y promociones',
    descripcion: 'Noticias de VoyBus y beneficios. Desactivado por defecto.',
    predeterminado: false,
  },
];

// Las opciones de privacidad parten siempre en el valor más protector: compartir la actividad
// reciente requiere que la persona lo habilite.
const PRIVACIDAD = [
  {
    clave: 'mostrar_actividad',
    columna: 'privacidad_mostrar_actividad',
    nombre: 'Mostrar actividad reciente',
    descripcion: 'Permite que otras personas vean tus viajes recientes. Desactivado por defecto.',
    predeterminado: false,
  },
];

/** Valores iniciales, en el mismo formato que devuelve la API. */
const VALORES_POR_DEFECTO = {
  idioma: 'es',
  tema: 'automatico',
  notificaciones: Object.fromEntries(NOTIFICACIONES.map((n) => [n.tipo, n.predeterminado])),
  privacidad: Object.fromEntries(PRIVACIDAD.map((p) => [p.clave, p.predeterminado])),
};

module.exports = { IDIOMAS, TEMAS, NOTIFICACIONES, PRIVACIDAD, VALORES_POR_DEFECTO };
