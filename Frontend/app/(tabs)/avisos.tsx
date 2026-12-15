import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { textoDeError } from '../../src/api/client';
import {
  listarNotificacionesConductor,
  marcarTodasNotificacionesConductorLeidas,
} from '../../src/api/notificacionesConductor';
import type { ListaNotificacionesConductor, TipoAvisoConductor } from '../../src/api/tipos';
import { Cargando, ErrorMensaje, Vacio } from '../../src/components/Estados';
import { TarjetaNotificacionConductor } from '../../src/components/notificaciones/TarjetaNotificacionConductor';
import { useApi } from '../../src/hooks/useApi';
import { useAvisosConductor } from '../../src/session/AvisosConductor';
import { usePreferencias } from '../../src/session/PreferenciasContext';
import { useUsuario } from '../../src/session/UsuarioContext';

type FiltroLectura = 'todas' | 'sin_leer';
type FiltroTipo = 'todos' | TipoAvisoConductor;

const TIPOS: { valor: FiltroTipo; titulo: string }[] = [
  { valor: 'todos', titulo: 'Todos' },
  { valor: 'turno_proximo', titulo: 'Turno' },
  { valor: 'cambio_asignacion', titulo: 'Cambios' },
  { valor: 'incidencia_recorrido', titulo: 'Incidencias' },
  { valor: 'perdida_gps_conexion', titulo: 'GPS' },
  { valor: 'cambio_estado_vehiculo', titulo: 'Vehículo' },
];

// NTF-02: bandeja de avisos del conductor. Reúne la proximidad del turno, los cambios de
// asignación, las incidencias del recorrido, la pérdida de GPS o conexión y los cambios de
// estado del vehículo asignado. Las alertas de parada siguen su propio flujo (VEH-02).
export default function AvisosConductorScreen() {
  const router = useRouter();
  const { usuario, cargando: cargandoSesion } = useUsuario();
  const { colores } = usePreferencias();
  const { recargar: recargarAvisos } = useAvisosConductor();

  const [filtro, setFiltro] = useState<FiltroLectura>('todas');
  const [tipo, setTipo] = useState<FiltroTipo>('todos');
  const [marcandoTodas, setMarcandoTodas] = useState(false);

  const esConductor = usuario?.rol === 'conductor';

  const { datos, cargando, error, recargar } = useApi<ListaNotificacionesConductor>(
    () =>
      esConductor
        ? listarNotificacionesConductor({
            ...(filtro === 'sin_leer' ? { leida: false } : {}),
            ...(tipo !== 'todos' ? { tipo } : {}),
          })
        : Promise.resolve({ notificaciones: [], total: 0, no_leidas: 0 }),
    [filtro, tipo, usuario?.id ?? null, esConductor ? 1 : 0],
  );

  // Al volver del detalle se refresca la bandeja para reflejar lo leído. La carga inicial la
  // hace useApi; este efecto solo atiende las visitas posteriores.
  const primeraVista = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (primeraVista.current) {
        primeraVista.current = false;
        return;
      }
      void recargar();
    }, [recargar]),
  );

  const avisos = datos?.notificaciones ?? [];
  const noLeidas = datos?.no_leidas ?? 0;

  async function marcarTodas() {
    setMarcandoTodas(true);
    try {
      await marcarTodasNotificacionesConductorLeidas();
      await Promise.all([recargar(), recargarAvisos()]);
    } catch (e) {
      Alert.alert('No se pudieron actualizar tus avisos', textoDeError(e));
    } finally {
      setMarcandoTodas(false);
    }
  }

  if (cargandoSesion) return <Cargando />;
  if (!usuario) {
    return (
      <ErrorMensaje mensaje="Inicia sesión para consultar tus avisos." onReintentar={recargar} />
    );
  }
  if (!esConductor) {
    return <ErrorMensaje mensaje="Esta sección es solo para conductores." />;
  }

  return (
    <ScrollView
      style={{ backgroundColor: colores.background }}
      contentContainerStyle={styles.contenido}
      refreshControl={
        <RefreshControl refreshing={cargando && datos !== null} onRefresh={recargar} />
      }
    >
      <View
        style={[styles.intro, { backgroundColor: colores.surfaceAlt, borderColor: colores.border }]}
      >
        <Ionicons name="notifications-outline" size={22} color={colores.primary} />
        <View style={styles.introTextos}>
          <Text style={[styles.introTitulo, { color: colores.text }]}>
            Avisos de tu jornada y de la operación
          </Text>
          <Text style={[styles.introTexto, { color: colores.textMuted }]}>
            Aquí llegan los avisos cuando se acerca el inicio de tu turno, cambia tu asignación, hay
            una incidencia en tu recorrido, se pierde el GPS o la conexión, o cambia el estado del
            vehículo que tienes asignado.
          </Text>
          <Text style={[styles.nota, { color: colores.warning }]}>
            Las alertas de parada siguen apareciendo con sonido y vibración durante el viaje, tal
            como en la recepción de alertas (VEH-02).
          </Text>
        </View>
      </View>

      <View style={styles.filtros} accessibilityRole="tablist">
        {(
          [
            { valor: 'todas', titulo: 'Todas' },
            { valor: 'sin_leer', titulo: `Sin leer${noLeidas > 0 ? ` (${noLeidas})` : ''}` },
          ] as { valor: FiltroLectura; titulo: string }[]
        ).map((opcion) => {
          const activa = filtro === opcion.valor;
          return (
            <Pressable
              key={opcion.valor}
              onPress={() => setFiltro(opcion.valor)}
              accessibilityRole="tab"
              accessibilityState={{ selected: activa }}
              style={[
                styles.filtro,
                { backgroundColor: colores.surface, borderColor: colores.border },
                activa && { backgroundColor: colores.primary, borderColor: colores.primary },
              ]}
            >
              <Text
                style={[styles.filtroTexto, { color: activa ? colores.onPrimary : colores.text }]}
              >
                {opcion.titulo}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tipos}
        accessibilityRole="tablist"
      >
        {TIPOS.map((opcion) => {
          const activa = tipo === opcion.valor;
          return (
            <Pressable
              key={opcion.valor}
              onPress={() => setTipo(opcion.valor)}
              accessibilityRole="tab"
              accessibilityState={{ selected: activa }}
              style={[
                styles.tipo,
                { backgroundColor: colores.surface, borderColor: colores.border },
                activa && { backgroundColor: colores.surfaceAlt, borderColor: colores.primary },
              ]}
            >
              <Text
                style={[styles.tipoTexto, { color: activa ? colores.primary : colores.textMuted }]}
              >
                {opcion.titulo}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {cargando && !datos ? (
        <Cargando />
      ) : error ? (
        <ErrorMensaje mensaje={error} onReintentar={recargar} />
      ) : (
        <>
          <View style={styles.resumen}>
            <Text style={[styles.resumenTexto, { color: colores.textMuted }]}>
              {avisos.length} {avisos.length === 1 ? 'aviso' : 'avisos'}
              {filtro === 'sin_leer' ? ' sin leer' : ''}
            </Text>
            {noLeidas > 0 && (
              <Pressable
                onPress={() => void marcarTodas()}
                disabled={marcandoTodas}
                accessibilityRole="button"
                hitSlop={8}
              >
                <Text style={[styles.enlace, { color: colores.primary }]}>
                  {marcandoTodas ? 'Marcando…' : 'Marcar todas como leídas'}
                </Text>
              </Pressable>
            )}
          </View>

          {avisos.length === 0 ? (
            <Vacio
              mensaje={
                filtro === 'sin_leer'
                  ? 'No tienes avisos sin leer.'
                  : tipo !== 'todos'
                    ? 'No tienes avisos de este tipo.'
                    : 'No tienes avisos por ahora. Te avisaremos cuando se acerque tu turno o cambie tu operación.'
              }
            />
          ) : (
            avisos.map((aviso) => (
              <TarjetaNotificacionConductor
                key={aviso.id}
                aviso={aviso}
                onPress={() => router.push(`/avisos/${aviso.id}`)}
              />
            ))
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  contenido: { padding: 16, gap: 14, paddingBottom: 40 },
  intro: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  introTextos: { flex: 1, gap: 5 },
  introTitulo: { fontSize: 15, fontWeight: '700' },
  introTexto: { fontSize: 14, lineHeight: 20 },
  nota: { fontSize: 13, fontWeight: '600', lineHeight: 18 },
  enlace: { fontSize: 13, fontWeight: '700' },
  filtros: { flexDirection: 'row', gap: 8 },
  filtro: { height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1 },
  filtroTexto: { fontSize: 14, fontWeight: '600', lineHeight: 34 },
  tipos: { flexDirection: 'row', gap: 8, paddingRight: 8 },
  tipo: { height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1 },
  tipoTexto: { fontSize: 13, fontWeight: '600', lineHeight: 30 },
  resumen: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  resumenTexto: { fontSize: 13 },
});
