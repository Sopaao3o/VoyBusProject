import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Boton } from '../src/components/Formulario';
import { Avatar } from '../src/components/perfil/Avatar';
import { usePreferencias } from '../src/session/PreferenciasContext';
import { useUsuario } from '../src/session/UsuarioContext';
import type { Colores } from '../src/theme/colors';

const ROL: Record<string, string> = {
  pasajero: 'Pasajero',
  conductor: 'Conductor',
  administrador: 'Administrador',
};

// Cuenta (se abre desde el botón redondo del mapa): iniciar sesión o crear cuenta (ACC-01, ACC-02) y, con sesión iniciada,
// preferencias personales (ACC-06), seguridad de la cuenta (2FA, contraseña) y cierre de sesión (ACC-03).
export default function CuentaScreen() {
  const router = useRouter();
  const { usuario, cerrarSesion } = useUsuario();
  const { colores } = usePreferencias();
  const [cerrando, setCerrando] = useState(false);
  const styles = useMemo(() => crearEstilos(colores), [colores]);

  if (!usuario) {
    return (
      <ScrollView
        style={{ backgroundColor: colores.background }}
        contentContainerStyle={styles.pantalla}
      >
        <Text style={styles.titulo}>Tu cuenta</Text>
        <Text style={styles.ayuda}>
          Puedes consultar líneas y paraderos sin cuenta. Para solicitar paradas o gestionar turnos,
          inicia sesión.
        </Text>
        <Boton titulo="Iniciar sesión" onPress={() => router.push('/login')} />
        <Boton
          titulo="Crear cuenta de pasajero"
          variante="secundario"
          onPress={() => router.push('/registro')}
        />
        <Boton
          titulo="Términos y privacidad"
          variante="secundario"
          onPress={() => router.push('/terminos')}
        />
      </ScrollView>
    );
  }

  const esInvitado = usuario.tipo_acceso === 'invitado';

  const confirmarCierre = () =>
    Alert.alert('Cerrar sesión', '¿Quieres cerrar tu sesión en este dispositivo?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Cerrar sesión',
        style: 'destructive',
        onPress: async () => {
          setCerrando(true);
          await cerrarSesion();
          setCerrando(false);
          // ACC-03: tras salir, la app vuelve a la pantalla de acceso.
          router.replace('/login');
        },
      },
    ]);

  return (
    <ScrollView
      style={{ backgroundColor: colores.background }}
      contentContainerStyle={styles.pantalla}
    >
      <View style={styles.tarjeta}>
        <Avatar nombre={usuario.nombre} foto={usuario.foto ?? null} tamano={56} />
        <View style={styles.tarjetaTextos}>
          <Text style={styles.nombre}>{usuario.nombre}</Text>
          <Text style={styles.rol}>
            {ROL[usuario.rol] ?? usuario.rol}
            {esInvitado ? ' · invitado' : ''}
          </Text>
          {usuario.alias && <Text style={styles.contacto}>@{usuario.alias}</Text>}
          {usuario.correo && <Text style={styles.contacto}>{usuario.correo}</Text>}
          {usuario.telefono && <Text style={styles.contacto}>{usuario.telefono}</Text>}
        </View>
      </View>

      {esInvitado ? (
        <>
          <Text style={styles.ayuda}>
            Estás como invitado: la cuenta es temporal. Crea una cuenta para conservar tus datos.
          </Text>
          <Text style={styles.subtitulo}>Notificaciones</Text>
          <Text style={styles.ayuda}>
            Consulta los avisos de tu viaje actual. Los avisos de líneas favoritas requieren una
            cuenta registrada.
          </Text>
          <Boton
            titulo="Ver mis notificaciones"
            variante="secundario"
            onPress={() => router.push('/notificaciones')}
          />
          <Boton titulo="Crear cuenta de pasajero" onPress={() => router.push('/registro')} />
        </>
      ) : (
        <>
          {usuario.rol === 'pasajero' && (
            <>
              <Text style={styles.subtitulo}>Perfil</Text>
              <Text style={styles.ayuda}>
                Cambia tu nombre visible, alias, foto y correo; consulta y quita tus líneas y
                paraderos favoritos.
              </Text>
              <Boton titulo="Configurar perfil" onPress={() => router.push('/perfil')} />

              <Text style={styles.subtitulo}>Notificaciones</Text>
              <Text style={styles.ayuda}>
                Revisa los avisos de tu viaje actual y de tus líneas favoritas. Puedes elegir qué
                avisos recibir en tus preferencias.
              </Text>
              <Boton
                titulo="Ver mis notificaciones"
                variante="secundario"
                onPress={() => router.push('/notificaciones')}
              />

              <Text style={styles.subtitulo}>Historial personal</Text>
              <Text style={styles.ayuda}>
                Revisa tus viajes vinculados y las paradas que solicitaste, del más reciente al más
                antiguo, con el estado final de cada solicitud.
              </Text>
              <Boton
                titulo="Ver mi historial"
                variante="secundario"
                onPress={() => router.push('/historial')}
              />
            </>
          )}

          <Text style={styles.subtitulo}>Preferencias</Text>
          <Text style={styles.ayuda}>
            Elige idioma, tema claro u oscuro, qué notificaciones recibir y si compartes tu
            actividad reciente.
          </Text>
          <Boton
            titulo="Configurar preferencias"
            variante="secundario"
            onPress={() => router.push('/preferencias')}
          />

          <Text style={styles.subtitulo}>Seguridad</Text>
          <Text style={styles.ayuda}>
            Verificación en dos pasos: {usuario.dos_factores_activo ? 'activada' : 'desactivada'}.
          </Text>
          <Boton
            titulo={
              usuario.dos_factores_activo
                ? 'Desactivar verificación en dos pasos'
                : 'Activar verificación en dos pasos'
            }
            variante="secundario"
            onPress={() => router.push('/dos-factores')}
          />
          <Boton
            titulo="Cambiar contraseña"
            variante="secundario"
            onPress={() => router.push('/cambiar-password')}
          />
        </>
      )}

      <Boton
        titulo="Términos y privacidad"
        variante="secundario"
        onPress={() => router.push('/terminos')}
      />
      <Boton
        titulo={cerrando ? 'Cerrando sesión…' : 'Cerrar sesión'}
        variante="peligro"
        onPress={confirmarCierre}
        deshabilitado={cerrando}
      />
    </ScrollView>
  );
}

function crearEstilos(colores: Colores) {
  return StyleSheet.create({
    pantalla: { padding: 16, gap: 12, paddingBottom: 40 },
    titulo: { fontSize: 20, fontWeight: '700', color: colores.text },
    subtitulo: { fontSize: 16, fontWeight: '700', color: colores.text, marginTop: 6 },
    ayuda: { color: colores.textMuted },
    tarjeta: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      backgroundColor: colores.primary,
      borderRadius: 12,
      padding: 16,
    },
    tarjetaTextos: { flex: 1, gap: 2 },
    nombre: { fontSize: 20, fontWeight: '700', color: colores.onPrimary },
    rol: { fontSize: 14, fontWeight: '600', color: colores.onPrimary, opacity: 0.9 },
    contacto: { fontSize: 14, color: colores.onPrimary, opacity: 0.9 },
  });
}
