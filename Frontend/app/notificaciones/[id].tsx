import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { marcarNotificacion, obtenerNotificacion } from '../../src/api/notificaciones';
import { Cargando, ErrorMensaje } from '../../src/components/Estados';
import { Aviso, InsigniaLinea } from '../../src/components/Etiquetas';
import { Boton } from '../../src/components/Formulario';
import { useApi } from '../../src/hooks/useApi';
import { usePreferencias } from '../../src/session/PreferenciasContext';
import { useUsuario } from '../../src/session/UsuarioContext';
import type { Colores } from '../../src/theme/colors';
import { fechaHoraConAnio } from '../../src/utils/fechas';
import { textoSentido, textoEstadoLinea, textoEstadoViaje } from '../../src/utils/historial';
import { presentarTipoAviso } from '../../src/utils/notificaciones';

// NTF-01: detalle de un aviso del pasajero. Muestra la descripción completa, la fecha y hora,
// y el viaje o la línea relacionada para poder consultarlos. Al abrirlo se marca como leído.
export default function NotificacionDetalleScreen() {
  const { id: idParam } = useLocalSearchParams<{ id: string }>();
  const id = Number(idParam);
  const idValido = Number.isInteger(id) && id > 0;
  const router = useRouter();
  const { usuario, cargando: cargandoSesion } = useUsuario();
  const { colores } = usePreferencias();
  const styles = useMemo(() => crearEstilos(colores), [colores]);

  const esPasajero = usuario?.rol === 'pasajero';
  const { datos, cargando, error, recargar } = useApi(
    () => (esPasajero && idValido ? obtenerNotificacion(id) : Promise.resolve(null)),
    [id, usuario?.id ?? null, esPasajero ? 1 : 0, idValido ? 1 : 0],
  );

  // El aviso se marca como leído una sola vez al abrirlo. Si falla, se reintenta en otra visita.
  const marcando = useRef<number | null>(null);
  useEffect(() => {
    if (!datos || datos.leida || marcando.current === datos.id) return;
    marcando.current = datos.id;
    void marcarNotificacion(datos.id, true)
      .then(() => recargar())
      .catch(() => {
        marcando.current = null;
      });
  }, [datos, recargar]);

  if (cargandoSesion) return <Cargando />;
  if (!usuario) {
    return <ErrorMensaje mensaje="Inicia sesión para consultar tus notificaciones." />;
  }
  if (!esPasajero) {
    return <ErrorMensaje mensaje="Esta sección es solo para pasajeros." />;
  }
  if (!idValido) {
    return <ErrorMensaje mensaje="El aviso no existe." />;
  }
  if (cargando && !datos) return <Cargando />;
  if (!datos) {
    return (
      <ErrorMensaje mensaje={error ?? 'No se pudo cargar el aviso.'} onReintentar={recargar} />
    );
  }

  const tipo = presentarTipoAviso(datos.tipo, colores);
  const viaje = datos.viaje;
  const linea = datos.linea ?? viaje?.linea ?? null;
  const viajeEnCurso = viaje?.estado === 'en_curso';

  return (
    <ScrollView
      style={{ backgroundColor: colores.background }}
      contentContainerStyle={styles.contenido}
    >
      <View
        style={[
          styles.tarjeta,
          styles.principal,
          { backgroundColor: colores.surface, borderColor: colores.border },
        ]}
      >
        <View style={styles.cabecera}>
          <View style={[styles.icono, { backgroundColor: colores.surfaceAlt }]}>
            <Ionicons name={tipo.icono} size={26} color={tipo.color} />
          </View>
          <View style={styles.cabeceraTextos}>
            <Text style={styles.titulo}>{tipo.titulo}</Text>
            <Text style={styles.fecha}>{fechaHoraConAnio(datos.creada_en)}</Text>
          </View>
        </View>

        <Text style={styles.mensaje}>{datos.mensaje}</Text>

        <View style={styles.estado}>
          <Ionicons
            name={datos.leida ? 'checkmark-circle-outline' : 'ellipse'}
            size={15}
            color={datos.leida ? colores.exito : colores.primary}
          />
          <Text
            style={[styles.estadoTexto, { color: datos.leida ? colores.exito : colores.primary }]}
          >
            {datos.leida ? 'Aviso leído' : 'Aviso sin leer'}
          </Text>
        </View>
      </View>

      {viaje ? (
        <View
          style={[
            styles.tarjeta,
            { backgroundColor: colores.surface, borderColor: colores.border },
          ]}
        >
          <Text style={styles.subtitulo}>Viaje relacionado</Text>
          {linea && (
            <View style={styles.linea}>
              <InsigniaLinea linea={linea} />
              <Text style={styles.lineaNombre}>{linea.nombre}</Text>
            </View>
          )}
          <Fila etiqueta="Estado" valor={textoEstadoViaje(viaje.estado)} />
          {viaje.destino && (
            <Fila
              etiqueta="Tu destino"
              valor={`${viaje.destino.nombre} (${viaje.destino.codigo})`}
            />
          )}
          {viaje.recorrido && (
            <Fila etiqueta="Recorrido" valor={textoSentido(viaje.recorrido.sentido)} />
          )}
          <Fila
            etiqueta="Vehículo"
            valor={
              viaje.vehiculo
                ? `${viaje.vehiculo.identificador} · ${viaje.vehiculo.patente}`
                : 'Sin vehículo registrado'
            }
          />
          {viaje.inicio_real && (
            <Fila etiqueta="Inicio real" valor={fechaHoraConAnio(viaje.inicio_real)} />
          )}
          {viaje.termino_real && (
            <Fila etiqueta="Término real" valor={fechaHoraConAnio(viaje.termino_real)} />
          )}

          {viajeEnCurso ? (
            <Boton titulo="Abrir mi viaje" onPress={() => router.push(`/viaje/${viaje.id}`)} />
          ) : (
            <Text style={styles.nota}>
              Este viaje ya finalizó. Puedes revisar el estado actual de la línea para planificar tu
              próximo viaje.
            </Text>
          )}
          {linea && (
            <Boton
              titulo={`Ver línea ${linea.codigo}`}
              variante="secundario"
              onPress={() => router.push(`/linea/${linea.id}`)}
            />
          )}
        </View>
      ) : linea ? (
        <View
          style={[
            styles.tarjeta,
            { backgroundColor: colores.surface, borderColor: colores.border },
          ]}
        >
          <Text style={styles.subtitulo}>Línea relacionada</Text>
          <View style={styles.linea}>
            <InsigniaLinea linea={linea} />
            <Text style={styles.lineaNombre}>{linea.nombre}</Text>
          </View>
          {datos.linea && (
            <Fila etiqueta="Estado" valor={textoEstadoLinea(datos.linea.estado_servicio)} />
          )}
          {datos.linea && datos.linea.estado_servicio !== 'activa' && (
            <Aviso
              texto={`La línea está ${textoEstadoLinea(
                datos.linea.estado_servicio,
              ).toLowerCase()}. Revisa su detalle antes de viajar.`}
            />
          )}
          <Boton
            titulo="Ver línea"
            variante="secundario"
            onPress={() => router.push(`/linea/${linea.id}`)}
          />
        </View>
      ) : (
        <View
          style={[
            styles.tarjeta,
            { backgroundColor: colores.surface, borderColor: colores.border },
          ]}
        >
          <Text style={styles.nota}>
            Este aviso no tiene un viaje ni una línea relacionados para consultar.
          </Text>
        </View>
      )}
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
      gap: 10,
    },
    principal: { gap: 12 },
    cabecera: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    icono: {
      width: 48,
      height: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cabeceraTextos: { flex: 1, gap: 2 },
    titulo: { fontSize: 18, fontWeight: '700', color: colores.text },
    fecha: { fontSize: 13, color: colores.textMuted },
    mensaje: { fontSize: 16, lineHeight: 23, color: colores.text },
    estado: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    estadoTexto: { fontSize: 12, fontWeight: '700' },
    subtitulo: { fontSize: 15, fontWeight: '700', color: colores.text },
    linea: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    lineaNombre: { flex: 1, fontSize: 16, fontWeight: '600', color: colores.text },
    fila: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    etiqueta: { width: 108, fontSize: 13, fontWeight: '600', color: colores.textMuted },
    valor: { flex: 1, fontSize: 14, color: colores.text },
    nota: { fontSize: 13, lineHeight: 19, fontStyle: 'italic', color: colores.textMuted },
  });
}
