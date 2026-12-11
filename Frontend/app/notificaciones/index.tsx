import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { textoDeError } from '../../src/api/client';
import {
  listarNotificaciones,
  marcarTodasNotificacionesLeidas,
} from '../../src/api/notificaciones';
import type { ListaNotificaciones } from '../../src/api/tipos';
import { Cargando, ErrorMensaje, Vacio } from '../../src/components/Estados';
import { TarjetaNotificacion } from '../../src/components/notificaciones/TarjetaNotificacion';
import { useApi } from '../../src/hooks/useApi';
import { usePreferencias } from '../../src/session/PreferenciasContext';
import { useUsuario } from '../../src/session/UsuarioContext';

type Filtro = 'todas' | 'sin_leer';

// NTF-01: bandeja de notificaciones del pasajero. Los invitados reciben solo los avisos de
// su viaje actual; las notificaciones de líneas favoritas requieren una cuenta registrada.
export default function NotificacionesScreen() {
  const router = useRouter();
  const { usuario, cargando: cargandoSesion } = useUsuario();
  const { colores } = usePreferencias();

  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [marcandoTodas, setMarcandoTodas] = useState(false);

  const esPasajero = usuario?.rol === 'pasajero';
  const esInvitado = usuario?.tipo_acceso === 'invitado';

  const { datos, cargando, error, recargar } = useApi<ListaNotificaciones>(
    () =>
      esPasajero
        ? listarNotificaciones(filtro === 'sin_leer' ? { leida: false } : {})
        : Promise.resolve({ notificaciones: [], total: 0, no_leidas: 0 }),
    [filtro, usuario?.id ?? null, esPasajero ? 1 : 0],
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
      await marcarTodasNotificacionesLeidas();
      await recargar();
    } catch (e) {
      Alert.alert('No se pudieron actualizar tus avisos', textoDeError(e));
    } finally {
      setMarcandoTodas(false);
    }
  }

  if (cargandoSesion) return <Cargando />;
  if (!usuario) {
    return (
      <ErrorMensaje
        mensaje="Inicia sesión para consultar tus notificaciones."
        onReintentar={recargar}
      />
    );
  }
  if (usuario.rol !== 'pasajero') {
    return <ErrorMensaje mensaje="Esta sección es solo para pasajeros." />;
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
            Avisos de tu viaje y del servicio
          </Text>
          <Text style={[styles.introTexto, { color: colores.textMuted }]}>
            Aquí llegan los avisos cuando tu parada es la siguiente, el viaje termina antes de tu
            destino, hay una incidencia en el recorrido o se suspende una de tus líneas favoritas.
          </Text>
          {esInvitado ? (
            <Text style={[styles.nota, { color: colores.warning }]}>
              Como invitado ves solo los avisos de tu viaje actual. Los avisos de líneas favoritas
              requieren una cuenta registrada.
            </Text>
          ) : (
            <Pressable
              onPress={() => router.push('/preferencias')}
              accessibilityRole="button"
              hitSlop={8}
            >
              <Text style={[styles.enlace, { color: colores.primary }]}>
                Elegir qué avisos recibir
              </Text>
            </Pressable>
          )}
        </View>
      </View>

      <View style={styles.filtros} accessibilityRole="tablist">
        {(
          [
            { valor: 'todas', titulo: 'Todas' },
            { valor: 'sin_leer', titulo: `Sin leer${noLeidas > 0 ? ` (${noLeidas})` : ''}` },
          ] as { valor: Filtro; titulo: string }[]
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
                  : esInvitado
                    ? 'No tienes avisos del viaje actual. Cuando tu parada esté próxima o haya una incidencia, aparecerán aquí.'
                    : 'No tienes avisos por ahora. Te avisaremos cuando tu parada esté próxima o cambie tu servicio.'
              }
            />
          ) : (
            avisos.map((aviso) => (
              <TarjetaNotificacion
                key={aviso.id}
                aviso={aviso}
                onPress={() => router.push(`/notificaciones/${aviso.id}`)}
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
  resumen: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  resumenTexto: { fontSize: 13 },
});
