// Esquemas Zod de ADM-02: registro y edición de conductores y vehículos.
const { z } = require('zod');

const ESTADOS_CUENTA = ['habilitado', 'deshabilitado'];
const ESTADOS_VEHICULO = [
  'operativo',
  'operativo_con_observaciones',
  'en_mantenimiento',
  'fuera_de_servicio',
];

const texto = (nombre, minimo, maximo) =>
  z
    .string({ error: `${nombre} es obligatorio` })
    .trim()
    .min(minimo, `${nombre} debe tener al menos ${minimo} caracteres`)
    .max(maximo, `${nombre} admite hasta ${maximo} caracteres`);

/** Un valor de texto vacío se interpreta como “no enviado”. */
const opcional = (esquema) =>
  z.preprocess((valor) => {
    if (typeof valor === 'string' && valor.trim() === '') return undefined;
    return valor;
  }, esquema.optional());

const correo = opcional(
  z
    .string({ error: 'El correo electrónico debe ser un texto' })
    .trim()
    .toLowerCase()
    .pipe(z.email('El correo electrónico no es válido')),
);

const telefono = opcional(
  z
    .string({ error: 'El teléfono debe ser un texto' })
    .trim()
    // Acepta +56 9 1234 5678, (56) 9-1234-5678, etc. Se guarda solo con dígitos.
    .transform((valor) => valor.replace(/\D/g, ''))
    .pipe(z.string().regex(/^\d{8,15}$/, 'El teléfono debe tener entre 8 y 15 dígitos')),
);

const datosContacto = z
  .string({ error: 'Los datos de contacto deben ser un texto' })
  .trim()
  .max(200, 'Los datos de contacto admiten hasta 200 caracteres')
  .transform((valor) => (valor === '' ? null : valor));

// La contraseña inicial sigue las mismas reglas que el registro público (ACC-01).
const password = z
  .string({ error: 'La contraseña es obligatoria' })
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .max(15, 'La contraseña debe tener como máximo 15 caracteres')
  .regex(/\p{Lu}/u, 'La contraseña debe incluir al menos una letra mayúscula')
  .regex(/\p{Ll}/u, 'La contraseña debe incluir al menos una letra minúscula')
  .regex(/\d/, 'La contraseña debe incluir al menos un número')
  .regex(/[^\p{L}\p{N}\s]/u, 'La contraseña debe incluir al menos un símbolo');

const nombre = texto('El nombre del conductor', 2, 80);

const identificadorConductor = texto('El identificador del conductor', 1, 20)
  .regex(
    /^[A-Za-z0-9-]+$/,
    'El identificador del conductor solo admite letras, números y guiones, sin espacios',
  )
  .transform((valor) => valor.toUpperCase());

const estadoCuenta = z.enum(ESTADOS_CUENTA, {
  error: `El estado debe ser: ${ESTADOS_CUENTA.join(', ')}`,
});

const conductorBody = z
  .object({
    nombre,
    identificador: identificadorConductor,
    correo,
    telefono,
    datos_contacto: datosContacto.optional(),
    password,
    estado: estadoCuenta.optional(),
  })
  .superRefine((datos, ctx) => {
    if (!datos.correo && !datos.telefono) {
      ctx.addIssue({
        code: 'custom',
        path: ['correo'],
        message: 'Indica un correo o un teléfono para la cuenta del conductor',
      });
    }
  });

const conductorCambios = z
  .object({
    nombre: nombre.optional(),
    identificador: identificadorConductor.optional(),
    correo,
    telefono,
    datos_contacto: datosContacto.optional(),
  })
  .refine((datos) => Object.values(datos).some((valor) => valor !== undefined), {
    message: 'No hay cambios que guardar',
  });

const habilitacionBody = z.object({
  habilitado: z.boolean({ error: 'Debes indicar si queda habilitado (true o false)' }),
});

const identificadorVehiculo = texto('El identificador del vehículo', 1, 20)
  .regex(
    /^[A-Za-z0-9-]+$/,
    'El identificador del vehículo solo admite letras, números y guiones, sin espacios',
  )
  .transform((valor) => valor.toUpperCase());

const patente = texto('La patente', 4, 10)
  .regex(/^[A-Za-z0-9-]+$/, 'La patente solo admite letras, números y guiones, sin espacios')
  .transform((valor) => valor.toUpperCase());

const capacidad = z.coerce
  .number({ error: 'La capacidad debe ser un número' })
  .int('La capacidad debe ser un número entero')
  .min(1, 'La capacidad debe ser mayor que cero')
  .max(200, 'La capacidad no puede superar 200 pasajeros');

const estadoVehiculo = z.enum(ESTADOS_VEHICULO, {
  error: `El estado debe ser: ${ESTADOS_VEHICULO.join(', ')}`,
});

const vehiculoBody = z.object({
  identificador: identificadorVehiculo,
  patente,
  capacidad,
  estado_operativo: estadoVehiculo.optional(),
  habilitado: z.boolean({ error: 'Debes indicar si el vehículo queda habilitado' }).optional(),
});

// El estado operativo y la habilitación tienen sus propias rutas: así todo cambio de estado
// queda registrado con fecha, responsable y motivo.
const vehiculoCambios = z
  .object({
    identificador: identificadorVehiculo.optional(),
    patente: patente.optional(),
    capacidad: capacidad.optional(),
  })
  .refine((datos) => Object.values(datos).some((valor) => valor !== undefined), {
    message: 'No hay cambios que guardar',
  });

const estadoVehiculoBody = z.object({
  estado_operativo: estadoVehiculo,
  motivo: texto('El motivo del cambio', 3, 500),
});

const busqueda = opcional(
  z
    .string({ error: 'La búsqueda debe ser un texto' })
    .trim()
    .max(60, 'La búsqueda admite hasta 60 caracteres'),
);

/** En la URL, "true"/"1" y "false"/"0" se convierten a booleano. */
const booleanoQuery = z.preprocess(
  (valor) => {
    if (valor === undefined || valor === '') return undefined;
    if (valor === true || valor === 'true' || valor === '1') return true;
    if (valor === false || valor === 'false' || valor === '0') return false;
    return valor;
  },
  z.boolean({ error: 'Debe ser true o false' }).optional(),
);

const listarConductoresQuery = z.object({
  q: busqueda,
  estado: estadoCuenta.optional(),
});

const listarVehiculosQuery = z.object({
  q: busqueda,
  estado_operativo: estadoVehiculo.optional(),
  habilitado: booleanoQuery,
});

module.exports = {
  conductorBody,
  conductorCambios,
  habilitacionBody,
  estadoVehiculoBody,
  vehiculoBody,
  vehiculoCambios,
  listarConductoresQuery,
  listarVehiculosQuery,
};
