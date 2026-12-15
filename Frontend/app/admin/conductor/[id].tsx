import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { textoDeError } from '../../../src/api/client';
import {
  crearConductor,
  editarConductor,
  habilitarConductor,
  obtenerConductorAdmin,
} from '../../../src/api/flota';
import { CajaError, Cargando, ErrorMensaje } from '../../../src/components/Estados';
import { Boton, Campo, CampoPassword } from '../../../src/components/Formulario';
import { ReglasPassword } from '../../../src/components/ReglasPassword';
import { useApi } from '../../../src/hooks/useApi';
import type { Colores } from '../../../src/theme/colors';
import { useEstilos } from '../../../src/theme/useTema';
import { fechaHora } from '../../../src/utils/fechas';

// ADM-02: registrar o editar un conductor (nombre, identificador, datos de contacto y estado de
// la cuenta). `id = "nuevo"` crea la cuenta con su contraseña inicial; después la contraseña solo
// la puede cambiar el propio conductor desde su cuenta.
export default function ConductorAdminScreen() {
  const styles = useEstilos(crearEstilos);
  const { id } = useLocalSearchParams<{ id: string }>();
  const esNuevo = id === 'nuevo';
  const router = useRouter();
  const carga = useApi(
    () => (esNuevo ? Promise.resolve(null) : obtenerConductorAdmin(Number(id))),
    [id],
  );

  const [nombre, setNombre] = useState('');
  const [identificador, setIdentificador] = useState('');
  const [correo, setCorreo] = useState('');
  const [telefono, setTelefono] = useState('');
  const [datosContacto, setDatosContacto] = useState('');
  const [password, setPassword] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [habilitado, setHabilitado] = useState(true);
  const [listo, setListo] = useState(esNuevo);
  const [error, setError] = useState<string | null>(null);
  const [errorCuenta, setErrorCuenta] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [cambiandoCuenta, setCambiandoCuenta] = useState(false);

  // Al cargar un conductor existente, el formulario parte con sus datos actuales.
  useEffect(() => {
    const c = carga.datos;
    if (!c || listo) return;
    // Copiar los datos cargados al formulario una sola vez es justo lo que se busca aquí.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNombre(c.nombre);
    setIdentificador(c.identificador ?? '');
    setCorreo(c.correo ?? '');
    setTelefono(c.telefono ?? '');
    setDatosContacto(c.datos_contacto ?? '');
    setHabilitado(c.habilitado);
    setListo(true);
  }, [carga.datos, listo]);

  if (!esNuevo && carga.cargando && !carga.datos) return <Cargando />;
  if (!esNuevo && (carga.error || !carga.datos)) {
    return (
      <ErrorMensaje
        mensaje={carga.error ?? 'No se encontró el conductor.'}
        onReintentar={carga.recargar}
      />
    );
  }
  const conductor = carga.datos;

  /** Revisa lo mismo que el servidor, para avisar antes de enviar. */
  function problemas(): string[] {
    const lista: string[] = [];
    const nombreLimpio = nombre.trim();
    const identificadorLimpio = identificador.trim();
    const correoLimpio = correo.trim();
    const telefonoDigitos = telefono.replace(/\D/g, '');

    if (nombreLimpio.length < 2) lista.push('El nombre debe tener al menos 2 caracteres.');
    if (nombreLimpio.length > 80) lista.push('El nombre admite hasta 80 caracteres.');
    if (!identificadorLimpio) {
      lista.push('Escribe el identificador del conductor.');
    } else if (!/^[A-Za-z0-9-]+$/.test(identificadorLimpio)) {
      lista.push('El identificador solo admite letras, números y guiones, sin espacios.');
    } else if (identificadorLimpio.length > 20) {
      lista.push('El identificador admite hasta 20 caracteres.');
    }
    if (correoLimpio && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correoLimpio)) {
      lista.push('El correo electrónico no es válido.');
    }
    if (telefono.trim() && !/^\d{8,15}$/.test(telefonoDigitos)) {
      lista.push('El teléfono debe tener entre 8 y 15 dígitos.');
    }
    if (esNuevo && !correoLimpio && !telefonoDigitos) {
      lista.push('Indica un correo o un teléfono para la cuenta del conductor.');
    }
    if (datosContacto.trim().length > 200) {
      lista.push('Los datos de contacto admiten hasta 200 caracteres.');
    }
    if (esNuevo) {
      if (!password) {
        lista.push('La contraseña inicial es obligatoria.');
      } else {
        if (password.length < 8 || password.length > 15) {
          lista.push('La contraseña debe tener entre 8 y 15 caracteres.');
        }
        if (!/\p{Lu}/u.test(password)) {
          lista.push('La contraseña debe incluir al menos una letra mayúscula.');
        }
        if (!/\p{Ll}/u.test(password)) {
          lista.push('La contraseña debe incluir al menos una letra minúscula.');
        }
        if (!/\d/.test(password)) {
          lista.push('La contraseña debe incluir al menos un número.');
        }
        if (!/[^\p{L}\p{N}\s]/u.test(password)) {
          lista.push('La contraseña debe incluir al menos un símbolo.');
        }
      }
      if (!confirmacion) {
        lista.push('Debes repetir la contraseña inicial.');
      } else if (password !== confirmacion) {
        lista.push('La confirmación no coincide con la contraseña.');
      }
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
        nombre: nombre.trim(),
        identificador: identificador.trim(),
        correo: correo.trim(),
        telefono: telefono.trim(),
        datos_contacto: datosContacto.trim(),
      };
      if (esNuevo) {
        const creado = await crearConductor({
          ...datos,
          password,
          estado: habilitado ? 'habilitado' : 'deshabilitado',
        });
        Alert.alert(
          'Conductor registrado',
          'La cuenta quedó creada con la contraseña inicial indicada.',
        );
        router.replace(`/admin/conductor/${creado.id}`);
      } else {
        const actualizado = await editarConductor(Number(id), datos);
        setNombre(actualizado.nombre);
        setIdentificador(actualizado.identificador ?? '');
        setCorreo(actualizado.correo ?? '');
        setTelefono(actualizado.telefono ?? '');
        setDatosContacto(actualizado.datos_contacto ?? '');
        setHabilitado(actualizado.habilitado);
        await carga.recargar();
        Alert.alert('Listo', 'Los cambios del conductor quedaron guardados.');
      }
    } catch (e) {
      setError(textoDeError(e));
    } finally {
      setGuardando(false);
    }
  }

  async function aplicarHabilitacion(valor: boolean) {
    setCambiandoCuenta(true);
    setErrorCuenta(null);
    try {
      const actualizado = await habilitarConductor(Number(id), valor);
      setHabilitado(actualizado.habilitado);
      await carga.recargar();
      Alert.alert(
        'Listo',
        actualizado.habilitado
          ? 'El conductor quedó habilitado.'
          : 'La cuenta quedó deshabilitada: no podrá iniciar sesión ni recibir turnos nuevos.',
      );
    } catch (e) {
      setErrorCuenta(textoDeError(e));
    } finally {
      setCambiandoCuenta(false);
    }
  }

  function cambiarHabilitacion(valor: boolean) {
    if (valor) {
      void aplicarHabilitacion(true);
      return;
    }
    Alert.alert(
      'Deshabilitar conductor',
      'Perderá el acceso de inmediato y no se le podrán asignar turnos nuevos. ¿Continuar?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Deshabilitar',
          style: 'destructive',
          onPress: () => void aplicarHabilitacion(false),
        },
      ],
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
      <Stack.Screen
        options={{ title: esNuevo ? 'Nuevo conductor' : `Conductor ${conductor?.nombre ?? ''}` }}
      />

      {conductor && (
        <View style={styles.resumen}>
          <Text style={styles.titulo}>{conductor.nombre}</Text>
          <Text style={styles.dato}>
            Identificador {conductor.identificador ?? '—'} ·{' '}
            {conductor.estado === 'habilitado' ? 'Habilitado' : 'Deshabilitado'}
          </Text>
          <Text style={styles.dato}>
            {conductor.fecha_registro
              ? `Registrado el ${fechaHora(conductor.fecha_registro)}`
              : 'Sin fecha de registro'}
            {conductor.dos_factores_activo ? ' · verificación en dos pasos activa' : ''}
          </Text>
        </View>
      )}

      <Campo
        etiqueta="Nombre"
        value={nombre}
        onChangeText={setNombre}
        placeholder="Ej: Carlos Rojas"
        autoCapitalize="words"
        maxLength={80}
      />
      <Campo
        etiqueta="Identificador"
        value={identificador}
        onChangeText={setIdentificador}
        placeholder="Ej: CON-012"
        autoCapitalize="characters"
        ayuda="Único entre conductores. Solo letras, números y guiones."
        maxLength={20}
      />
      <Campo
        etiqueta="Correo electrónico"
        value={correo}
        onChangeText={setCorreo}
        placeholder="conductor@example.com"
        keyboardType="email-address"
        textContentType="emailAddress"
        ayuda="Deja un correo o un teléfono. Si lo dejas vacío al editar, se conserva el actual."
      />
      <Campo
        etiqueta="Teléfono"
        value={telefono}
        onChangeText={setTelefono}
        placeholder="+56912345678"
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        ayuda="Entre 8 y 15 dígitos."
      />
      <Campo
        etiqueta="Datos de contacto (opcional)"
        value={datosContacto}
        onChangeText={setDatosContacto}
        placeholder="Ej: Turno de mañana, contacto de emergencia…"
        multiline
        maxLength={200}
        style={styles.multilinea}
        ayuda="Hasta 200 caracteres."
      />

      {esNuevo && (
        <>
          <CampoPassword
            etiqueta="Contraseña inicial"
            value={password}
            onChangeText={setPassword}
            textContentType="newPassword"
            maxLength={15}
          />
          <ReglasPassword tipo="registro" password={password} />
          <CampoPassword
            etiqueta="Repetir contraseña inicial"
            value={confirmacion}
            onChangeText={setConfirmacion}
            textContentType="newPassword"
            maxLength={15}
          />
        </>
      )}

      <CajaError mensaje={error} />
      <Boton
        titulo={guardando ? 'Guardando…' : esNuevo ? 'Registrar conductor' : 'Guardar cambios'}
        onPress={guardar}
        deshabilitado={guardando}
      />

      <Text style={styles.subtitulo}>Estado de la cuenta</Text>
      <View style={styles.interruptor}>
        <View style={styles.flex}>
          <Text style={styles.etiqueta}>Cuenta habilitada</Text>
          <Text style={styles.ayuda}>
            {esNuevo
              ? 'Deshabilitada no podrá iniciar sesión ni recibir turnos nuevos.'
              : 'Al deshabilitarla pierde el acceso de inmediato y no se le asignan turnos nuevos.'}
          </Text>
        </View>
        <Switch
          value={habilitado}
          onValueChange={esNuevo ? setHabilitado : cambiarHabilitacion}
          disabled={guardando || cambiandoCuenta}
          accessibilityLabel="Cuenta habilitada"
        />
      </View>
      <CajaError mensaje={errorCuenta} />

      {!esNuevo && (
        <Text style={styles.ayuda}>
          La contraseña no se cambia desde aquí: el conductor puede actualizarla desde su cuenta.
        </Text>
      )}
    </ScrollView>
  );
}

const crearEstilos = (colors: Colores) =>
  StyleSheet.create({
    contenido: { padding: 16, gap: 14, paddingBottom: 40 },
    resumen: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: 12,
      padding: 12,
      gap: 3,
    },
    titulo: { fontSize: 18, fontWeight: '700', color: colors.text },
    subtitulo: { fontSize: 17, fontWeight: '700', color: colors.text, marginTop: 4 },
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
    ayuda: { fontSize: 13, color: colors.textMuted },
    multilinea: { minHeight: 80, textAlignVertical: 'top' },
    dato: { fontSize: 14, color: colors.textMuted },
  });
