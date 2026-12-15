import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { SolicitudHistorial } from '../../api/tipos';
import { usePreferencias } from '../../session/PreferenciasContext';
import type { Colores } from '../../theme/colors';
import { fechaHoraConAnio } from '../../utils/fechas';
import { Aviso } from '../Etiquetas';

function presentarEstado(solicitud: SolicitudHistorial, colores: Colores) {
  if (solicitud.estado === 'proxima') {
    return { icono: 'alert-circle' as const, color: colores.warning };
  }
  if (solicitud.estado === 'enviada') {
    return { icono: 'checkmark-circle' as const, color: colores.primary };
  }
  return { icono: 'close-circle' as const, color: colores.textMuted };
}

/**
 * ACC-07: una solicitud de parada del historial. El texto del estado viene del backend e
 * incluye el motivo de cierre; el paradero se muestra como solicitado, nunca como bajada.
 */
export function SolicitudParadaHistorial({ solicitud }: { solicitud: SolicitudHistorial }) {
  const { colores } = usePreferencias();
  const styles = useMemo(() => crearEstilos(colores), [colores]);
  const estado = presentarEstado(solicitud, colores);

  return (
    <View style={styles.tarjeta}>
      <View style={styles.cabecera}>
        <Ionicons name={estado.icono} size={20} color={estado.color} />
        <Text style={[styles.estado, { color: estado.color }]}>{solicitud.estado_texto}</Text>
      </View>

      {solicitud.paradero ? (
        <View style={styles.paradero}>
          <Text style={styles.nombre}>{solicitud.paradero.nombre}</Text>
          <Text style={styles.detalle}>
            {solicitud.paradero.codigo}
            {solicitud.paradero.orden !== null ? ` · parada ${solicitud.paradero.orden}` : ''}
          </Text>
          {!solicitud.paradero.activo && (
            <Aviso texto="Este paradero ya no está activo; la solicitud se conserva en el historial." />
          )}
        </View>
      ) : (
        <Text style={styles.detalle}>Paradero no disponible.</Text>
      )}

      <Text style={styles.detalle}>Solicitada: {fechaHoraConAnio(solicitud.creada_en)}</Text>
      {solicitud.cerrada_en && (
        <Text style={styles.detalle}>Cerrada: {fechaHoraConAnio(solicitud.cerrada_en)}</Text>
      )}
      <Text style={styles.nota}>{solicitud.nota}</Text>
    </View>
  );
}

function crearEstilos(colores: Colores) {
  return StyleSheet.create({
    tarjeta: {
      backgroundColor: colores.surface,
      borderColor: colores.border,
      borderWidth: 1,
      borderRadius: 12,
      padding: 12,
      gap: 6,
    },
    cabecera: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
    estado: { flex: 1, fontSize: 14, fontWeight: '700' },
    paradero: { gap: 4 },
    nombre: { fontSize: 15, fontWeight: '600', color: colores.text },
    detalle: { fontSize: 13, color: colores.textMuted },
    nota: { fontSize: 12, fontStyle: 'italic', color: colores.textMuted, marginTop: 2 },
  });
}
