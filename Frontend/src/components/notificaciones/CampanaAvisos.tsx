import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';

import { listarNotificaciones } from '../../api/notificaciones';
import { useUsuario } from '../../session/UsuarioContext';
import { BotonFlotante } from '../mapa/BotonFlotante';

/** Cada cuánto se revisan los avisos nuevos mientras el pasajero está en el mapa. */
const INTERVALO_MS = 30000;

/**
 * NTF-01: campana del mapa para abrir la bandeja de avisos del pasajero. Consulta los avisos
 * sin leer al entrar a la pantalla y cada 30 segundos; el número se muestra como insignia.
 */
export function CampanaAvisos() {
  const router = useRouter();
  const { usuario } = useUsuario();
  const [noLeidas, setNoLeidas] = useState(0);
  const pasajeroId = usuario?.rol === 'pasajero' ? usuario.id : null;

  useFocusEffect(
    useCallback(() => {
      if (pasajeroId === null) {
        setNoLeidas(0);
        return undefined;
      }

      let vigente = true;
      const consultar = async () => {
        try {
          const lista = await listarNotificaciones({ leida: false });
          if (vigente) setNoLeidas(lista.no_leidas);
        } catch {
          // Sin conexión: se conserva el último número y se reintenta en la próxima consulta.
        }
      };

      void consultar();
      const temporizador = setInterval(consultar, INTERVALO_MS);
      return () => {
        vigente = false;
        clearInterval(temporizador);
      };
    }, [pasajeroId]),
  );

  if (pasajeroId === null) return null;

  return (
    <BotonFlotante
      icono="notifications-outline"
      insignia={noLeidas}
      etiqueta={
        noLeidas > 0
          ? `Notificaciones, ${noLeidas} sin leer`
          : 'Notificaciones, no tienes avisos sin leer'
      }
      onPress={() => router.push('/notificaciones')}
    />
  );
}
