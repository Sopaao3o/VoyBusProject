import { useRouter } from 'expo-router';

import { useAvisosAdministrador } from '../../session/AvisosAdministrador';
import { useUsuario } from '../../session/UsuarioContext';
import { BotonFlotante } from '../mapa/BotonFlotante';

/**
 * NTF-03: campana del monitoreo para abrir la bandeja de avisos del administrador. La cantidad
 * de avisos sin leer se mantiene al día desde `AvisosAdministradorProvider`.
 */
export function CampanaAvisosAdmin() {
  const router = useRouter();
  const { usuario } = useUsuario();
  const { noLeidas } = useAvisosAdministrador();

  if (usuario?.rol !== 'administrador') return null;

  return (
    <BotonFlotante
      icono="notifications-outline"
      insignia={noLeidas}
      etiqueta={
        noLeidas > 0
          ? `Avisos del administrador, ${noLeidas} sin leer`
          : 'Avisos del administrador, no tienes avisos sin leer'
      }
      onPress={() => router.push('/avisos-admin')}
    />
  );
}
