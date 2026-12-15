import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { listarNotificacionesAdmin } from '../api/notificacionesAdmin';
import { useUsuario } from './UsuarioContext';

/** Cada cuánto se revisan los avisos nuevos del administrador mientras la app está abierta. */
const INTERVALO_MS = 30000;

interface Contexto {
  /** Avisos del administrador que todavía no se han leído (insignia de la campana y la pestaña). */
  noLeidas: number;
  /** Vuelve a consultar la bandeja; se usa al marcar avisos como leídos. */
  recargar: () => Promise<void>;
}

const AvisosContext = createContext<Contexto | null>(null);

/**
 * NTF-03: mantiene al día la cantidad de avisos sin leer del administrador. El backend calcula y
 * guarda los avisos nuevos al consultar, así que esta revisión periódica también los recibe.
 */
export function AvisosAdministradorProvider({ children }: { children: ReactNode }) {
  const { usuario } = useUsuario();
  const administradorId =
    usuario?.rol === 'administrador' && usuario.estado === 'habilitado' ? usuario.id : null;
  const [noLeidas, setNoLeidas] = useState(0);

  const recargar = useCallback(async () => {
    if (administradorId === null) return;
    try {
      const lista = await listarNotificacionesAdmin({ leida: false });
      setNoLeidas(lista.no_leidas);
    } catch {
      // Sin conexión se conserva el último número y se reintenta en la próxima consulta.
    }
  }, [administradorId]);

  useEffect(() => {
    if (administradorId === null) return undefined;

    let vigente = true;
    const consultar = async () => {
      try {
        const lista = await listarNotificacionesAdmin({ leida: false });
        if (vigente) setNoLeidas(lista.no_leidas);
      } catch {
        // Sin conexión se conserva el último número y se reintenta en la próxima consulta.
      }
    };

    void consultar();
    const temporizador = setInterval(() => void consultar(), INTERVALO_MS);
    return () => {
      vigente = false;
      clearInterval(temporizador);
    };
  }, [administradorId]);

  const valor = useMemo(
    () => ({ noLeidas: administradorId === null ? 0 : noLeidas, recargar }),
    [noLeidas, recargar, administradorId],
  );
  return <AvisosContext.Provider value={valor}>{children}</AvisosContext.Provider>;
}

export function useAvisosAdministrador() {
  const contexto = useContext(AvisosContext);
  if (!contexto) {
    throw new Error('useAvisosAdministrador debe usarse dentro de AvisosAdministradorProvider');
  }
  return contexto;
}
