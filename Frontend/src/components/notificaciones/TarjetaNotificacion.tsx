import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { NotificacionPasajero } from '../../api/tipos';
import { usePreferencias } from '../../session/PreferenciasContext';
import type { Colores } from '../../theme/colors';
import { fechaHoraConAnio } from '../../utils/fechas';
import { presentarTipoAviso } from '../../utils/notificaciones';
import { InsigniaLinea } from '../Etiquetas';

/**
 * NTF-01: resumen de un aviso del pasajero. Muestra la descripción breve, la fecha y hora
 * local y la línea o el viaje relacionado; al tocarlo se abre el detalle.
 */
export function TarjetaNotificacion({
  aviso,
  onPress,
}: {
  aviso: NotificacionPasajero;
  onPress: () => void;
}) {
  const { colores } = usePreferencias();
  const styles = useMemo(() => crearEstilos(colores), [colores]);
  const tipo = presentarTipoAviso(aviso.tipo, colores);
  const linea = aviso.linea ?? aviso.viaje?.linea ?? null;
  const relacion = aviso.viaje
    ? aviso.viaje.destino
      ? `Hacia ${aviso.viaje.destino.nombre}`
      : 'Viaje relacionado'
    : aviso.linea
      ? aviso.linea.nombre
      : 'Servicio relacionado';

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
        {linea && <InsigniaLinea linea={linea} />}
        <Text style={[styles.relacionTexto, { color: colores.textMuted }]} numberOfLines={1}>
          {relacion}
        </Text>
        <View style={styles.accion}>
          <Text style={[styles.accionTexto, { color: colores.primary }]}>
            {aviso.viaje ? 'Ver viaje' : 'Ver línea'}
          </Text>
          <Ionicons name="arrow-forward" size={14} color={colores.primary} />
        </View>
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
