import { useRouter } from 'expo-router';

import { useAvisosConductor } from '../../session/AvisosConductor';
import { useUsuario } from '../../session/UsuarioContext';
import { BotonFlotante } from '../mapa/BotonFlotante';

/**
 * NTF-02: campana del mapa para abrir la bandeja de avisos del conductor. La cantidad de avisos
 * sin leer se mantiene al día desde `AvisosConductorProvider`.
 */
export function CampanaAvisosConductor() {
  const router = useRouter();
  const { usuario } = useUsuario();
  const { noLeidas } = useAvisosConductor();

  if (usuario?.rol !== 'conductor') return null;

  return (
    <BotonFlotante
      icono="notifications-outline"
      insignia={noLeidas}
      etiqueta={
        noLeidas > 0
          ? `Avisos del conductor, ${noLeidas} sin leer`
          : 'Avisos del conductor, no tienes avisos sin leer'
      }
      onPress={() => router.push('/avisos')}
    />
  );
}
