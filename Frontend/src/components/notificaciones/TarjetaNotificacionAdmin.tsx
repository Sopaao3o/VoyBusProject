import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';

import type { NotificacionAdministrador } from '../../api/tipos';
import { usePreferencias } from '../../session/PreferenciasContext';
import type { Colores } from '../../theme/colors';
import { fechaHoraConAnio } from '../../utils/fechas';
import { presentarTipoAvisoAdmin, relacionDeAvisoAdmin } from '../../utils/notificacionesAdmin';

/**
 * NTF-03: resumen de un aviso del administrador. Muestra el tipo, el motivo, la fecha y hora
 * local y el conductor o vehículo relacionado. Al tocarlo se abre el detalle; el enlace inferior
 * abre directamente el registro correspondiente.
 */
export function TarjetaNotificacionAdmin({
  aviso,
  onPress,
  onOpenRelacionado,
  accion,
}: {
  aviso: NotificacionAdministrador;
  onPress: () => void;
  onOpenRelacionado?: () => void;
  accion?: string;
}) {
  const { colores } = usePreferencias();
  const styles = useMemo(() => crearEstilos(colores), [colores]);
  const tipo = presentarTipoAvisoAdmin(aviso.tipo, colores);
  const relacion = relacionDeAvisoAdmin(aviso);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${tipo.titulo}. ${aviso.mensaje}. ${fechaHoraConAnio(aviso.creada_en)}${
        aviso.leida ? '' : '. Sin leer'
      }`}
      style={({ pressed }) => [
        styles.tarjeta,
        !aviso.leida && styles.tarjetaSinLeer,
        pressed && styles.presionada,
      ]}
    >
      <View style={styles.cabecera}>
        <View style={[styles.icono, { backgroundColor: colores.surfaceAlt }]}>
          <Ionicons name={tipo.icono} size={21} color={tipo.color} />
        </View>
        <View style={styles.textos}>
          <Text style={[styles.titulo, { color: colores.text }]}>{tipo.titulo}</Text>
          <Text style={[styles.fecha, { color: colores.textMuted }]}>
            {fechaHoraConAnio(aviso.creada_en)}
          </Text>
        </View>
        {!aviso.leida && <View style={[styles.punto, { backgroundColor: colores.primary }]} />}
        <Ionicons name="chevron-forward" size={20} color={colores.textMuted} />
      </View>

      <Text style={[styles.mensaje, { color: colores.text }]}>{aviso.mensaje}</Text>

      <View style={styles.relacion}>
        <Text style={[styles.relacionTexto, { color: colores.textMuted }]} numberOfLines={2}>
          {relacion}
        </Text>
        {onOpenRelacionado && accion && (
          <Pressable
            onPress={(evento: GestureResponderEvent) => {
              // En web el toque del enlace no debe abrir también el detalle del aviso.
              evento.stopPropagation();
              onOpenRelacionado();
            }}
            accessibilityRole="button"
            accessibilityLabel={accion}
            hitSlop={8}
            style={({ pressed }) => [styles.accion, pressed && styles.presionada]}
          >
            <Text style={[styles.accionTexto, { color: colores.primary }]}>{accion}</Text>
            <Ionicons name="arrow-forward" size={14} color={colores.primary} />
          </Pressable>
        )}
      </View>
    </Pressable>
  );
}

function crearEstilos(colores: Colores) {
  return StyleSheet.create({
    tarjeta: {
      backgroundColor: colores.surface,
      borderColor: colores.border,
      borderWidth: 1,
      borderRadius: 14,
      padding: 14,
      gap: 10,
    },
    tarjetaSinLeer: { borderLeftWidth: 4, borderLeftColor: colores.primary },
    presionada: { opacity: 0.85 },
    cabecera: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    icono: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
    },
    textos: { flex: 1, gap: 2 },
    titulo: { fontSize: 15, fontWeight: '700' },
    fecha: { fontSize: 12 },
    punto: { width: 8, height: 8, borderRadius: 4 },
    mensaje: { fontSize: 15, lineHeight: 21 },
    relacion: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    relacionTexto: { flex: 1, fontSize: 13 },
    accion: { flexDirection: 'row', alignItems: 'center', gap: 3 },
    accionTexto: { fontSize: 12, fontWeight: '700' },
  });
}
