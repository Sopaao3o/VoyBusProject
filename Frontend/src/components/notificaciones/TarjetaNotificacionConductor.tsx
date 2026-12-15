import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { NotificacionConductor } from '../../api/tipos';
import { usePreferencias } from '../../session/PreferenciasContext';
import type { Colores } from '../../theme/colors';
import { fechaHoraConAnio, rangoHoras } from '../../utils/fechas';
import {
  presentarTipoAvisoConductor,
  resumenCambioAsignacion,
} from '../../utils/notificacionesConductor';
import { etiquetaEstadoVehiculo } from '../../utils/textos';

/** Texto que resume la información relacionada con el aviso. */
function relacionDe(aviso: NotificacionConductor) {
  const turno = aviso.turno;
  const primerViaje = turno?.viajes[0];
  const vehiculo = aviso.vehiculo ?? turno?.vehiculo ?? null;
  const descripcionVehiculo = vehiculo
    ? `Vehículo ${vehiculo.identificador} (${vehiculo.patente})`
    : 'Vehículo relacionado';

  if (aviso.tipo === 'cambio_asignacion' && aviso.cambio_asignacion) {
    return `Cambió: ${resumenCambioAsignacion(aviso.cambio_asignacion.cambios)}`;
  }
  if (aviso.tipo === 'incidencia_recorrido') return descripcionVehiculo;
  if (aviso.tipo === 'cambio_estado_vehiculo' && aviso.cambio_estado_vehiculo) {
    const cambio = aviso.cambio_estado_vehiculo;
    return `${descripcionVehiculo} · ${etiquetaEstadoVehiculo(
      cambio.estado_anterior,
    )} a ${etiquetaEstadoVehiculo(cambio.estado_nuevo)}`;
  }
  if (aviso.tipo === 'perdida_gps_conexion' && aviso.viaje) {
    return `Viaje #${aviso.viaje.id} · ${rangoHoras(
      aviso.viaje.inicio_planificado,
      aviso.viaje.termino_planificado,
    )}`;
  }
  if (primerViaje?.linea_codigo) {
    const sentido =
      primerViaje.sentido === 'ida' ? 'Ida' : primerViaje.sentido === 'vuelta' ? 'Vuelta' : '';
    return `Línea ${primerViaje.linea_codigo}${sentido ? ` · ${sentido}` : ''} · ${rangoHoras(
      primerViaje.inicio_planificado,
      primerViaje.termino_planificado,
    )}`;
  }
  if (turno) {
    return `Turno #${turno.id} · ${rangoHoras(turno.inicio_planificado, turno.termino_planificado)}`;
  }
  if (aviso.viaje) {
    return `Viaje #${aviso.viaje.id} · ${rangoHoras(
      aviso.viaje.inicio_planificado,
      aviso.viaje.termino_planificado,
    )}`;
  }
  return descripcionVehiculo;
}

/**
 * NTF-02: resumen de un aviso del conductor. Muestra el tipo, la descripción, la fecha y hora
 * local y la información relacionada; al tocarlo se abre el detalle para consultarla.
 */
export function TarjetaNotificacionConductor({
  aviso,
  onPress,
}: {
  aviso: NotificacionConductor;
  onPress: () => void;
}) {
  const { colores } = usePreferencias();
  const styles = useMemo(() => crearEstilos(colores), [colores]);
  const tipo = presentarTipoAvisoConductor(aviso.tipo, colores);
  const relacion = relacionDe(aviso);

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
        <View style={styles.accion}>
          <Text style={[styles.accionTexto, { color: colores.primary }]}>{tipo.accion}</Text>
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
