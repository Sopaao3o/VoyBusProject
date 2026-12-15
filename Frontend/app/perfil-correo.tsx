import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { textoDeError } from '../src/api/client';
import {
  descartarCambioCorreo,
  obtenerPerfil,
  solicitarCambioCorreo,
  verificarCambioCorreo,
} from '../src/api/perfil';
import type { Perfil } from '../src/api/tipos';
import { CajaError, Cargando, ErrorMensaje } from '../src/components/Estados';
import { Aviso } from '../src/components/Etiquetas';
import { Boton, Campo } from '../src/components/Formulario';
import { usePreferencias } from '../src/session/PreferenciasContext';
import { useUsuario } from '../src/session/UsuarioContext';
import type { Colores } from '../src/theme/colors';

const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ACC-05: cambiar el correo en dos pasos. El correo nuevo solo reemplaza al anterior cuando se
// confirma el código enviado; hasta entonces la cuenta sigue usando el correo actual.
export default function PerfilCorreoScreen() {
  const router = useRouter();
  const { usuario, actualizarUsuario } = useUsuario();
  const { colores } = usePreferencias();
  const styles = useMemo(() => crearEstilos(colores), [colores]);
  const puedeConfigurar = usuario?.rol === 'pasajero' && usuario.tipo_acceso !== 'invitado';

  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  const [paso, setPaso] = useState<'correo' | 'codigo'>('correo');
  const [correo, setCorreo] = useState('');
  const [codigo, setCodigo] = useState('');
  const [codigoDesarrollo, setCodigoDesarrollo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const actual = await obtenerPerfil();
      setPerfil(actual);
      setErrorCarga(null);
      if (actual.correo_pendiente) {
        setPaso('codigo');
        setCorreo(actual.correo_pendiente.correo);
        setAviso(`Tienes un cambio de correo pendiente a ${actual.correo_pendiente.correo}.`);
      }
    } catch (e) {
      setErrorCarga(textoDeError(e));
    } finally {
      setCargando(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (puedeConfigurar) void cargar();
    }, [puedeConfigurar, cargar]),
  );

  async function pedirCodigo() {
    const limpio = correo.trim().toLowerCase();
    if (!CORREO_VALIDO.test(limpio)) {
      setError('Escribe un correo electrónico válido.');
      return;
    }
    if (perfil && limpio === (perfil.correo ?? '').toLowerCase()) {
      setError('Ese ya es el correo de tu cuenta.');
      return;
    }

    setError(null);
    setAviso(null);
    setEnviando(true);
    try {
      const respuesta = await solicitarCambioCorreo(limpio);
      setCorreo(respuesta.correo_pendiente);
      setPaso('codigo');
      setAviso(respuesta.mensaje);
      // En desarrollo el backend devuelve el código porque no hay servicio de correo.
      if (respuesta.codigo_desarrollo) {
        setCodigoDesarrollo(respuesta.codigo_desarrollo);
        setCodigo(respuesta.codigo_desarrollo);
      }
    } catch (e) {
      setError(textoDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  async function confirmar() {
    if (!/^\d{6}$/.test(codigo.trim())) {
      setError('El código de verificación debe tener 6 dígitos.');
      return;
    }

    setError(null);
    setEnviando(true);
    try {
      const actualizado = await verificarCambioCorreo(codigo.trim());
      setPerfil(actualizado);
      if (usuario) actualizarUsuario({ ...usuario, correo: actualizado.correo });
      Alert.alert('Correo actualizado', `Ahora tu correo es ${actualizado.correo}.`);
      router.back();
    } catch (e) {
      setError(textoDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  function confirmarDescarte() {
    Alert.alert(
      'Descartar cambio de correo',
      `Tu correo seguirá siendo ${perfil?.correo ?? 'el actual'}.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Descartar',
          style: 'destructive',
          onPress: async () => {
            setError(null);
            setEnviando(true);
            try {
              await descartarCambioCorreo();
              router.back();
            } catch (e) {
              setError(textoDeError(e));
            } finally {
              setEnviando(false);
            }
          },
        },
      ],
    );
  }

  if (!usuario) {
    return <ErrorMensaje mensaje="Inicia sesión para cambiar tu correo." />;
  }
  if (!puedeConfigurar) {
    return (
      <ErrorMensaje mensaje="Solo los pasajeros registrados pueden cambiar el correo de su cuenta." />
    );
  }
  if (cargando) return <Cargando />;
  if (!perfil) {
    return (
      <ErrorMensaje mensaje={errorCarga ?? 'No se pudo cargar tu perfil.'} onReintentar={cargar} />
    );
  }

  if (paso === 'correo') {
    return (
      <ScrollView
        style={{ backgroundColor: colores.background }}
        contentContainerStyle={styles.contenido}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.titulo}>Cambia tu correo electrónico</Text>
        <Text style={styles.ayuda}>
          Te enviaremos un código de 6 dígitos al correo nuevo. Tu correo actual seguirá activo
          hasta que confirmes el código.
        </Text>

        <View style={styles.actual}>
          <Text style={styles.etiquetaActual}>Correo actual</Text>
          <Text style={styles.correoActual}>{perfil.correo ?? 'Sin correo electrónico'}</Text>
        </View>

        <Campo
          etiqueta="Correo nuevo"
          value={correo}
          onChangeText={(texto) => {
            setCorreo(texto);
            setError(null);
          }}
          placeholder="nuevo@example.com"
          keyboardType="email-address"
          textContentType="emailAddress"
          autoCapitalize="none"
        />

        <CajaError mensaje={error} />
        <Boton
          titulo={enviando ? 'Enviando…' : 'Enviar código de verificación'}
          onPress={pedirCodigo}
          deshabilitado={enviando}
        />
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: colores.background }}
      contentContainerStyle={styles.contenido}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.titulo}>Verifica tu correo nuevo</Text>
      <Text style={styles.ayuda}>
        Enviamos un código de 6 dígitos a {correo}. Ingrésalo para reemplazar tu correo actual. El
        código vence a los 15 minutos.
      </Text>

      {codigoDesarrollo !== '' && (
        <Aviso texto={`Modo desarrollo: el código es ${codigoDesarrollo}.`} />
      )}
      {aviso && <Text style={styles.aviso}>{aviso}</Text>}

      <Campo
        etiqueta="Código de verificación"
        value={codigo}
        onChangeText={(texto) => {
          setCodigo(texto);
          setError(null);
        }}
        placeholder="123456"
        keyboardType="number-pad"
        maxLength={6}
      />

      <CajaError mensaje={error} />
      <Boton
        titulo={enviando ? 'Verificando…' : 'Verificar y cambiar correo'}
        onPress={confirmar}
        deshabilitado={enviando}
      />
      <Boton
        titulo="Descartar cambio y volver"
        variante="secundario"
        onPress={confirmarDescarte}
        deshabilitado={enviando}
      />
    </ScrollView>
  );
}

function crearEstilos(colores: Colores) {
  return StyleSheet.create({
    contenido: { padding: 16, gap: 14, paddingBottom: 40 },
    titulo: { fontSize: 20, fontWeight: '700', color: colores.text },
    ayuda: { fontSize: 14, color: colores.textMuted },
    aviso: { fontSize: 14, color: colores.primary, fontWeight: '600' },
    actual: {
      backgroundColor: colores.surface,
      borderColor: colores.border,
      borderWidth: 1,
      borderRadius: 10,
      padding: 12,
      gap: 2,
    },
    etiquetaActual: { fontSize: 12, fontWeight: '600', color: colores.textMuted },
    correoActual: { fontSize: 15, fontWeight: '600', color: colores.text },
  });
}
