import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { listarIncidencias } from '../../src/api/admin';
import { listarConductoresAdmin, listarVehiculosAdmin } from '../../src/api/flota';
import type {
  ConductorAdmin,
  EstadoCuentaConductor,
  EstadoVehiculo,
  VehiculoAdmin,
} from '../../src/api/tipos';
import { Cargando, ErrorMensaje, Vacio } from '../../src/components/Estados';
import { Boton } from '../../src/components/Formulario';
import { TarjetaIncidencia } from '../../src/components/TarjetaIncidencia';
import { useApi } from '../../src/hooks/useApi';
import { useRetraso } from '../../src/hooks/useBusqueda';
import { useUsuario } from '../../src/session/UsuarioContext';
import type { Colores } from '../../src/theme/colors';
import { useColores, useEstilos } from '../../src/theme/useTema';
import { ETIQUETA_ESTADO_VEHICULO } from '../../src/utils/textos';

type Vista = 'conductores' | 'vehiculos' | 'incidencias';
type FiltroConductores = 'todos' | EstadoCuentaConductor;
type FiltroVehiculos = 'todos' | EstadoVehiculo;
type Tono = 'ok' | 'alerta' | 'neutro';

const VISTAS: { valor: Vista; titulo: string }[] = [
  { valor: 'conductores', titulo: 'Conductores' },
  { valor: 'vehiculos', titulo: 'Vehículos' },
  { valor: 'incidencias', titulo: 'Incidencias' },
];

const FILTROS_CONDUCTORES: { valor: FiltroConductores; titulo: string }[] = [
  { valor: 'todos', titulo: 'Todos' },
  { valor: 'habilitado', titulo: 'Habilitados' },
  { valor: 'deshabilitado', titulo: 'Deshabilitados' },
];

const FILTROS_VEHICULOS: { valor: FiltroVehiculos; titulo: string }[] = [
  { valor: 'todos', titulo: 'Todos' },
  { valor: 'operativo', titulo: 'Operativos' },
  { valor: 'operativo_con_observaciones', titulo: 'Con observaciones' },
  { valor: 'en_mantenimiento', titulo: 'En mantenimiento' },
  { valor: 'fuera_de_servicio', titulo: 'Fuera de servicio' },
];

const BUSCAR: Record<'conductores' | 'vehiculos', string> = {
  conductores: 'Nombre, identificador o correo',
  vehiculos: 'Identificador o patente',
};

function Estado({ texto, tono }: { texto: string; tono: Tono }) {
  const styles = useEstilos(crearEstilos);
  return (
    <Text
      style={[
        styles.estado,
        tono === 'ok' && styles.estadoOk,
        tono === 'alerta' && styles.estadoAlerta,
        tono === 'neutro' && styles.estadoNeutro,
      ]}
    >
      {texto}
    </Text>
  );
}

/** "1 incidencia" o "3 incidencias". */
function textoIncidencias(total: number) {
  return `${total} ${total === 1 ? 'incidencia' : 'incidencias'}`;
}

// ADM-02 (vista del administrador): conductores y vehículos con su estado, y las incidencias
// que informaron los conductores. Desde una tarjeta se entra a editar, habilitar o revisar el
// historial de estados del vehículo.
export default function FlotaScreen() {
  const colors = useColores();
  const styles = useEstilos(crearEstilos);
  const router = useRouter();
  const { usuario } = useUsuario();
  const [vista, setVista] = useState<Vista>('conductores');
  const [texto, setTexto] = useState('');
  const [filtroConductores, setFiltroConductores] = useState<FiltroConductores>('todos');
  const [filtroVehiculos, setFiltroVehiculos] = useState<FiltroVehiculos>('todos');
  const q = useRetraso(texto).trim();

  const conductores = useApi(
    () =>
      listarConductoresAdmin({
        q,
        estado: filtroConductores === 'todos' ? undefined : filtroConductores,
      }),
    [q, filtroConductores, usuario?.id ?? null],
  );
  const vehiculos = useApi(
    () =>
      listarVehiculosAdmin({
        q,
        estado_operativo: filtroVehiculos === 'todos' ? undefined : filtroVehiculos,
      }),
    [q, filtroVehiculos, usuario?.id ?? null],
  );
  const incidencias = useApi(() => listarIncidencias(), [usuario?.id ?? null]);

  const { recargar: recargarConductores } = conductores;
  const { recargar: recargarVehiculos } = vehiculos;
  const { recargar: recargarIncidencias } = incidencias;
  const recargar = useCallback(() => {
    recargarConductores();
    recargarVehiculos();
    recargarIncidencias();
  }, [recargarConductores, recargarVehiculos, recargarIncidencias]);

  useFocusEffect(recargar);

  if (usuario?.rol !== 'administrador') {
    return <ErrorMensaje mensaje="Esta sección es solo para el administrador." />;
  }

  const consulta =
    vista === 'conductores' ? conductores : vista === 'vehiculos' ? vehiculos : incidencias;
  const buscando = q.length > 0;

  function cambiarVista(nueva: Vista) {
    setVista(nueva);
    setTexto('');
  }

  function tarjetaConductor(c: ConductorAdmin) {
    const contactos = [c.correo, c.telefono ? `Tel. ${c.telefono}` : null]
      .filter(Boolean)
      .join(' · ');
    return (
      <Pressable
        key={c.id}
        style={({ pressed }) => [styles.tarjeta, pressed && styles.presionada]}
        onPress={() => router.push(`/admin/conductor/${c.id}`)}
        accessibilityRole="button"
        accessibilityLabel={`Conductor ${c.nombre}, ${c.habilitado ? 'habilitado' : 'deshabilitado'}`}
      >
        <View style={styles.textos}>
          <Text style={styles.titulo}>{c.nombre}</Text>
          <Text style={styles.dato}>Identificador {c.identificador ?? '—'}</Text>
          <Text style={styles.dato}>{contactos || 'Sin correo ni teléfono'}</Text>
          {c.datos_contacto && (
            <Text style={styles.dato} numberOfLines={1}>
              {c.datos_contacto}
            </Text>
          )}
        </View>
        <View style={styles.estados}>
          <Estado
            texto={c.habilitado ? 'Habilitado' : 'Deshabilitado'}
            tono={c.habilitado ? 'ok' : 'alerta'}
          />
          {c.dos_factores_activo && <Estado texto="2 pasos" tono="neutro" />}
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </Pressable>
    );
  }

  function tarjetaVehiculo(v: VehiculoAdmin) {
    return (
      <Pressable
        key={v.id}
        style={({ pressed }) => [styles.tarjeta, pressed && styles.presionada]}
        onPress={() => router.push(`/vehiculo/${v.id}`)}
        accessibilityRole="button"
        accessibilityLabel={`Vehículo ${v.identificador}, ${ETIQUETA_ESTADO_VEHICULO[v.estado_operativo]}${v.habilitado ? '' : ', deshabilitado'}`}
      >
        <View style={styles.textos}>
          <Text style={styles.titulo}>{v.identificador}</Text>
          <Text style={styles.dato}>
            Patente {v.patente} · {v.capacidad} pasajeros
          </Text>
          <Text style={styles.dato}>
            {textoIncidencias(v.total_incidencias)}
            {v.asignable ? '' : ' · no asignable a turnos nuevos'}
          </Text>
        </View>
        <View style={styles.estados}>
          <Estado
            texto={ETIQUETA_ESTADO_VEHICULO[v.estado_operativo]}
            tono={v.estado_operativo === 'operativo' ? 'ok' : 'alerta'}
          />
          {!v.habilitado && <Estado texto="Deshabilitado" tono="neutro" />}
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </Pressable>
    );
  }

  let lista;
  if (consulta.cargando && !consulta.datos) {
    lista = <Cargando />;
  } else if (consulta.error) {
    lista = <ErrorMensaje mensaje={consulta.error} onReintentar={consulta.recargar} />;
  } else if (vista === 'conductores') {
    lista = (
      <FlatList
        data={conductores.datos ?? []}
        keyExtractor={(c) => String(c.id)}
        contentContainerStyle={styles.lista}
        refreshControl={
          <RefreshControl refreshing={conductores.cargando} onRefresh={recargarConductores} />
        }
        ListEmptyComponent={
          <Vacio
            mensaje={
              buscando || filtroConductores !== 'todos'
                ? 'Ningún conductor coincide con la búsqueda.'
                : 'Aún no hay conductores registrados.'
            }
          />
        }
        renderItem={({ item }) => tarjetaConductor(item)}
      />
    );
  } else if (vista === 'vehiculos') {
    lista = (
      <FlatList
        data={vehiculos.datos ?? []}
        keyExtractor={(v) => String(v.id)}
        contentContainerStyle={styles.lista}
        refreshControl={
          <RefreshControl refreshing={vehiculos.cargando} onRefresh={recargarVehiculos} />
        }
        ListEmptyComponent={
          <Vacio
            mensaje={
              buscando || filtroVehiculos !== 'todos'
                ? 'Ningún vehículo coincide con la búsqueda.'
                : 'Aún no hay vehículos registrados.'
            }
          />
        }
        renderItem={({ item }) => tarjetaVehiculo(item)}
      />
    );
  } else {
    lista = (
      <FlatList
        data={incidencias.datos ?? []}
        keyExtractor={(i) => String(i.id)}
        contentContainerStyle={styles.lista}
        refreshControl={
          <RefreshControl refreshing={incidencias.cargando} onRefresh={recargarIncidencias} />
        }
        ListEmptyComponent={<Vacio mensaje="Los conductores no han registrado incidencias." />}
        renderItem={({ item }) => (
          <Pressable
            style={({ pressed }) => [styles.incidencia, pressed && styles.presionada]}
            onPress={() => router.push(`/vehiculo/${item.vehiculo_id}`)}
            accessibilityRole="button"
            accessibilityLabel={`Incidencia del vehículo ${item.vehiculo_identificador}`}
          >
            <TarjetaIncidencia incidencia={item} />
            <Text style={styles.verVehiculo}>Ver el vehículo</Text>
          </Pressable>
        )}
      />
    );
  }

  return (
    <View style={styles.pantalla}>
      <View style={styles.cabecera}>
        <View style={styles.vistas} accessibilityRole="tablist">
          {VISTAS.map((v) => {
            const activa = v.valor === vista;
            return (
              <Pressable
                key={v.valor}
                style={[styles.vista, activa && styles.vistaActiva]}
                onPress={() => cambiarVista(v.valor)}
                accessibilityRole="tab"
                accessibilityState={{ selected: activa }}
              >
                <Text style={[styles.vistaTexto, activa && styles.vistaTextoActivo]}>
                  {v.titulo}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {vista !== 'incidencias' && (
          <>
            <View style={styles.buscador}>
              <Ionicons name="search" size={20} color={colors.textMuted} />
              <TextInput
                style={styles.input}
                value={texto}
                onChangeText={setTexto}
                placeholder={BUSCAR[vista]}
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                accessibilityLabel={BUSCAR[vista]}
              />
              {texto.length > 0 && (
                <Pressable
                  onPress={() => setTexto('')}
                  accessibilityRole="button"
                  accessibilityLabel="Borrar la búsqueda"
                  hitSlop={10}
                >
                  <Ionicons name="close-circle" size={20} color={colors.textMuted} />
                </Pressable>
              )}
            </View>

            <View style={styles.filtros}>
              {vista === 'conductores'
                ? FILTROS_CONDUCTORES.map((f) => (
                    <Pressable
                      key={f.valor}
                      style={[styles.filtro, filtroConductores === f.valor && styles.filtroActivo]}
                      onPress={() => setFiltroConductores(f.valor)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: filtroConductores === f.valor }}
                    >
                      <Text
                        style={[
                          styles.filtroTexto,
                          filtroConductores === f.valor && styles.filtroTextoActivo,
                        ]}
                      >
                        {f.titulo}
                      </Text>
                    </Pressable>
                  ))
                : FILTROS_VEHICULOS.map((f) => (
                    <Pressable
                      key={f.valor}
                      style={[styles.filtro, filtroVehiculos === f.valor && styles.filtroActivo]}
                      onPress={() => setFiltroVehiculos(f.valor)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: filtroVehiculos === f.valor }}
                    >
                      <Text
                        style={[
                          styles.filtroTexto,
                          filtroVehiculos === f.valor && styles.filtroTextoActivo,
                        ]}
                      >
                        {f.titulo}
                      </Text>
                    </Pressable>
                  ))}
            </View>

            <Boton
              titulo={vista === 'conductores' ? 'Nuevo conductor' : 'Nuevo vehículo'}
              onPress={() =>
                router.push(vista === 'conductores' ? '/admin/conductor/nuevo' : '/vehiculo/nuevo')
              }
            />
          </>
        )}
      </View>

      {lista}
    </View>
  );
}

const crearEstilos = (colors: Colores) =>
  StyleSheet.create({
    pantalla: { flex: 1, backgroundColor: colors.background },
    cabecera: { padding: 16, paddingBottom: 8, gap: 12 },
    vistas: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 4,
      gap: 4,
      borderWidth: 1,
      borderColor: colors.border,
    },
    vista: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
    vistaActiva: { backgroundColor: colors.primary },
    vistaTexto: { fontSize: 14, fontWeight: '600', color: colors.text },
    vistaTextoActivo: { color: colors.surface },
    buscador: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      height: 46,
      paddingHorizontal: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    input: { flex: 1, fontSize: 16, color: colors.text, paddingVertical: 0 },
    filtros: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    filtro: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    filtroActivo: { backgroundColor: colors.primary, borderColor: colors.primary },
    filtroTexto: { fontSize: 13, fontWeight: '600', color: colors.text },
    filtroTextoActivo: { color: colors.surface },
    lista: { paddingHorizontal: 16, paddingBottom: 24, gap: 8 },
    tarjeta: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
    },
    presionada: { opacity: 0.6 },
    incidencia: { gap: 6 },
    textos: { flex: 1, gap: 2 },
    titulo: { fontSize: 16, fontWeight: '700', color: colors.text },
    dato: { fontSize: 13, color: colors.textMuted },
    estados: { alignItems: 'flex-end', gap: 4 },
    estado: {
      fontSize: 11,
      fontWeight: '700',
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
      overflow: 'hidden',
    },
    estadoOk: { backgroundColor: colors.exitoBg, color: colors.exito },
    estadoAlerta: { backgroundColor: colors.warningBg, color: colors.warning },
    estadoNeutro: { backgroundColor: colors.surfaceAlt, color: colors.textMuted },
    verVehiculo: { fontSize: 13, fontWeight: '600', color: colors.primary },
  });
