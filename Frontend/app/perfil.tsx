import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, usePreventRemove, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { textoDeError } from '../src/api/client';
import {
  listarLineasFavoritas,
  listarParaderosFavoritos,
  quitarLineaFavorita,
  quitarParaderoFavorito,
} from '../src/api/favoritos';
import { actualizarPerfil, descartarCambioCorreo, obtenerPerfil } from '../src/api/perfil';
import type { ActualizarPerfilBody, LineaFavorita, Paradero, Perfil } from '../src/api/tipos';
import { CajaError, Cargando, ErrorMensaje } from '../src/components/Estados';
import { Aviso } from '../src/components/Etiquetas';
import { Boton, Campo } from '../src/components/Formulario';
import { Avatar } from '../src/components/perfil/Avatar';
import { FilaLineaFavorita, FilaParaderoFavorito } from '../src/components/perfil/Favoritos';
import { usePreferencias } from '../src/session/PreferenciasContext';
import { useUsuario } from '../src/session/UsuarioContext';
import type { Colores } from '../src/theme/colors';

// ACC-05: alias único, sin espacios y de hasta 15 caracteres alfanuméricos.
const ALIAS_VALIDO = /^[A-Za-z0-9]{1,15}$/;
// La foto viaja como data URL; el backend acepta hasta 2 MB.
const FOTO_MAX_BYTES = 2 * 1024 * 1024;

// ACC-05: configurar el perfil del pasajero registrado. Los cambios de nombre, alias y foto se
// guardan juntos o se descartan; el correo nuevo se verifica antes de reemplazar al anterior.
export default function PerfilScreen() {
  const router = useRouter();
  const { usuario, actualizarUsuario } = useUsuario();
  const { colores } = usePreferencias();
  const styles = useMemo(() => crearEstilos(colores), [colores]);
  const puedeConfigurar = usuario?.rol === 'pasajero' && usuario.tipo_acceso !== 'invitado';

  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  const [nombre, setNombre] = useState('');
  const [alias, setAlias] = useState('');
  const [foto, setFoto] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [salirSinAviso, setSalirSinAviso] = useState(false);

  const [lineas, setLineas] = useState<LineaFavorita[]>([]);
  const [paraderos, setParaderos] = useState<Paradero[]>([]);
  const [cargandoFavoritos, setCargandoFavoritos] = useState(true);
  const [errorFavoritos, setErrorFavoritos] = useState<string | null>(null);
  const [quitando, setQuitando] = useState<string | null>(null);
  const [procesandoCorreo, setProcesandoCorreo] = useState(false);

  const hayCambiosRef = useRef(false);

  const aplicarPerfil = useCallback(
    (nuevo: Perfil) => {
      setPerfil(nuevo);
      setNombre(nuevo.nombre);
      setAlias(nuevo.alias ?? '');
      setFoto(nuevo.foto);
      setError(null);
    },
    [setError],
  );

  const cargarPerfil = useCallback(async () => {
    try {
      aplicarPerfil(await obtenerPerfil());
      setErrorCarga(null);
    } catch (e) {
      setErrorCarga(textoDeError(e));
    } finally {
      setCargando(false);
    }
  }, [aplicarPerfil]);

  const cargarFavoritos = useCallback(async () => {
    setCargandoFavoritos(true);
    setErrorFavoritos(null);
    try {
      const [lineasGuardadas, paraderosGuardados] = await Promise.all([
        listarLineasFavoritas(),
        listarParaderosFavoritos(),
      ]);
      setLineas(lineasGuardadas);
      setParaderos(paraderosGuardados);
    } catch (e) {
      setErrorFavoritos(textoDeError(e));
    } finally {
      setCargandoFavoritos(false);
    }
  }, []);

  // Al abrir la pantalla y al volver del cambio de correo se refresca el perfil. Si hay un
  // borrador sin guardar no se sobrescribe.
  useFocusEffect(
    useCallback(() => {
      if (!puedeConfigurar || hayCambiosRef.current) return;
      void cargarPerfil();
      void cargarFavoritos();
    }, [puedeConfigurar, cargarPerfil, cargarFavoritos]),
  );

  const hayCambios =
    perfil !== null &&
    (nombre.trim() !== perfil.nombre ||
      (alias.trim() || null) !== perfil.alias ||
      foto !== perfil.foto);

  useEffect(() => {
    hayCambiosRef.current = hayCambios;
  }, [hayCambios]);

  const aliasLimpio = alias.trim();
  const aliasInvalido = aliasLimpio !== '' && !ALIAS_VALIDO.test(aliasLimpio);
  const nombreValido = nombre.trim().length >= 2 && nombre.trim().length <= 80;

  function descartarCambios() {
    if (!perfil) return;
    setNombre(perfil.nombre);
    setAlias(perfil.alias ?? '');
    setFoto(perfil.foto);
    setError(null);
  }

  async function guardar() {
    if (!perfil) return false;
    if (!nombreValido) {
      setError('El nombre debe tener entre 2 y 80 caracteres.');
      return false;
    }
    if (aliasInvalido) {
      setError('El alias admite hasta 15 caracteres alfanuméricos, sin espacios ni símbolos.');
      return false;
    }

    const cambios: ActualizarPerfilBody = {};
    if (nombre.trim() !== perfil.nombre) cambios.nombre = nombre.trim();
    if ((alias.trim() || null) !== perfil.alias) cambios.alias = alias.trim() || null;
    if (foto !== perfil.foto) cambios.foto = foto;

    if (Object.keys(cambios).length === 0) {
      setError('No hay cambios por guardar.');
      return false;
    }

    setError(null);
    setGuardando(true);
    try {
      const actualizado = await actualizarPerfil(cambios);
      aplicarPerfil(actualizado);
      if (usuario) {
        actualizarUsuario({
          ...usuario,
          nombre: actualizado.nombre,
          alias: actualizado.alias,
          foto: actualizado.foto,
        });
      }
      Alert.alert('Perfil actualizado', 'Tus datos se guardaron.');
      return true;
    } catch (e) {
      setError(textoDeError(e));
      return false;
    } finally {
      setGuardando(false);
    }
  }

  // ACC-05: si se intenta salir con cambios pendientes, se puede guardar o descartar.
  usePreventRemove(hayCambios && !salirSinAviso, ({ repeat }) => {
    Alert.alert(
      'Cambios sin guardar',
      'Tienes cambios en tu perfil. ¿Quieres guardarlos o descartarlos?',
      [
        { text: 'Seguir editando', style: 'cancel' },
        {
          text: 'Descartar',
          style: 'destructive',
          onPress: () => {
            descartarCambios();
            setSalirSinAviso(true);
            repeat();
          },
        },
        {
          text: 'Guardar',
          onPress: async () => {
            if (await guardar()) {
              setSalirSinAviso(true);
              repeat();
            }
          },
        },
      ],
    );
  });

  async function elegirFoto() {
    const permiso = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permiso.granted) {
      Alert.alert(
        'Permiso necesario',
        'Para elegir tu foto, permite que VoyBus acceda a tus imágenes.',
      );
      return;
    }

    const resultado = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.6,
      base64: true,
    });
    if (resultado.canceled) return;

    const imagen = resultado.assets[0];
    if (!imagen?.base64) {
      Alert.alert('No se pudo leer la imagen', 'Elige otra imagen de tu galería.');
      return;
    }

    const relleno = imagen.base64.endsWith('==') ? 2 : imagen.base64.endsWith('=') ? 1 : 0;
    const bytes = Math.floor((imagen.base64.length * 3) / 4) - relleno;
    if (bytes > FOTO_MAX_BYTES) {
      Alert.alert('La foto es muy grande', 'Elige una imagen de hasta 2 MB.');
      return;
    }

    const tipo =
      imagen.mimeType === 'image/png' || imagen.mimeType === 'image/webp'
        ? imagen.mimeType
        : 'image/jpeg';
    setFoto(`data:${tipo};base64,${imagen.base64}`);
    setError(null);
  }

  function confirmarDescarteCorreo() {
    Alert.alert(
      'Descartar cambio de correo',
      `Tu correo seguirá siendo ${perfil?.correo ?? 'el actual'}.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Descartar',
          style: 'destructive',
          onPress: async () => {
            setProcesandoCorreo(true);
            setError(null);
            try {
              await descartarCambioCorreo();
              await cargarPerfil();
            } catch (e) {
              setError(textoDeError(e));
            } finally {
              setProcesandoCorreo(false);
            }
          },
        },
      ],
    );
  }

  async function quitarLinea(linea: LineaFavorita) {
    setQuitando(`linea:${linea.id}`);
    setErrorFavoritos(null);
    try {
      await quitarLineaFavorita(linea.id);
      setLineas((actuales) => actuales.filter((l) => l.id !== linea.id));
    } catch (e) {
      setErrorFavoritos(textoDeError(e));
    } finally {
      setQuitando(null);
    }
  }

  async function quitarParadero(paradero: Paradero) {
    setQuitando(`paradero:${paradero.id}`);
    setErrorFavoritos(null);
    try {
      await quitarParaderoFavorito(paradero.id);
      setParaderos((actuales) => actuales.filter((p) => p.id !== paradero.id));
    } catch (e) {
      setErrorFavoritos(textoDeError(e));
    } finally {
      setQuitando(null);
    }
  }

  if (!usuario) {
    return <ErrorMensaje mensaje="Inicia sesión para configurar tu perfil." />;
  }
  if (!puedeConfigurar) {
    return (
      <ErrorMensaje mensaje="Solo los pasajeros registrados pueden configurar su perfil. Crea una cuenta para continuar." />
    );
  }
  if (cargando && !perfil) return <Cargando />;
  if (!perfil) {
    return (
      <ErrorMensaje
        mensaje={errorCarga ?? 'No se pudo cargar tu perfil.'}
        onReintentar={cargarPerfil}
      />
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: colores.background }}
      contentContainerStyle={styles.contenido}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.encabezado}>
        <Avatar nombre={nombre || perfil.nombre} foto={foto} />
        <View style={styles.encabezadoTextos}>
          <Text style={styles.encabezadoNombre}>{nombre.trim() || perfil.nombre}</Text>
          {alias.trim() !== '' && <Text style={styles.encabezadoDetalle}>@{alias.trim()}</Text>}
          <Text style={styles.encabezadoDetalle}>{perfil.correo ?? 'Sin correo electrónico'}</Text>
          {foto !== perfil.foto && (
            <Text style={styles.vistaPrevia}>Vista previa: aún no se ha guardado</Text>
          )}
        </View>
      </View>

      <Text style={styles.subtitulo}>Datos personales</Text>
      <Campo
        etiqueta="Nombre visible"
        value={nombre}
        onChangeText={(texto) => {
          setNombre(texto);
          setError(null);
        }}
        maxLength={80}
        autoCapitalize="words"
        ayuda="Es el nombre que verán los demás. Entre 2 y 80 caracteres."
      />
      <Campo
        etiqueta="Alias (opcional)"
        value={alias}
        onChangeText={(texto) => {
          setAlias(texto);
          setError(null);
        }}
        maxLength={15}
        ayuda="Único, sin espacios y de hasta 15 caracteres alfanuméricos."
      />
      {aliasInvalido && (
        <Text style={styles.errorCampo} accessibilityRole="alert">
          El alias solo admite letras y números, sin espacios ni símbolos.
        </Text>
      )}

      <View style={styles.filaFoto}>
        <Boton
          titulo={foto ? 'Cambiar foto' : 'Elegir foto'}
          variante="secundario"
          onPress={elegirFoto}
          deshabilitado={guardando}
        />
        {foto && (
          <Boton
            titulo="Quitar foto"
            variante="secundario"
            onPress={() => {
              setFoto(null);
              setError(null);
            }}
            deshabilitado={guardando}
          />
        )}
      </View>
      <Text style={styles.ayudaFoto}>
        Puedes previsualizar la foto antes de guardarla. Se admite PNG, JPG o WEBP de hasta 2 MB.
      </Text>

      <CajaError mensaje={error} />
      <Boton
        titulo={guardando ? 'Guardando…' : 'Guardar cambios'}
        onPress={guardar}
        deshabilitado={guardando || !hayCambios}
      />
      {hayCambios && (
        <Boton
          titulo="Descartar cambios"
          variante="secundario"
          onPress={descartarCambios}
          deshabilitado={guardando}
        />
      )}

      <Text style={styles.subtitulo}>Correo electrónico</Text>
      <View style={styles.caja}>
        <View style={styles.cajaFila}>
          <Ionicons name="mail-outline" size={20} color={colores.primary} />
          <View style={styles.cajaTextos}>
            <Text style={styles.dato}>{perfil.correo ?? 'Sin correo electrónico'}</Text>
            <Text style={styles.detalle}>
              {perfil.correo_verificado ? 'Verificado' : 'Sin verificar'}
            </Text>
          </View>
        </View>

        {perfil.correo_pendiente && (
          <Aviso
            texto={`Cambio pendiente a ${perfil.correo_pendiente.correo}. Confirma el código para reemplazar tu correo actual.`}
          />
        )}

        <Boton
          titulo={
            perfil.correo_pendiente ? 'Verificar el correo nuevo' : 'Cambiar correo electrónico'
          }
          variante="secundario"
          onPress={() => router.push('/perfil-correo')}
          deshabilitado={procesandoCorreo}
        />
        {perfil.correo_pendiente && (
          <Boton
            titulo={procesandoCorreo ? 'Descartando…' : 'Descartar cambio pendiente'}
            variante="secundario"
            onPress={confirmarDescarteCorreo}
            deshabilitado={procesandoCorreo}
          />
        )}
      </View>

      <Text style={styles.subtitulo}>Accesos frecuentes</Text>
      <Text style={styles.ayuda}>
        Desde aquí puedes consultar y quitar las líneas y paraderos que guardaste como favoritos.
      </Text>

      {cargandoFavoritos && lineas.length === 0 && paraderos.length === 0 ? (
        <ActivityIndicator color={colores.primary} style={styles.cargando} />
      ) : (
        <>
          <Text style={styles.grupoFavoritos}>Líneas favoritas</Text>
          {lineas.length === 0 ? (
            <Text style={styles.vacio}>No tienes líneas favoritas guardadas.</Text>
          ) : (
            <View style={styles.listaFavoritos}>
              {lineas.map((linea) => (
                <FilaLineaFavorita
                  key={linea.id}
                  linea={linea}
                  quitando={quitando === `linea:${linea.id}`}
                  onQuitar={() => void quitarLinea(linea)}
                />
              ))}
            </View>
          )}

          <Text style={styles.grupoFavoritos}>Paraderos favoritos</Text>
          {paraderos.length === 0 ? (
            <Text style={styles.vacio}>No tienes paraderos favoritos guardados.</Text>
          ) : (
            <View style={styles.listaFavoritos}>
              {paraderos.map((paradero) => (
                <FilaParaderoFavorito
                  key={paradero.id}
                  paradero={paradero}
                  quitando={quitando === `paradero:${paradero.id}`}
                  onQuitar={() => void quitarParadero(paradero)}
                />
              ))}
            </View>
          )}
        </>
      )}
      <CajaError mensaje={errorFavoritos} />
    </ScrollView>
  );
}

function crearEstilos(colores: Colores) {
  return StyleSheet.create({
    contenido: { padding: 16, gap: 14, paddingBottom: 40 },
    encabezado: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 16,
      backgroundColor: colores.surface,
      borderColor: colores.border,
      borderWidth: 1,
      borderRadius: 12,
      padding: 16,
    },
    encabezadoTextos: { flex: 1, gap: 2 },
    encabezadoNombre: { fontSize: 20, fontWeight: '700', color: colores.text },
    encabezadoDetalle: { fontSize: 14, color: colores.textMuted },
    vistaPrevia: { fontSize: 12, color: colores.warning, fontWeight: '600', marginTop: 2 },
    subtitulo: { fontSize: 16, fontWeight: '700', color: colores.text, marginTop: 6 },
    ayuda: { fontSize: 14, color: colores.textMuted },
    ayudaFoto: { fontSize: 12, color: colores.textMuted },
    errorCampo: { fontSize: 12, color: colores.accent, fontWeight: '600' },
    filaFoto: { flexDirection: 'row', gap: 10 },
    caja: {
      backgroundColor: colores.surface,
      borderColor: colores.border,
      borderWidth: 1,
      borderRadius: 12,
      padding: 14,
      gap: 12,
    },
    cajaFila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    cajaTextos: { flex: 1, gap: 2 },
    dato: { fontSize: 15, fontWeight: '600', color: colores.text },
    detalle: { fontSize: 13, color: colores.textMuted },
    grupoFavoritos: { fontSize: 14, fontWeight: '700', color: colores.text, marginTop: 4 },
    listaFavoritos: { gap: 8 },
    vacio: { fontSize: 14, color: colores.textMuted, fontStyle: 'italic' },
    cargando: { marginVertical: 12 },
  });
}
