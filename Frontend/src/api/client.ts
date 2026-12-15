import { API_URL } from '../config';

/** Error de la API con el formato { error: { code, message, details } }. */
export interface DetalleError {
  campo: string;
  mensaje: string;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public detalles: DetalleError[] = [],
  ) {
    super(message);
  }

  /** Mensaje listo para mostrar: el general más el motivo de cada campo inválido. */
  get textoCompleto() {
    if (this.detalles.length === 0) return this.message;
    return `${this.message}:\n${this.detalles.map((d) => `• ${d.mensaje}`).join('\n')}`;
  }
}

/** Texto para mostrar al usuario a partir de cualquier error. */
export function textoDeError(e: unknown) {
  return e instanceof ApiError ? e.textoCompleto : 'Ocurrió un error inesperado.';
}

// JWT de la sesión (ACC-02). Lo fija SesionProvider al iniciar o cerrar sesión.
let token: string | null = null;
export function fijarToken(nuevo: string | null) {
  token = nuevo;
}

// Aviso para la app cuando el servidor rechaza la sesión (expiró o fue cerrada).
let alPerderSesion: (() => void) | null = null;
export function avisarSesionPerdida(aviso: (() => void) | null) {
  alPerderSesion = aviso;
}
const CODIGOS_SESION_PERDIDA = ['TOKEN_INVALIDO', 'SESION_CERRADA'];

const ESPERA_MAXIMA_MS = 15000;

interface Respuesta<T> {
  data: T;
  meta?: Record<string, unknown>;
}

export async function api<T>(
  ruta: string,
  opciones: { method?: string; body?: unknown } = {},
): Promise<Respuesta<T>> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opciones.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token !== null) headers.Authorization = `Bearer ${token}`;

  // Si el servidor no responde (IP equivocada, PC apagado), se corta a los 15 s en vez de
  // dejar la pantalla cargando para siempre.
  const control = new AbortController();
  const corte = setTimeout(() => control.abort(), ESPERA_MAXIMA_MS);
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1${ruta}`, {
      method: opciones.method ?? 'GET',
      headers,
      body: opciones.body !== undefined ? JSON.stringify(opciones.body) : undefined,
      signal: control.signal,
    });
  } catch {
    clearTimeout(corte);
    throw new ApiError(
      0,
      'SIN_CONEXION',
      `No se pudo conectar con el servidor (${API_URL}). Revisa que el backend esté encendido y que la dirección sea la correcta.`,
    );
  }
  clearTimeout(corte);

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    if (token !== null && CODIGOS_SESION_PERDIDA.includes(json?.error?.code)) alPerderSesion?.();
    throw new ApiError(
      res.status,
      json?.error?.code ?? 'ERROR',
      json?.error?.message ?? 'Ocurrió un error inesperado.',
      json?.error?.details ?? [],
    );
  }
  return json as Respuesta<T>;
}
