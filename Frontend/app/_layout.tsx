import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { AvisoParada } from '../src/components/AvisoParada';
import { AlertasParadaProvider } from '../src/session/AlertasParada';
import { AvisosAdministradorProvider } from '../src/session/AvisosAdministrador';
import { AvisosConductorProvider } from '../src/session/AvisosConductor';
import { GpsConductorProvider } from '../src/session/GpsConductor';
import { PreferenciasProvider, usePreferencias } from '../src/session/PreferenciasContext';
import { UsuarioProvider, useUsuario } from '../src/session/UsuarioContext';
import { colors } from '../src/theme/colors';

// Pantallas que solo se pueden ver con sesión iniciada (ACC-03).
const PANTALLAS_PRIVADAS = [
  'turno',
  'conductor',
  'viaje',
  'vehiculo',
  'cambiar-password',
  'dos-factores',
  'perfil',
  'perfil-correo',
  'preferencias',
  'historial',
  'notificaciones',
  'avisos',
  'viajar',
  'admin',
];
const PESTANAS_PRIVADAS = ['turnos', 'flota', 'mis-turnos', 'red', 'avisos', 'avisos-admin'];

function Navegacion() {
  const router = useRouter();
  const segmentos = useSegments() as string[];
  const { usuario, cargando } = useUsuario();
  const { colores } = usePreferencias();
  const [primero, segundo] = segmentos;

  // Sin sesión (se cerró o expiró) no se puede seguir en una pantalla privada ni volver a ella
  // con el botón "atrás": se vacía la pila de pantallas y se abre el inicio de sesión.
  useEffect(() => {
    if (cargando || usuario) return;
    const enPestanaPrivada = primero === '(tabs)' && PESTANAS_PRIVADAS.includes(segundo);
    if (!enPestanaPrivada && !PANTALLAS_PRIVADAS.includes(primero)) return;

    if (enPestanaPrivada) router.navigate('/');
    else if (router.canDismiss()) router.dismissAll();
    router.push('/login');
  }, [cargando, usuario, primero, segundo, router]);

  return (
    <>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colores.header },
          headerTintColor: colores.headerText,
          // El fondo se mantiene en la paleta clara para las pantallas que todavía usan
          // colores fijos; las pantallas de cuenta, perfil, preferencias e historial pintan el suyo.
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="cuenta" options={{ title: 'Tu cuenta' }} />
        <Stack.Screen name="terminos" options={{ title: 'Términos y privacidad' }} />
        <Stack.Screen name="viajar" options={{ title: 'Subir a una micro' }} />
        <Stack.Screen name="login" options={{ title: 'Iniciar sesión' }} />
        <Stack.Screen name="google" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="registro" options={{ title: 'Crear cuenta' }} />
        <Stack.Screen name="verificar" options={{ title: 'Verificar cuenta' }} />
        <Stack.Screen name="recuperar" options={{ title: 'Recuperar contraseña' }} />
        <Stack.Screen name="cambiar-password" options={{ title: 'Cambiar contraseña' }} />
        <Stack.Screen name="dos-factores" options={{ title: 'Verificación en dos pasos' }} />
        <Stack.Screen name="perfil" options={{ title: 'Mi perfil' }} />
        <Stack.Screen name="perfil-correo" options={{ title: 'Cambiar correo' }} />
        <Stack.Screen name="preferencias" options={{ title: 'Preferencias' }} />
        <Stack.Screen name="historial/index" options={{ title: 'Historial personal' }} />
        <Stack.Screen name="historial/[id]" options={{ title: 'Detalle del viaje' }} />
        <Stack.Screen name="notificaciones/index" options={{ title: 'Notificaciones' }} />
        <Stack.Screen name="notificaciones/[id]" options={{ title: 'Detalle del aviso' }} />
        <Stack.Screen name="avisos/[id]" options={{ title: 'Detalle del aviso' }} />
        <Stack.Screen name="admin/avisos/[id]" options={{ title: 'Detalle del aviso' }} />
        {/* Pantallas con mapa: sin barra superior, con botón flotante para volver. */}
        <Stack.Screen name="linea/[id]" options={{ title: 'Línea', headerShown: false }} />
        <Stack.Screen name="paradero/[id]" options={{ title: 'Paradero', headerShown: false }} />
        <Stack.Screen name="turno/[id]" options={{ title: 'Turno' }} />
        <Stack.Screen name="turno/formulario" options={{ title: 'Turno' }} />
        <Stack.Screen name="vehiculo/[id]" options={{ title: 'Vehículo' }} />
        <Stack.Screen name="admin/linea/[id]" options={{ title: 'Línea' }} />
        <Stack.Screen name="admin/recorrido/[id]" options={{ title: 'Recorrido' }} />
        <Stack.Screen name="admin/paradero/[id]" options={{ title: 'Paradero' }} />
        <Stack.Screen name="admin/conductor/[id]" options={{ title: 'Conductor' }} />
        <Stack.Screen name="admin/red-antofagasta" options={{ title: 'Red real de Antofagasta' }} />
        <Stack.Screen name="viaje/[id]" options={{ title: 'Viaje' }} />
        <Stack.Screen name="conductor/turno/[id]" options={{ title: 'Turno' }} />
        <Stack.Screen name="conductor/viaje/[id]" options={{ title: 'Viaje' }} />
      </Stack>
      {/* VEH-02: aviso de parada para el conductor, sobre cualquier pantalla. */}
      <AvisoParada />
    </>
  );
}

export default function RootLayout() {
  return (
    <UsuarioProvider>
      <PreferenciasProvider>
        <GpsConductorProvider>
          <AlertasParadaProvider>
            <AvisosConductorProvider>
              <AvisosAdministradorProvider>
                <StatusBar style="light" />
                <Navegacion />
              </AvisosAdministradorProvider>
            </AvisosConductorProvider>
          </AlertasParadaProvider>
        </GpsConductorProvider>
      </PreferenciasProvider>
    </UsuarioProvider>
  );
}
