import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { textoDeError } from '../../src/api/client';
import {
  cambiarEstadoVehiculo,
  crearVehiculo,
  editarVehiculo,
  habilitarVehiculo,
  obtenerVehiculoAdmin,
} from '../../src/api/flota';
import type { EstadoVehiculo } from '../../src/api/tipos';
import { textoQrDe } from '../../src/api/vinculacion';
import { CajaError, Cargando, ErrorMensaje } from '../../src/components/Estados';
import { Boton, Campo, Selector } from '../../src/components/Formulario';
import { TarjetaIncidencia } from '../../src/components/TarjetaIncidencia';
import { useApi } from '../../src/hooks/useApi';
import type { Colores } from '../../src/theme/colors';
import { useEstilos } from '../../src/theme/useTema';
import { fechaHora } from '../../src/utils/fechas';
import { ETIQUETA_ESTADO_VEHICULO, etiquetaEstadoVehiculo } from '../../src/utils/textos';

const ESTADOS: EstadoVehiculo[] = [
  'operativo',
  'operativo_con_observaciones',
  'en_mantenimiento',
  'fuera_de_servicio',
];

const OPCIONES_ESTADO = ESTADOS.map((estado) => ({
  valor: estado,
  titulo: ETIQUETA_ESTADO_VEHICULO[estado],
}));

// ADM-02 (administrador): registrar o editar un vehículo; cambiar su estado operativo con un
// motivo obligatorio, habilitarlo o deshabilitarlo para turnos nuevos. `id = "nuevo"` crea uno.
// VEH-03 y VIA-01: el detalle conserva el historial de estados (fecha, responsable y motivo), las
// incidencias informadas por los conductores y el código QR que se pega dentro de la micro.
export default function VehiculoScreen() {
  const styles = useEstilos(crearEstilos);
  const { id } = useLocalSearchParams<{ id: string }>();
  const esNuevo = id === 'nuevo';
  const router = useRouter();
  const carga = useApi(
    () => (esNuevo ? Promise.resolve(null) : obtenerVehiculoAdmin(Number(id))),
    [id],
  );

  const [identificador, setIdentificador] = useState('');
  const [patente, setPatente] = useState('');
  const [capacidad, setCapacidad] = useState('');
  const [estadoInicial, setEstadoInicial] = useState<EstadoVehiculo>('operativo');
  const [habilitado, setHabilitado] = useState(true);
  const [nuevoEstado, setNuevoEstado] = useState<EstadoVehiculo | null>(null);
  const [motivo, setMotivo] = useState('');
  const [listo, setListo] = useState(esNuevo);
  const [error, setError] = useState<string | null>(null);
  const [errorEstado, setErrorEstado] = useState<string | null>(null);
  const [errorDisponibilidad, setErrorDisponibilidad] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [cambiandoEstado, setCambiandoEstado] = useState(false);
  const [cambiandoDisponibilidad, setCambiandoDisponibilidad] = useState(false);

  // Al cargar un vehículo existente, el formulario parte con sus datos actuales.
  useEffect(() => {
    const v = carga.datos;
    if (!v || listo) return;
    // Copiar los datos cargados al formulario una sola vez es justo lo que se busca aquí.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIdentificador(v.identificador);
    setPatente(v.patente);
    setCapacidad(String(v.capacidad));
    setHabilitado(v.habilitado);
    setListo(true);
  }, [carga.datos, listo]);

  if (!esNuevo && carga.cargando && !carga.datos) return <Cargando />;
  if (!esNuevo && (carga.error || !carga.datos)) {
    return (
      <ErrorMensaje
        mensaje={carga.error ?? 'No se encontró el vehículo.'}
        onReintentar={carga.recargar}
      />
    );
  }
  const vehiculo = carga.datos;

  /** Revisa lo mismo que el servidor, para avisar antes de enviar. */
  function problemas(): string[] {
    const lista: string[] = [];
    const identificadorLimpio = identificador.trim();
    const patenteLimpia = patente.trim();
    const capacidadNumero = Number(capacidad);

    if (!identificadorLimpio) {
      lista.push('Escribe el identificador del vehículo.');
    } else if (!/^[A-Za-z0-9-]+$/.test(identificadorLimpio)) {
      lista.push('El identificador solo admite letras, números y guiones, sin espacios.');
    } else if (identificadorLimpio.length > 20) {
      lista.push('El identificador admite hasta 20 caracteres.');
    }
    if (!patenteLimpia) {
      lista.push('Escribe la patente del vehículo.');
    } else if (!/^[A-Za-z0-9-]+$/.test(patenteLimpia)) {
      lista.push('La patente solo admite letras, números y guiones, sin espacios.');
    } else if (patenteLimpia.length < 4 || patenteLimpia.length > 10) {
      lista.push('La patente debe tener entre 4 y 10 caracteres.');
    }
    if (
      !/^\d+$/.test(capacidad.trim()) ||
      !Number.isInteger(capacidadNumero) ||
      capacidadNumero < 1
    ) {
      lista.push('La capacidad debe ser un número entero mayor que cero.');
    } else if (capacidadNumero > 200) {
      lista.push('La capacidad no puede superar 200 pasajeros.');
    }
    return lista;
  }

  async function guardar() {
    const faltan = problemas();
    if (faltan.length > 0) {
      Alert.alert('Revisa el formulario', faltan.join('\n'));
      return;
    }

    setGuardando(true);
    setError(null);
    try {
      const datos = {
        identificador: identificador.trim(),
        patente: patente.trim(),
        capacidad: Number(capacidad),
      };
      if (esNuevo) {
        const creado = await crearVehiculo({
          ...datos,
          estado_operativo: estadoInicial,
          habilitado,
        });
        Alert.alert('Vehículo registrado', 'Ya se puede asignar a turnos según su estado.');
        router.replace(`/vehiculo/${creado.id}`);
      } else {
        const actualizado = await editarVehiculo(Number(id), datos);
        setIdentificador(actualizado.identificador);
        setPatente(actualizado.patente);
        setCapacidad(String(actualizado.capacidad));
        setHabilitado(actualizado.habilitado);
        await carga.recargar();
        Alert.alert('Listo', 'Los datos del vehículo quedaron guardados.');
      }
    } catch (e) {
      setError(textoDeError(e));
    } finally {
      setGuardando(false);
    }
  }

  async function cambiarEstado() {
    if (!vehiculo) return;
    if (!nuevoEstado) {
      setErrorEstado('Elige el nuevo estado operativo.');
      return;
    }
    if (nuevoEstado === vehiculo.estado_operativo) {
      setErrorEstado('El vehículo ya está en ese estado.');
      return;
    }
    const motivoLimpio = motivo.trim();
    if (motivoLimpio.length < 3) {
      setErrorEstado('Explica el motivo del cambio (al menos 3 caracteres).');
      return;
    }
    if (motivoLimpio.length > 500) {
      setErrorEstado('El motivo admite hasta 500 caracteres.');
      return;
    }

    setCambiandoEstado(true);
    setErrorEstado(null);
    try {
      await cambiarEstadoVehiculo(Number(id), {
        estado_operativo: nuevoEstado,
        motivo: motivoLimpio,
      });
      setNuevoEstado(null);
      setMotivo('');
      await carga.recargar();
      Alert.alert(
        'Estado actualizado',
        'El cambio quedó registrado con fecha, responsable y motivo.',
      );
    } catch (e) {
      setErrorEstado(textoDeError(e));
    } finally {
      setCambiandoEstado(false);
    }
  }

  async function aplicarDisponibilidad(valor: boolean) {
    setCambiandoDisponibilidad(true);
    setErrorDisponibilidad(null);
    try {
      const actualizado = await habilitarVehiculo(Number(id), valor);
      setHabilitado(actualizado.habilitado);
      await carga.recargar();
      Alert.alert(
        'Listo',
        actualizado.habilitado
          ? 'El vehículo puede asignarse a turnos nuevos.'
          : 'El vehículo quedó deshabilitado para turnos nuevos.',
      );
    } catch (e) {
      setErrorDisponibilidad(textoDeError(e));
    } finally {
      setCambiandoDisponibilidad(false);
    }
  }

  function cambiarDisponibilidad(valor: boolean) {
    if (valor) {
      void aplicarDisponibilidad(true);
      return;
    }
    Alert.alert(
      'Deshabilitar vehículo',
      'Dejará de asignarse a turnos nuevos. Su historial e incidencias se conservan. ¿Continuar?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Deshabilitar',
          style: 'destructive',
          onPress: () => void aplicarDisponibilidad(false),
        },
      ],
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.contenido}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        esNuevo ? undefined : (
          <RefreshControl refreshing={carga.cargando} onRefresh={carga.recargar} />
        )
      }
    >
      <Stack.Screen
        options={{ title: esNuevo ? 'Nuevo vehículo' : (vehiculo?.identificador ?? 'Vehículo') }}
      />

      {vehiculo && (
        <View style={styles.tarjeta}>
          <Text style={styles.titulo}>{vehiculo.identificador}</Text>
          <Text style={styles.dato}>
            Patente {vehiculo.patente} · {vehiculo.capacidad} pasajeros
          </Text>
          <Text
            style={[
              styles.estado,
              vehiculo.estado_operativo !== 'operativo' && styles.estadoAlerta,
            ]}
          >
            {etiquetaEstadoVehiculo(vehiculo.estado_operativo)}
          </Text>
          <Text style={styles.dato}>
            {vehiculo.habilitado ? 'Habilitado' : 'Deshabilitado'} para turnos nuevos ·{' '}
            {vehiculo.total_incidencias}{' '}
            {vehiculo.total_incidencias === 1 ? 'incidencia' : 'incidencias'}
            {vehiculo.asignable ? '' : ' · no asignable'}
          </Text>
        </View>
      )}

      <Campo
        etiqueta="Identificador"
        value={identificador}
        onChangeText={setIdentificador}
        placeholder="Ej: BUS-11"
        autoCapitalize="characters"
        ayuda="Único entre vehículos. Solo letras, números y guiones."
        maxLength={20}
      />
      <Campo
        etiqueta="Patente"
        value={patente}
        onChangeText={setPatente}
        placeholder="Ej: ABCD-12"
        autoCapitalize="characters"
        ayuda="Única entre vehículos. Entre 4 y 10 caracteres."
        maxLength={10}
      />
      <Campo
        etiqueta="Capacidad"
        value={capacidad}
        onChangeText={setCapacidad}
        placeholder="Ej: 45"
        keyboardType="number-pad"
        maxLength={3}
        ayuda="Cantidad de pasajeros, de 1 a 200."
      />

      {esNuevo && (
        <>
          <Selector<EstadoVehiculo>
            etiqueta="Estado operativo inicial"
            valor={estadoInicial}
            onCambio={setEstadoInicial}
            opciones={OPCIONES_ESTADO}
          />
          <View style={styles.interruptor}>
            <View style={styles.flex}>
              <Text style={styles.etiqueta}>Habilitado para turnos</Text>
              <Text style={styles.ayuda}>
                Deshabilitado no se asigna a turnos nuevos; su historial se conserva.
              </Text>
            </View>
            <Switch
              value={habilitado}
              onValueChange={setHabilitado}
              disabled={guardando}
              accessibilityLabel="Habilitado para turnos"
            />
          </View>
        </>
      )}

      <CajaError mensaje={error} />
      <Boton
        titulo={guardando ? 'Guardando…' : esNuevo ? 'Registrar vehículo' : 'Guardar datos'}
        onPress={guardar}
        deshabilitado={guardando}
      />

      {!esNuevo && vehiculo && (
        <>
          <Text style={styles.subtitulo}>Cambiar estado operativo</Text>
          <Text style={styles.ayuda}>
            Cada cambio guarda la fecha, el responsable y el motivo. El estado actual es{' '}
            {etiquetaEstadoVehiculo(vehiculo.estado_operativo).toLowerCase()}.
          </Text>
          <Selector<EstadoVehiculo>
            etiqueta="Nuevo estado"
            valor={nuevoEstado}
            onCambio={setNuevoEstado}
            opciones={OPCIONES_ESTADO}
          />
          <Campo
            etiqueta="Motivo del cambio"
            value={motivo}
            onChangeText={setMotivo}
            placeholder="Ej: Falla de frenos detectada en la revisión"
            multiline
            maxLength={500}
            style={styles.multilinea}
            ayuda="Obligatorio, entre 3 y 500 caracteres."
          />
          <CajaError mensaje={errorEstado} />
          <Boton
            titulo={cambiandoEstado ? 'Registrando…' : 'Registrar cambio de estado'}
            onPress={cambiarEstado}
            deshabilitado={cambiandoEstado}
          />

          <Text style={styles.subtitulo}>Disponibilidad para turnos</Text>
          <View style={styles.interruptor}>
            <View style={styles.flex}>
              <Text style={styles.etiqueta}>Vehículo habilitado</Text>
              <Text style={styles.ayuda}>
                Deshabilitado no se asigna a turnos nuevos; su historial e incidencias se conservan.
              </Text>
            </View>
            <Switch
              value={habilitado}
              onValueChange={cambiarDisponibilidad}
              disabled={cambiandoDisponibilidad}
              accessibilityLabel="Vehículo habilitado"
            />
          </View>
          <CajaError mensaje={errorDisponibilidad} />

          <Text style={styles.subtitulo}>Código QR de la micro</Text>
          <View style={[styles.tarjeta, styles.qr]}>
            <QRCode value={textoQrDe(vehiculo.identificador)} size={180} />
            <Text style={styles.codigo}>{vehiculo.identificador}</Text>
            <Text style={[styles.dato, styles.centrado]}>
              Imprímelo y pégalo junto a la puerta. Los pasajeros lo escanean para vincularse a esta
              micro, o escriben el código de abajo.
            </Text>
          </View>

          <Text style={styles.subtitulo}>Cambios de estado</Text>
          {vehiculo.historial_estados.length === 0 && (
            <Text style={styles.dato}>Este vehículo no tiene cambios de estado registrados.</Text>
          )}
          {vehiculo.historial_estados.map((h) => (
            <View key={h.id} style={styles.tarjeta}>
              <Text style={styles.cambio}>
                {etiquetaEstadoVehiculo(h.estado_anterior)} →{' '}
                {etiquetaEstadoVehiculo(h.estado_nuevo)}
              </Text>
              {h.motivo && <Text style={styles.motivo}>{h.motivo}</Text>}
              <Text style={styles.dato}>
                {h.responsable_nombre || 'Sin responsable'} · {fechaHora(h.fecha)}
              </Text>
            </View>
          ))}

          <Text style={styles.subtitulo}>Incidencias informadas</Text>
          {vehiculo.incidencias.length === 0 && (
            <Text style={styles.dato}>No hay incidencias informadas para este vehículo.</Text>
          )}
          {vehiculo.incidencias.map((i) => (
            <TarjetaIncidencia key={i.id} incidencia={i} />
          ))}
        </>
      )}
    </ScrollView>
  );
}

const crearEstilos = (colors: Colores) =>
  StyleSheet.create({
    contenido: { padding: 16, gap: 12, paddingBottom: 40 },
    qr: { alignItems: 'center', gap: 8, paddingVertical: 18 },
    codigo: { fontSize: 22, fontWeight: '800', letterSpacing: 2, color: colors.text },
    centrado: { textAlign: 'center' },
    tarjeta: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: 12,
      padding: 14,
      gap: 4,
    },
    titulo: { fontSize: 18, fontWeight: '700', color: colors.text },
    subtitulo: { fontSize: 17, fontWeight: '700', color: colors.text, marginTop: 4 },
    cambio: { fontSize: 15, fontWeight: '600', color: colors.text },
    motivo: { fontSize: 14, color: colors.text },
    estado: { fontSize: 13, fontWeight: '700', color: colors.primary },
    estadoAlerta: { color: colors.accent },
    dato: { fontSize: 14, color: colors.textMuted },
    ayuda: { fontSize: 13, color: colors.textMuted },
    multilinea: { minHeight: 100, textAlignVertical: 'top' },
    interruptor: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    flex: { flex: 1, gap: 2 },
    etiqueta: { fontSize: 14, fontWeight: '600', color: colors.text },
  });
