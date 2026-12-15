import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { obtenerRegistroHistorial } from '../../src/api/historial';
import { Cargando, ErrorMensaje } from '../../src/components/Estados';
import { Aviso, InsigniaLinea } from '../../src/components/Etiquetas';
import { SolicitudParadaHistorial } from '../../src/components/historial/SolicitudParadaHistorial';
import { useApi } from '../../src/hooks/useApi';
import { usePreferencias } from '../../src/session/PreferenciasContext';
import { useUsuario } from '../../src/session/UsuarioContext';
import type { Colores } from '../../src/theme/colors';
import { fechaHoraConAnio, horaLocal } from '../../src/utils/fechas';
import { textoSentido, textoEstadoLinea, textoEstadoViaje } from '../../src/utils/historial';

// ACC-07: detalle de un viaje del historial personal. Muestra el viaje, el vehículo, la
// vinculación y todas las solicitudes de parada con su estado y motivo de cierre.
export default function HistorialDetalleScreen() {
  const { id: idParam } = useLocalSearchParams<{ id: string }>();
  const id = Number(idParam);
  const idValido = Number.isInteger(id) && id > 0;
  const { usuario, cargando: cargandoSesion } = useUsuario();
  const { colores } = usePreferencias();
  const styles = useMemo(() => crearEstilos(colores), [colores]);

  const esPasajeroRegistrado = usuario?.rol === 'pasajero' && usuario.tipo_acceso !== 'invitado';
  const { datos, cargando, error, recargar } = useApi(
    () => (esPasajeroRegistrado && idValido ? obtenerRegistroHistorial(id) : Promise.resolve(null)),
    [id, usuario?.id ?? null, esPasajeroRegistrado ? 1 : 0, idValido ? 1 : 0],
  );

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
  if (!idValido) {
    return <ErrorMensaje mensaje="El registro de historial no existe." />;
  }
  if (cargando && !datos) return <Cargando />;
  if (!datos) {
    return (
      <ErrorMensaje
        mensaje={error ?? 'No se pudo cargar el registro del historial.'}
        onReintentar={recargar}
      />
    );
  }

  const { linea, recorrido, vinculacion, viaje, vehiculo, paradero_solicitado, solicitudes } =
    datos;

  const avisos: string[] = [];
  if (linea.estado_servicio !== 'activa') {
    avisos.push(`La línea está ${textoEstadoLinea(linea.estado_servicio).toLowerCase()}.`);
  }
  if (!recorrido.activo) avisos.push('El recorrido está desactivado.');
  if (paradero_solicitado && !paradero_solicitado.activo) {
    avisos.push('El paradero solicitado está desactivado.');
  }

  return (
    <ScrollView
      style={{ backgroundColor: colores.background }}
      contentContainerStyle={styles.contenido}
    >
      <View
        style={[styles.tarjeta, { backgroundColor: colores.surface, borderColor: colores.border }]}
      >
        <View style={styles.cabecera}>
          <InsigniaLinea linea={linea} />
          <View style={styles.cabeceraTextos}>
            <Text style={styles.nombreLinea}>{linea.nombre}</Text>
            <Text style={styles.detalle}>{fechaHoraConAnio(datos.fecha)}</Text>
          </View>
        </View>
        <Fila etiqueta="Recorrido" valor={textoSentido(recorrido.sentido)} />
        <Fila etiqueta="Estado de la línea" valor={textoEstadoLinea(linea.estado_servicio)} />
      </View>

      {avisos.length > 0 && <Aviso texto={avisos.join(' ')} />}

      <View
        style={[styles.tarjeta, { backgroundColor: colores.surface, borderColor: colores.border }]}
      >
        <Text style={styles.titulo}>Viaje</Text>
        <Fila etiqueta="Estado" valor={textoEstadoViaje(viaje.estado)} />
        <Fila
          etiqueta="Planificado"
          valor={`${fechaHoraConAnio(viaje.inicio_planificado)} – ${horaLocal(viaje.termino_planificado)}`}
        />
        {viaje.inicio_real && (
          <Fila etiqueta="Inicio real" valor={fechaHoraConAnio(viaje.inicio_real)} />
        )}
        {viaje.termino_real && (
          <Fila etiqueta="Término real" valor={fechaHoraConAnio(viaje.termino_real)} />
        )}
        <Fila
          etiqueta="Vehículo"
          valor={
            vehiculo ? `${vehiculo.identificador} · ${vehiculo.patente}` : 'Sin vehículo registrado'
          }
        />
      </View>

      <View
        style={[styles.tarjeta, { backgroundColor: colores.surface, borderColor: colores.border }]}
      >
        <Text style={styles.titulo}>Vinculación</Text>
        <Fila etiqueta="Inicio" valor={fechaHoraConAnio(vinculacion.creada_en)} />
        <Fila
          etiqueta="Término"
          valor={
            vinculacion.terminada_en ? fechaHoraConAnio(vinculacion.terminada_en) : 'Sigue activa'
          }
        />
        {vinculacion.motivo_termino_texto && (
          <Fila etiqueta="Motivo" valor={vinculacion.motivo_termino_texto} />
        )}
      </View>

      <View
        style={[styles.tarjeta, { backgroundColor: colores.surface, borderColor: colores.border }]}
      >
        <Text style={styles.titulo}>Paradero solicitado</Text>
        {paradero_solicitado ? (
          <>
            <Text style={styles.paradero}>{paradero_solicitado.nombre}</Text>
            <Text style={styles.detalle}>
              {paradero_solicitado.codigo}
              {paradero_solicitado.orden !== null ? ` · parada ${paradero_solicitado.orden}` : ''}
            </Text>
          </>
        ) : (
          <Text style={styles.detalle}>No solicitaste una parada en este viaje.</Text>
        )}
        <Text style={styles.nota}>{datos.aclaracion}</Text>
      </View>

      <View style={styles.seccion}>
        <Text style={styles.tituloSeccion}>Solicitudes de parada ({datos.total_solicitudes})</Text>
        {solicitudes.length === 0 ? (
          <Text style={styles.detalle}>No hay solicitudes registradas en este viaje.</Text>
        ) : (
          solicitudes.map((solicitud) => (
            <SolicitudParadaHistorial key={solicitud.id} solicitud={solicitud} />
          ))
        )}
      </View>
    </ScrollView>
  );
}

function Fila({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  const { colores } = usePreferencias();
  const styles = useMemo(() => crearEstilos(colores), [colores]);
  return (
    <View style={styles.fila}>
      <Text style={styles.etiqueta}>{etiqueta}</Text>
      <Text style={styles.valor}>{valor}</Text>
    </View>
  );
}

function crearEstilos(colores: Colores) {
  return StyleSheet.create({
    contenido: { padding: 16, gap: 14, paddingBottom: 40 },
    tarjeta: {
      borderWidth: 1,
      borderRadius: 12,
      padding: 14,
      gap: 8,
    },
    cabecera: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    cabeceraTextos: { flex: 1, gap: 2 },
    nombreLinea: { fontSize: 17, fontWeight: '700', color: colores.text },
    detalle: { fontSize: 13, color: colores.textMuted },
    titulo: { fontSize: 15, fontWeight: '700', color: colores.text },
    tituloSeccion: { fontSize: 16, fontWeight: '700', color: colores.text },
    seccion: { gap: 8 },
    fila: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    etiqueta: { width: 128, fontSize: 13, fontWeight: '600', color: colores.textMuted },
    valor: { flex: 1, fontSize: 14, color: colores.text },
    paradero: { fontSize: 16, fontWeight: '600', color: colores.text },
    nota: { fontSize: 12, fontStyle: 'italic', color: colores.textMuted, marginTop: 2 },
  });
}
