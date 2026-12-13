import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  marcarNotificacionAdmin,
  obtenerNotificacionAdmin,
} from '../../../src/api/notificacionesAdmin';
import { Cargando, ErrorMensaje } from '../../../src/components/Estados';
import { InsigniaEstadoTurno } from '../../../src/components/EstadoTurno';
import { Boton } from '../../../src/components/Formulario';
import { useApi } from '../../../src/hooks/useApi';
import { useAvisosAdministrador } from '../../../src/session/AvisosAdministrador';
import { usePreferencias } from '../../../src/session/PreferenciasContext';
import { useUsuario } from '../../../src/session/UsuarioContext';
import type { Colores } from '../../../src/theme/colors';
import { fechaHoraConAnio, horaLocal, rangoHoras } from '../../../src/utils/fechas';
import {
  enlaceDeAvisoAdmin,
  presentarTipoAvisoAdmin,
} from '../../../src/utils/notificacionesAdmin';
import { ETIQUETA_ESTADO_VIAJE, etiquetaEstadoVehiculo } from '../../../src/utils/textos';

// NTF-03: detalle de un aviso del administrador. Muestra el motivo completo y el turno, viaje,
// incidencia o vehículo relacionado, con un acceso al registro correspondiente. Al abrirlo se
// marca como leído, sin resolver la situación ni cambiar el estado de esos registros.
export default function AvisoAdminDetalleScreen() {
  const { id: idParam } = useLocalSearchParams<{ id: string }>();
  const id = Number(idParam);
  const idValido = Number.isInteger(id) && id > 0;
  const router = useRouter();
  const { usuario, cargando: cargandoSesion } = useUsuario();
  const { colores } = usePreferencias();
  const { recargar: recargarAvisos } = useAvisosAdministrador();
  const styles = useMemo(() => crearEstilos(colores), [colores]);

  const esAdmin = usuario?.rol === 'administrador';
  const { datos, cargando, error, recargar } = useApi(
    () => (esAdmin && idValido ? obtenerNotificacionAdmin(id) : Promise.resolve(null)),
    [id, usuario?.id ?? null, esAdmin ? 1 : 0, idValido ? 1 : 0],
  );

  // El aviso se marca como leído una sola vez al abrirlo. Si falla, se reintenta en otra visita.
  const marcando = useRef<number | null>(null);
  useEffect(() => {
    if (!datos || datos.leida || marcando.current === datos.id) return;
    marcando.current = datos.id;
    void marcarNotificacionAdmin(datos.id, true)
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
    return <ErrorMensaje mensaje="Inicia sesión para consultar los avisos." />;
  }
  if (!esAdmin) {
    return <ErrorMensaje mensaje="Esta sección es solo para el administrador." />;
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

  const tipo = presentarTipoAvisoAdmin(datos.tipo, colores);
  const turno = datos.turno;
  const viaje = datos.viaje;
  const incidencia = datos.incidencia;
  const cambio = datos.cambio_estado_vehiculo;
  const vehiculo =
    datos.vehiculo ??
    turno?.vehiculo ??
    viaje?.vehiculo ??
    incidencia?.vehiculo ??
    cambio?.vehiculo ??
    null;
  const conductor =
    turno?.conductor ??
    viaje?.conductor ??
    incidencia?.conductor ??
    cambio?.responsable ??
    datos.conductor ??
    null;
  const enlace = enlaceDeAvisoAdmin(datos);
  const enlaceTurno =
    datos.tipo === 'incidencia_reportada' && datos.turno_id
      ? { titulo: 'Abrir el turno de la incidencia', ruta: `/turno/${datos.turno_id}` }
      : null;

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

        {datos.tipo === 'viaje_sin_ubicacion' && (
          <Text style={styles.nota}>
            La falta de actualización se debe a la señal de ubicación. No se interpreta como
            incumplimiento del conductor y el viaje sigue en curso.
          </Text>
        )}
      </View>

      {incidencia && (
        <View
          style={[
            styles.tarjeta,
            { backgroundColor: colores.surface, borderColor: colores.border },
          ]}
        >
          <Text style={styles.subtitulo}>Incidencia informada</Text>
          <Text style={styles.mensaje}>{incidencia.descripcion}</Text>
          <Fila
            etiqueta="Tipo"
            valor={incidencia.tipo === 'vehiculo' ? 'Del vehículo' : 'Del recorrido'}
          />
          <Fila etiqueta="Fecha" valor={fechaHoraConAnio(incidencia.fecha)} />
          {incidencia.conductor && (
            <Fila etiqueta="Conductor" valor={incidencia.conductor.nombre} />
          )}
          {incidencia.vehiculo && (
            <Fila
              etiqueta="Vehículo"
              valor={`${incidencia.vehiculo.identificador} (${incidencia.vehiculo.patente})`}
            />
          )}
        </View>
      )}

      {cambio && (
        <View
          style={[
            styles.tarjeta,
            { backgroundColor: colores.surface, borderColor: colores.border },
          ]}
        >
          <Text style={styles.subtitulo}>Reporte de estado del vehículo</Text>
          <Fila etiqueta="Antes" valor={etiquetaEstadoVehiculo(cambio.estado_anterior)} />
          <Fila etiqueta="Ahora" valor={etiquetaEstadoVehiculo(cambio.estado_nuevo)} />
          <Fila etiqueta="Fecha" valor={fechaHoraConAnio(cambio.fecha)} />
          {cambio.motivo && <Fila etiqueta="Motivo" valor={cambio.motivo} />}
          {cambio.responsable && <Fila etiqueta="Responsable" valor={cambio.responsable.nombre} />}
          {cambio.vehiculo && (
            <Fila
              etiqueta="Vehículo"
              valor={`${cambio.vehiculo.identificador} (${cambio.vehiculo.patente})`}
            />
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
          {turno.conductor && <Fila etiqueta="Conductor" valor={turno.conductor.nombre} />}
          {turno.vehiculo && (
            <Fila
              etiqueta="Vehículo"
              valor={`${turno.vehiculo.identificador} (${turno.vehiculo.patente})`}
            />
          )}
          <Fila
            etiqueta="Horario"
            valor={rangoHoras(turno.inicio_planificado, turno.termino_planificado)}
          />
          <Fila etiqueta="Inicio" valor={fechaHoraConAnio(turno.inicio_planificado)} />
          <Fila etiqueta="Término" valor={fechaHoraConAnio(turno.termino_planificado)} />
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

      {viaje && (
        <View
          style={[
            styles.tarjeta,
            { backgroundColor: colores.surface, borderColor: colores.border },
          ]}
        >
          <Text style={styles.subtitulo}>Viaje relacionado</Text>
          {viaje.linea && (
            <Fila etiqueta="Línea" valor={`${viaje.linea.codigo} · ${viaje.linea.nombre}`} />
          )}
          {viaje.recorrido && (
            <Fila
              etiqueta="Sentido"
              valor={viaje.recorrido.sentido === 'vuelta' ? 'Vuelta' : 'Ida'}
            />
          )}
          <Fila etiqueta="Estado" valor={ETIQUETA_ESTADO_VIAJE[viaje.estado] ?? viaje.estado} />
          <Fila
            etiqueta="Horario"
            valor={rangoHoras(viaje.inicio_planificado, viaje.termino_planificado)}
          />
          {viaje.inicio_real && (
            <Fila etiqueta="Inicio real" valor={fechaHoraConAnio(viaje.inicio_real)} />
          )}
          {viaje.conductor && <Fila etiqueta="Conductor" valor={viaje.conductor.nombre} />}
          {viaje.vehiculo && (
            <Fila
              etiqueta="Vehículo"
              valor={`${viaje.vehiculo.identificador} (${viaje.vehiculo.patente})`}
            />
          )}
        </View>
      )}

      {vehiculo && !turno && !incidencia && !cambio && !viaje && (
        <View
          style={[
            styles.tarjeta,
            { backgroundColor: colores.surface, borderColor: colores.border },
          ]}
        >
          <Text style={styles.subtitulo}>Vehículo relacionado</Text>
          <Fila etiqueta="Identificador" valor={vehiculo.identificador} />
          <Fila etiqueta="Patente" valor={vehiculo.patente} />
          <Fila etiqueta="Capacidad" valor={`${vehiculo.capacidad} pasajeros`} />
          <Fila etiqueta="Estado" valor={etiquetaEstadoVehiculo(vehiculo.estado_operativo)} />
        </View>
      )}

      {conductor && !turno && !incidencia && !cambio && !viaje && (
        <View
          style={[
            styles.tarjeta,
            { backgroundColor: colores.surface, borderColor: colores.border },
          ]}
        >
          <Text style={styles.subtitulo}>Conductor relacionado</Text>
          <Fila etiqueta="Nombre" valor={conductor.nombre} />
          <Boton
            titulo="Abrir ficha del conductor"
            variante="secundario"
            onPress={() => router.push(`/admin/conductor/${conductor.id}`)}
          />
        </View>
      )}

      <Text style={[styles.nota, { paddingHorizontal: 4 }]}>
        Marcar este aviso como leído no resuelve la situación ni modifica el turno, el vehículo o la
        incidencia. Si la situación continúa, el aviso no se duplica.
      </Text>

      {enlace && <Boton titulo={enlace.titulo} onPress={() => router.push(enlace.ruta)} />}
      {enlaceTurno && (
        <Boton
          titulo={enlaceTurno.titulo}
          variante="secundario"
          onPress={() => router.push(enlaceTurno.ruta)}
        />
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
    viajes: { gap: 8 },
    viajesTitulo: { fontSize: 13, fontWeight: '700', color: colores.textMuted },
    viaje: { borderRadius: 10, padding: 10, gap: 3 },
    viajeTitulo: { flex: 1, fontSize: 14, fontWeight: '700', color: colores.text },
    viajeEstado: { fontSize: 12, fontWeight: '700', color: colores.primary },
    dato: { fontSize: 13, color: colores.textMuted },
  });
}
