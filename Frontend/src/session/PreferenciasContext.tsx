import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useColorScheme } from 'react-native';

import { textoDeError } from '../api/client';
import {
  actualizarPreferencias,
  obtenerOpcionesPreferencias,
  obtenerPreferencias,
  restablecerPreferencias,
} from '../api/preferencias';
import type { ActualizarPreferenciasBody, OpcionesPreferencias, Preferencias } from '../api/tipos';
import { paletas, type Colores, type TemaEfectivo } from '../theme/colors';
import { useUsuario } from './UsuarioContext';

/** Valores seguros mientras no hay cuenta o mientras se cargan los guardados. */
export const PREFERENCIAS_INICIALES: Preferencias = {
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
};

interface Contexto {
  /** Preferencias de la cuenta; parte con valores seguros hasta que carga el servidor. */
  preferencias: Preferencias;
  /** Catálogo de opciones soportadas, con una frase corta para cada una. */
  opciones: OpcionesPreferencias | null;
  /** true mientras se consultan las preferencias de la cuenta. */
  cargando: boolean;
  /** Hay cambios esperando confirmación del servidor. */
  guardando: boolean;
  error: string | null;
  /** Tema realmente aplicado: 'automatico' sigue al teléfono. */
  temaEfectivo: TemaEfectivo;
  /** Paleta del tema efectivo, para pintar la app al instante. */
  colores: Colores;
  /** Vuelve a consultar la cuenta (por ejemplo, tras un error de carga). */
  recargar: () => Promise<void>;
  /** Guarda un cambio parcial de inmediato; si falla, revierte y devuelve false. */
  cambiar: (cambios: ActualizarPreferenciasBody) => Promise<boolean>;
  /** Vuelve a los valores por defecto; si falla, revierte y devuelve false. */
  restablecer: () => Promise<boolean>;
}

const PreferenciasContext = createContext<Contexto | null>(null);

/** Aplica un cambio parcial sobre las preferencias actuales (actualización optimista). */
function aplicarCambios(base: Preferencias, cambios: ActualizarPreferenciasBody): Preferencias {
  return {
    ...base,
    idioma: cambios.idioma ?? base.idioma,
    tema: cambios.tema ?? base.tema,
    notificaciones: { ...base.notificaciones, ...cambios.notificaciones },
    privacidad: { ...base.privacidad, ...cambios.privacidad },
  };
}

export function PreferenciasProvider({ children }: { children: ReactNode }) {
  const { usuario, cargando: cargandoSesion } = useUsuario();
  const [preferencias, setPreferencias] = useState<Preferencias>(PREFERENCIAS_INICIALES);
  const [opciones, setOpciones] = useState<OpcionesPreferencias | null>(null);
  const [cargando, setCargando] = useState(true);
  const [pendientes, setPendientes] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const esquema = useColorScheme();
  const usuarioId = usuario?.id ?? null;
  const puedeGuardar = usuario !== null && usuario.tipo_acceso !== 'invitado';

  // Copia sincronizada de las preferencias: permite revertir con exactitud cuando falla un
  // guardado y evita que respuestas viejas pisen cambios más nuevos.
  const preferenciasRef = useRef(preferencias);
  const opcionesRef = useRef<OpcionesPreferencias | null>(null);
  const versionRef = useRef(0);
  const colaRef = useRef<Promise<unknown>>(Promise.resolve());

  const fijarPreferencias = useCallback((nuevo: Preferencias) => {
    preferenciasRef.current = nuevo;
    setPreferencias(nuevo);
  }, []);

  const fijarOpciones = useCallback((nuevo: OpcionesPreferencias) => {
    opcionesRef.current = nuevo;
    setOpciones(nuevo);
  }, []);

  // Al cambiar de cuenta se cargan sus preferencias. Sin cuenta o como invitado se usan los
  // valores seguros: no se consulta nada que esa cuenta no pueda conservar.
  useEffect(() => {
    if (cargandoSesion) return;

    let vigente = true;

    const cargar = async () => {
      // Deja pasar un instante para no encadenar renders dentro del cuerpo del efecto.
      await Promise.resolve();
      if (!vigente) return;

      if (!puedeGuardar) {
        versionRef.current += 1;
        fijarPreferencias(PREFERENCIAS_INICIALES);
        setCargando(false);
        setPendientes(0);
        setError(null);
        return;
      }

      setCargando(true);
      setError(null);
      fijarPreferencias(PREFERENCIAS_INICIALES);

      try {
        const opcionesListas = opcionesRef.current
          ? Promise.resolve(opcionesRef.current)
          : obtenerOpcionesPreferencias();
        const [guardadas, catalogo] = await Promise.all([obtenerPreferencias(), opcionesListas]);
        if (!vigente) return;
        fijarPreferencias(guardadas);
        fijarOpciones(catalogo);
      } catch (e) {
        if (vigente) setError(textoDeError(e));
      } finally {
        if (vigente) setCargando(false);
      }
    };

    void cargar();

    return () => {
      vigente = false;
    };
  }, [cargandoSesion, puedeGuardar, usuarioId, fijarPreferencias, fijarOpciones]);

  const recargar = useCallback(async () => {
    if (!puedeGuardar) return;
    setCargando(true);
    setError(null);
    try {
      const [guardadas, catalogo] = await Promise.all([
        obtenerPreferencias(),
        obtenerOpcionesPreferencias(),
      ]);
      fijarPreferencias(guardadas);
      fijarOpciones(catalogo);
    } catch (e) {
      setError(textoDeError(e));
    } finally {
      setCargando(false);
    }
  }, [puedeGuardar, fijarPreferencias, fijarOpciones]);

  // Los cambios se aplican en pantalla al instante y se envían en orden. Si el servidor
  // rechaza el último cambio, se vuelve al estado anterior y se muestra el motivo.
  const cambiar = useCallback(
    (cambios: ActualizarPreferenciasBody): Promise<boolean> => {
      const version = ++versionRef.current;
      const anterior = preferenciasRef.current;
      fijarPreferencias(aplicarCambios(anterior, cambios));
      setError(null);
      setPendientes((n) => n + 1);

      const tarea = colaRef.current
        .catch(() => undefined)
        .then(() => {
          if (!puedeGuardar) throw new Error('La cuenta no puede guardar preferencias.');
          return actualizarPreferencias(cambios);
        })
        .then((guardadas) => {
          if (version === versionRef.current) fijarPreferencias(guardadas);
          return true;
        })
        .catch((e) => {
          if (version === versionRef.current) {
            fijarPreferencias(anterior);
            setError(textoDeError(e));
          }
          return false;
        })
        .finally(() => setPendientes((n) => Math.max(0, n - 1)));

      colaRef.current = tarea.then(
        () => undefined,
        () => undefined,
      );
      return tarea;
    },
    [puedeGuardar, fijarPreferencias],
  );

  const restablecer = useCallback((): Promise<boolean> => {
    const version = ++versionRef.current;
    const anterior = preferenciasRef.current;
    fijarPreferencias(PREFERENCIAS_INICIALES);
    setError(null);
    setPendientes((n) => n + 1);

    const tarea = colaRef.current
      .catch(() => undefined)
      .then(() => {
        if (!puedeGuardar) throw new Error('La cuenta no puede guardar preferencias.');
        return restablecerPreferencias();
      })
      .then((guardadas) => {
        if (version === versionRef.current) fijarPreferencias(guardadas);
        return true;
      })
      .catch((e) => {
        if (version === versionRef.current) {
          fijarPreferencias(anterior);
          setError(textoDeError(e));
        }
        return false;
      })
      .finally(() => setPendientes((n) => Math.max(0, n - 1)));

    colaRef.current = tarea.then(
      () => undefined,
      () => undefined,
    );
    return tarea;
  }, [puedeGuardar, fijarPreferencias]);

  // 'automatico' sigue el tema claro u oscuro del teléfono.
  const temaEfectivo: TemaEfectivo =
    preferencias.tema === 'oscuro'
      ? 'oscuro'
      : preferencias.tema === 'claro'
        ? 'claro'
        : esquema === 'dark'
          ? 'oscuro'
          : 'claro';
  const colores = paletas[temaEfectivo];

  const valor = useMemo(
    () => ({
      preferencias,
      opciones,
      cargando,
      guardando: pendientes > 0,
      error,
      temaEfectivo,
      colores,
      recargar,
      cambiar,
      restablecer,
    }),
    [
      preferencias,
      opciones,
      cargando,
      pendientes,
      error,
      temaEfectivo,
      colores,
      recargar,
      cambiar,
      restablecer,
    ],
  );

  return <PreferenciasContext.Provider value={valor}>{children}</PreferenciasContext.Provider>;
}

export function usePreferencias() {
  const ctx = useContext(PreferenciasContext);
  if (!ctx) throw new Error('usePreferencias debe usarse dentro de PreferenciasProvider');
  return ctx;
}
