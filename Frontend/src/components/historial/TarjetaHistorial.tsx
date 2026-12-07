import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { RegistroHistorial, SolicitudHistorial } from '../../api/tipos';
import { usePreferencias } from '../../session/PreferenciasContext';
import type { Colores } from '../../theme/colors';
import { fechaHoraConAnio } from '../../utils/fechas';
import { textoSentido, textoEstadoLinea } from '../../utils/historial';
import { InsigniaLinea } from '../Etiquetas';

function presentarEstado(solicitud: SolicitudHistorial | null, colores: Colores) {
  if (!solicitud) {
    return {
      texto: 'Sin solicitudes de parada',
      icono: 'remove-circle-outline' as const,
      color: colores.textMuted,
    };
  }
  if (solicitud.estado === 'proxima') {
    return {
      texto: solicitud.estado_texto,
      icono: 'alert-circle' as const,
      color: colores.warning,
    };
  }
  if (solicitud.estado === 'enviada') {
    return {
      texto: solicitud.estado_texto,
      icono: 'checkmark-circle' as const,
      color: colores.primary,
    };
  }
  return {
    texto: solicitud.estado_texto,
    icono: 'close-circle' as const,
    color: colores.textMuted,
  };
}

/**
 * ACC-07: resumen de un viaje vinculado. El paradero se rotula siempre como solicitado:
 * el sistema no puede confirmar que la persona haya bajado allí.
 */
export function TarjetaHistorial({
  registro,
  onPress,
}: {
  registro: RegistroHistorial;
  onPress: () => void;
}) {
  const { colores } = usePreferencias();
  const styles = useMemo(() => crearEstilos(colores), [colores]);
  const estado = presentarEstado(registro.solicitud, colores);

  const avisos: string[] = [];
  if (registro.linea.estado_servicio !== 'activa') {
    avisos.push(`Línea ${textoEstadoLinea(registro.linea.estado_servicio).toLowerCase()}`);
  }
  if (!registro.recorrido.activo) avisos.push('Recorrido desactivado');
  if (registro.paradero_solicitado && !registro.paradero_solicitado.activo) {
    avisos.push('Paradero desactivado');
  }

  const paradero = registro.paradero_solicitado;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Ver el viaje del ${fechaHoraConAnio(registro.fecha)} en la línea ${registro.linea.codigo}`}
      style={({ pressed }) => [styles.tarjeta, pressed && styles.presionada]}
    >
      <View style={styles.cabecera}>
        <InsigniaLinea linea={registro.linea} />
        <View style={styles.cabeceraTextos}>
          <Text style={styles.nombreLinea} numberOfLines={1}>
            {registro.linea.nombre}
          </Text>
          <Text style={styles.fecha}>{fechaHoraConAnio(registro.fecha)}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colores.textMuted} />
      </View>

      <View style={styles.fila}>
        <Text style={styles.etiqueta}>Recorrido</Text>
        <Text style={styles.valor}>{textoSentido(registro.recorrido.sentido)}</Text>
      </View>

      <View style={styles.fila}>
        <Text style={styles.etiqueta}>Paradero solicitado</Text>
        <Text style={styles.valor} numberOfLines={2}>
          {paradero ? `${paradero.nombre} (${paradero.codigo})` : 'Sin solicitudes'}
        </Text>
      </View>

      <View style={styles.estadoFila}>
        <Ionicons name={estado.icono} size={18} color={estado.color} />
        <Text style={[styles.estadoTexto, { color: estado.color }]}>{estado.texto}</Text>
      </View>

      <Text style={styles.vinculacion}>
        {registro.vinculacion.activa
          ? 'Vinculación activa'
          : `Vinculación finalizada${
              registro.vinculacion.motivo_termino_texto
                ? `: ${registro.vinculacion.motivo_termino_texto}`
                : ''
            }`}
      </Text>

      {avisos.length > 0 && <Text style={styles.aviso}>{avisos.join(' · ')}</Text>}
    </Pressable>
  );
}

function crearEstilos(colores: Colores) {
  return StyleSheet.create({
    tarjeta: {
      backgroundColor: colores.surface,
      borderColor: colores.border,
      borderWidth: 1,
      borderRadius: 12,
      padding: 14,
      gap: 7,
    },
    presionada: { opacity: 0.85 },
    cabecera: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    cabeceraTextos: { flex: 1, gap: 2 },
    nombreLinea: { fontSize: 16, fontWeight: '700', color: colores.text },
    fecha: { fontSize: 13, color: colores.textMuted },
    fila: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    etiqueta: { width: 128, fontSize: 13, fontWeight: '600', color: colores.textMuted },
    valor: { flex: 1, fontSize: 14, color: colores.text },
    estadoFila: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
    estadoTexto: { flex: 1, fontSize: 14, fontWeight: '600' },
    vinculacion: { fontSize: 12, color: colores.textMuted },
    aviso: { fontSize: 12, color: colores.warning, fontWeight: '600' },
  });
}
