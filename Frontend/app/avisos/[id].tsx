import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  marcarNotificacionConductor,
  obtenerNotificacionConductor,
} from '../../src/api/notificacionesConductor';
import { Cargando, ErrorMensaje } from '../../src/components/Estados';
import { InsigniaEstadoTurno } from '../../src/components/EstadoTurno';
import { Boton } from '../../src/components/Formulario';
import { useApi } from '../../src/hooks/useApi';
import { useAvisosConductor } from '../../src/session/AvisosConductor';
import { usePreferencias } from '../../src/session/PreferenciasContext';
import { useUsuario } from '../../src/session/UsuarioContext';
import type { Colores } from '../../src/theme/colors';
import { fechaHoraConAnio, horaLocal, rangoHoras } from '../../src/utils/fechas';
import {
  formatearCambio,
  presentarTipoAvisoConductor,
  textoAccionCambio,
} from '../../src/utils/notificacionesConductor';
import { ETIQUETA_ESTADO_VIAJE, etiquetaEstadoVehiculo } from '../../src/utils/textos';

// NTF-02: detalle de un aviso del conductor. Muestra la descripción completa y permite
// consultar la información correspondiente: el turno, el viaje, el vehículo, la incidencia o
// el cambio de asignación con los campos que se modificaron. Al abrirlo se marca como leído.
export default function AvisoConductorDetalleScreen() {
  const { id: idParam } = useLocalSearchParams<{ id: string }>();
  const id = Number(idParam);
  const idValido = Number.isInteger(id) && id > 0;
  const router = useRouter();
  const { usuario, cargando: cargandoSesion } = useUsuario();
  const { colores } = usePreferencias();
  const { recargar: recargarAvisos } = useAvisosConductor();
  const styles = useMemo(() => crearEstilos(colores), [colores]);

  const esConductor = usuario?.rol === 'conductor';
  const { datos, cargando, error, recargar } = useApi(
    () => (esConductor && idValido ? obtenerNotificacionConductor(id) : Promise.resolve(null)),
    [id, usuario?.id ?? null, esConductor ? 1 : 0, idValido ? 1 : 0],
  );

  // El aviso se marca como leído una sola vez al abrirlo. Si falla, se reintenta en otra visita.
  const marcando = useRef<number | null>(null);
  useEffect(() => {
    if (!datos || datos.leida || marcando.current === datos.id) return;
    marcando.current = datos.id;
    void marcarNotificacionConductor(datos.id, true)
      .then(() => {
        void recargarAvisos();
        void recargar();
      })
      .catch(() => {
        marcando.current = null;
      });
  }, [datos, recargar, recargarAvisos]);

  if (cargandoSesion) return <Cargando />;
  if (!usuario) {
    return <ErrorMensaje mensaje="Inicia sesión para consultar tus avisos." />;
  }
  if (!esConductor) {
    return <ErrorMensaje mensaje="Esta sección es solo para conductores." />;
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

  const tipo = presentarTipoAvisoConductor(datos.tipo, colores);
  const turno = datos.turno;
  const vehiculo = datos.vehiculo ?? turno?.vehiculo ?? null;
  const cambio = datos.cambio_asignacion;
  const cambioVehiculo = datos.cambio_estado_vehiculo;
  const incidencia = datos.incidencia;
  const viaje = datos.viaje;
  const reasignado = cambio?.accion === 'retirado';

  let accion: { titulo: string; onPress: () => void } | null = null;
  if (datos.relacionado?.tipo === 'viaje' && viaje?.estado === 'en_curso') {
    accion = {
      titulo: 'Abrir viaje en el mapa',
      onPress: () => router.push(`/conductor/viaje/${viaje.id}`),
    };
  } else if (turno && !reasignado) {
    accion = {
      titulo: 'Abrir mi turno',
      onPress: () => router.push(`/conductor/turno/${turno.id}`),
    };
  }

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

      {cambio && (
        <View
          style={[
            styles.tarjeta,
            { backgroundColor: colores.surface, borderColor: colores.border },
          ]}
        >
          <Text style={styles.subtitulo}>Qué cambió en tu asignación</Text>
          <Text style={styles.nota}>{textoAccionCambio(cambio.accion)}</Text>
          {cambio.cambios.length === 0 ? (
            <Text style={styles.nota}>
              El cambio quedó registrado, pero no hay una descripción de los campos modificados.
            </Text>
          ) : (
            cambio.cambios.map((detalle) => (
              <View
                key={`${detalle.campo}-${detalle.etiqueta}`}
                style={[styles.cambio, { backgroundColor: colores.background }]}
              >
                <Text style={styles.cambioCampo}>{detalle.etiqueta}</Text>
                <View style={styles.valorCambio}>
                  <Text style={styles.valorEtiqueta}>Antes</Text>
                  <Text style={styles.valorTexto}>
                    {formatearCambio(detalle.campo, detalle.anterior)}
                  </Text>
                </View>
                <Ionicons name="arrow-down" size={16} color={colores.textMuted} />
                <View style={styles.valorCambio}>
                  <Text style={styles.valorEtiqueta}>Ahora</Text>
                  <Text style={styles.valorTexto}>
                    {formatearCambio(detalle.campo, detalle.nuevo)}
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>
      )}

      {turno && (
        <View
          style={[
            styles.tarjeta,
            { backgroundColor: colores.surface, borderColor: colores.border },
          ]}
        >
          <View style={styles.filaTitulo}>
            <Text style={styles.subtitulo}>Turno relacionado</Text>
            <InsigniaEstadoTurno estado={turno.estado} />
          </View>
          <Fila
            etiqueta="Horario"
            valor={rangoHoras(turno.inicio_planificado, turno.termino_planificado)}
          />
          <Fila etiqueta="Inicio" valor={fechaHoraConAnio(turno.inicio_planificado)} />
          <Fila etiqueta="Término" valor={fechaHoraConAnio(turno.termino_planificado)} />
          {vehiculo && (
            <Fila
              etiqueta="Vehículo"
              valor={`${vehiculo.identificador} (${vehiculo.patente}) · ${etiquetaEstadoVehiculo(
                vehiculo.estado_operativo,
              )}`}
            />
          )}
          <Fila etiqueta="Margen" valor={`${turno.margen_tolerancia_min} min de tolerancia`} />
          {turno.inicio_real && (
            <Fila etiqueta="Inicio real" valor={fechaHoraConAnio(turno.inicio_real)} />
          )}
          {turno.termino_real && (
            <Fila etiqueta="Término real" valor={fechaHoraConAnio(turno.termino_real)} />
          )}

          {turno.viajes.length > 0 && (
            <View style={styles.viajes}>
              <Text style={styles.viajesTitulo}>Viajes del turno</Text>
              {turno.viajes.map((v) => (
                <View key={v.id} style={[styles.viaje, { backgroundColor: colores.background }]}>
                  <View style={styles.filaTitulo}>
                    <Text style={styles.viajeTitulo}>
                      {v.orden_en_turno}. Línea {v.linea_codigo ?? 'sin línea'}
                    </Text>
                    <Text style={styles.viajeEstado}>
                      {ETIQUETA_ESTADO_VIAJE[v.estado] ?? v.estado}
                    </Text>
                  </View>
                  <Text style={styles.dato}>
                    {v.sentido === 'ida'
                      ? 'Ida'
                      : v.sentido === 'vuelta'
                        ? 'Vuelta'
                        : 'Sin sentido'}{' '}
                    · {rangoHoras(v.inicio_planificado, v.termino_planificado)}
                  </Text>
                  {v.inicio_real && (
                    <Text style={styles.dato}>Salió a las {horaLocal(v.inicio_real)}</Text>
                  )}
                  {v.termino_real && (
                    <Text style={styles.dato}>Terminó a las {horaLocal(v.termino_real)}</Text>
                  )}
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      {incidencia && (
        <View
          style={[
            styles.tarjeta,
            { backgroundColor: colores.surface, borderColor: colores.border },
          ]}
        >
          <Text style={styles.subtitulo}>Incidencia en tu recorrido</Text>
          <Text style={styles.mensaje}>{incidencia.descripcion}</Text>
          <Fila etiqueta="Fecha" valor={fechaHoraConAnio(incidencia.fecha)} />
          {vehiculo && (
            <Fila etiqueta="Vehículo" valor={`${vehiculo.identificador} (${vehiculo.patente})`} />
          )}
        </View>
      )}

      {cambioVehiculo && (
        <View
          style={[
            styles.tarjeta,
            { backgroundColor: colores.surface, borderColor: colores.border },
          ]}
        >
          <Text style={styles.subtitulo}>Cambio de estado del vehículo</Text>
          <Fila etiqueta="Antes" valor={etiquetaEstadoVehiculo(cambioVehiculo.estado_anterior)} />
          <Fila etiqueta="Ahora" valor={etiquetaEstadoVehiculo(cambioVehiculo.estado_nuevo)} />
          <Fila etiqueta="Fecha" valor={fechaHoraConAnio(cambioVehiculo.fecha)} />
          {cambioVehiculo.motivo && <Fila etiqueta="Motivo" valor={cambioVehiculo.motivo} />}
          {cambioVehiculo.responsable && (
            <Fila etiqueta="Responsable" valor={cambioVehiculo.responsable.nombre} />
          )}
        </View>
      )}

      {viaje && (
        <View
          style={[
            styles.tarjeta,
            { backgroundColor: colores.surface, borderColor: colores.border },
          ]}
        >
          <Text style={styles.subtitulo}>Viaje relacionado</Text>
          <Fila etiqueta="Estado" valor={ETIQUETA_ESTADO_VIAJE[viaje.estado] ?? viaje.estado} />
          <Fila
            etiqueta="Horario"
            valor={rangoHoras(viaje.inicio_planificado, viaje.termino_planificado)}
          />
          {viaje.inicio_real && (
            <Fila etiqueta="Inicio real" valor={fechaHoraConAnio(viaje.inicio_real)} />
          )}
          {datos.tipo === 'perdida_gps_conexion' && (
            <Text style={styles.nota}>
              Este aviso no se repite mientras el problema continúe y no llegue una ubicación nueva.
              Cuando se recupere la conexión y vuelva a perderse, se generará un aviso nuevo.
            </Text>
          )}
        </View>
      )}

      {vehiculo && !turno && (
        <View
          style={[
            styles.tarjeta,
            { backgroundColor: colores.surface, borderColor: colores.border },
          ]}
        >
          <Text style={styles.subtitulo}>Vehículo relacionado</Text>
          <Fila etiqueta="Identificador" valor={vehiculo.identificador} />
          <Fila etiqueta="Patente" valor={vehiculo.patente} />
          <Fila etiqueta="Estado" valor={etiquetaEstadoVehiculo(vehiculo.estado_operativo)} />
        </View>
      )}

      {reasignado && (
        <Text style={[styles.nota, { paddingHorizontal: 4 }]}>
          Este turno ya no está a tu cargo, por eso no se puede abrir desde tu sesión actual.
        </Text>
      )}

      {accion && <Boton titulo={accion.titulo} onPress={accion.onPress} />}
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
    subtitulo: { flex: 1, fontSize: 15, fontWeight: '700', color: colores.text },
    filaTitulo: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    fila: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    etiqueta: { width: 108, fontSize: 13, fontWeight: '600', color: colores.textMuted },
    valor: { flex: 1, fontSize: 14, color: colores.text },
    nota: { fontSize: 13, lineHeight: 19, fontStyle: 'italic', color: colores.textMuted },
    cambio: { borderRadius: 10, padding: 10, gap: 6 },
    cambioCampo: { fontSize: 14, fontWeight: '700', color: colores.text },
    valorCambio: { gap: 1 },
    valorEtiqueta: {
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 0.4,
      color: colores.textMuted,
      textTransform: 'uppercase',
    },
    valorTexto: { fontSize: 14, lineHeight: 20, color: colores.text },
    viajes: { gap: 8 },
    viajesTitulo: { fontSize: 13, fontWeight: '700', color: colores.textMuted },
    viaje: { borderRadius: 10, padding: 10, gap: 3 },
    viajeTitulo: { flex: 1, fontSize: 14, fontWeight: '700', color: colores.text },
    viajeEstado: { fontSize: 12, fontWeight: '700', color: colores.primary },
    dato: { fontSize: 13, color: colores.textMuted },
  });
}
