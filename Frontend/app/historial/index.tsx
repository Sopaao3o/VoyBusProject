import { Ionicons } from '@expo/vector-icons';
import { acentoDeLinea } from '../../src/utils/colorLinea';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { listarHistorial } from '../../src/api/historial';
import { listarLineas } from '../../src/api/red';
import type { Linea } from '../../src/api/tipos';
import { Cargando, ErrorMensaje, Vacio } from '../../src/components/Estados';
import { Campo } from '../../src/components/Formulario';
import { TarjetaHistorial } from '../../src/components/historial/TarjetaHistorial';
import { useApi } from '../../src/hooks/useApi';
import { usePreferencias } from '../../src/session/PreferenciasContext';
import { useUsuario } from '../../src/session/UsuarioContext';
import { fechaValida } from '../../src/utils/fechas';

type LineaFiltro = Pick<Linea, 'id' | 'codigo' | 'nombre' | 'color'>;

// ACC-07: historial personal del pasajero registrado. Se listan los viajes vinculados con
// sus solicitudes de parada, del más reciente al más antiguo, y se puede filtrar por fecha
// local o por línea. El paradero se muestra siempre como solicitado, no como bajada.
export default function HistorialScreen() {
  const router = useRouter();
  const { usuario, cargando: cargandoSesion } = useUsuario();
  const { colores } = usePreferencias();

  const [fecha, setFecha] = useState('');
  const [lineaSel, setLineaSel] = useState<LineaFiltro | null>(null);
  const lineaId = lineaSel?.id ?? null;
  const fechaFiltro = fechaValida(fecha) ? fecha : undefined;
  const fechaIncompleta = fecha.length > 0 && !fechaValida(fecha);
  const filtrosActivos = Boolean(fechaFiltro || lineaId !== null);

  const esPasajeroRegistrado = usuario?.rol === 'pasajero' && usuario.tipo_acceso !== 'invitado';

  const { datos, cargando, error, recargar } = useApi(
    () =>
      esPasajeroRegistrado
        ? listarHistorial({ fecha: fechaFiltro, linea_id: lineaId ?? undefined })
        : Promise.resolve([]),
    [fechaFiltro ?? '', lineaId ?? '', usuario?.id ?? null, esPasajeroRegistrado ? 1 : 0],
  );

  const lineas = useApi(
    () => (esPasajeroRegistrado ? listarLineas() : Promise.resolve([])),
    [esPasajeroRegistrado ? 1 : 0, usuario?.id ?? null],
  );

  // Las líneas del filtro salen del catálogo actual y de los registros cargados; así también
  // se puede filtrar por una línea que ya fue desactivada pero sigue en el historial.
  const opcionesLinea = useMemo(() => {
    const mapa = new Map<number, LineaFiltro>();
    for (const linea of lineas.datos ?? []) mapa.set(linea.id, linea);
    for (const registro of datos ?? []) mapa.set(registro.linea.id, registro.linea);
    // La línea elegida se conserva aunque el filtro actual no tenga registros.
    if (lineaSel) mapa.set(lineaSel.id, lineaSel);
    return [...mapa.values()].sort((a, b) => a.codigo.localeCompare(b.codigo));
  }, [lineas.datos, datos, lineaSel]);

  function limpiarFiltros() {
    setFecha('');
    setLineaSel(null);
  }

  if (cargandoSesion) return <Cargando />;
  if (!usuario) {
    return <ErrorMensaje mensaje="Inicia sesión para consultar tu historial." />;
  }
  if (usuario.tipo_acceso === 'invitado') {
    return (
      <ErrorMensaje mensaje="Crea una cuenta para consultar tu historial. La cuenta de invitado es temporal." />
    );
  }
  if (usuario.rol !== 'pasajero') {
    return <ErrorMensaje mensaje="Esta sección es solo para pasajeros registrados." />;
  }

  const registros = datos ?? [];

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
        <Ionicons name="time-outline" size={22} color={colores.primary} />
        <Text style={[styles.introTexto, { color: colores.text }]}>
          Aquí ves los viajes en que te vinculaste a una micro y las paradas que solicitaste. El
          paradero indicado es el que pediste; no confirma que hayas bajado allí.
        </Text>
      </View>

      <Campo
        etiqueta="Filtrar por fecha"
        value={fecha}
        onChangeText={setFecha}
        placeholder="AAAA-MM-DD (vacío = todas)"
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        ayuda={
          fechaIncompleta
            ? 'Usa una fecha real en formato AAAA-MM-DD. Si no es válida, se muestran todos los viajes.'
            : 'Se usa la fecha local del teléfono.'
        }
      />

      <View style={styles.filtroLinea}>
        <View style={styles.filtroCabecera}>
          <Text style={[styles.etiquetaFiltro, { color: colores.text }]}>Línea</Text>
          {filtrosActivos && (
            <Pressable onPress={limpiarFiltros} accessibilityRole="button" hitSlop={8}>
              <Text style={[styles.limpiar, { color: colores.primary }]}>Limpiar filtros</Text>
            </Pressable>
          )}
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          <ChipLinea
            linea={null}
            seleccionada={lineaSel === null}
            onPress={() => setLineaSel(null)}
          />
          {opcionesLinea.map((linea) => (
            <ChipLinea
              key={linea.id}
              linea={linea}
              seleccionada={lineaSel?.id === linea.id}
              onPress={() => setLineaSel(linea)}
            />
          ))}
        </ScrollView>
      </View>

      {cargando && !datos ? (
        <Cargando />
      ) : error ? (
        <ErrorMensaje mensaje={error} onReintentar={recargar} />
      ) : registros.length === 0 ? (
        <Vacio
          mensaje={
            filtrosActivos
              ? 'No hay viajes con esos filtros.'
              : 'Aún no tienes viajes vinculados. Cuando subas a una micro, aparecerán aquí.'
          }
        />
      ) : (
        <>
          <Text style={[styles.conteo, { color: colores.textMuted }]}>
            {registros.length} {registros.length === 1 ? 'viaje' : 'viajes'}
          </Text>
          {registros.map((registro) => (
            <TarjetaHistorial
              key={registro.id}
              registro={registro}
              onPress={() => router.push(`/historial/${registro.id}`)}
            />
          ))}
        </>
      )}
    </ScrollView>
  );
}

function ChipLinea({
  linea,
  seleccionada,
  onPress,
}: {
  linea: LineaFiltro | null;
  seleccionada: boolean;
  onPress: () => void;
}) {
  const { colores } = usePreferencias();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: seleccionada }}
      accessibilityLabel={
        linea ? `Filtrar por línea ${linea.codigo} ${linea.nombre}` : 'Mostrar todas las líneas'
      }
      style={[
        styles.chip,
        { backgroundColor: colores.surface, borderColor: colores.border },
        seleccionada && { backgroundColor: colores.primary, borderColor: colores.primary },
      ]}
    >
      {linea && <View style={[styles.punto, { backgroundColor: acentoDeLinea(linea) }]} />}
      <Text style={[styles.chipTexto, { color: seleccionada ? colores.onPrimary : colores.text }]}>
        {linea ? linea.codigo : 'Todas'}
      </Text>
    </Pressable>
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
  introTexto: { flex: 1, fontSize: 14, lineHeight: 20 },
  filtroLinea: { gap: 8 },
  filtroCabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  etiquetaFiltro: { fontSize: 14, fontWeight: '600' },
  limpiar: { fontSize: 13, fontWeight: '600' },
  chips: { gap: 8, paddingVertical: 2 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  punto: { width: 10, height: 10, borderRadius: 5 },
  chipTexto: { fontSize: 14, fontWeight: '600' },
  conteo: { fontSize: 13 },
});
