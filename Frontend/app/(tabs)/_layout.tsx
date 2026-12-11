import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';

import { useAvisosConductor } from '../../src/session/AvisosConductor';
import { usePreferencias } from '../../src/session/PreferenciasContext';
import { useUsuario } from '../../src/session/UsuarioContext';

// El mapa es la pantalla principal. Pasajeros, invitados y personas sin sesión solo ven el mapa
// (sin barra de pestañas); el administrador y el conductor tienen además sus pestañas de trabajo.
export default function TabsLayout() {
  const { usuario } = useUsuario();
  const { colores } = usePreferencias();
  const { noLeidas } = useAvisosConductor();
  const esAdmin = usuario?.rol === 'administrador';
  const esConductor = usuario?.rol === 'conductor';
  const conPestanas = esAdmin || esConductor;

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colores.header },
        headerTintColor: colores.headerText,
        tabBarActiveTintColor: colores.primary,
        tabBarInactiveTintColor: colores.textMuted,
        tabBarStyle: conPestanas
          ? { backgroundColor: colores.surface, borderTopColor: colores.border }
          : { display: 'none' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          // ADM-04: para el administrador, el mapa es el monitoreo de la operación.
          title: esAdmin ? 'Monitoreo' : 'Mapa',
          headerShown: false,
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name={esAdmin ? 'pulse-outline' : 'map-outline'}
              color={color as string}
              size={size}
            />
          ),
        }}
      />
      {/* ADM-03: solo el administrador ve esta pestaña (href: null la oculta). */}
      <Tabs.Screen
        name="turnos"
        options={{
          title: 'Turnos',
          href: esAdmin ? undefined : null,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="calendar-outline" color={color as string} size={size} />
          ),
        }}
      />
      {/* ADM-01: gestión de líneas, recorridos y paraderos, solo para el administrador. */}
      <Tabs.Screen
        name="red"
        options={{
          title: 'Red',
          href: esAdmin ? undefined : null,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="git-network-outline" color={color as string} size={size} />
          ),
        }}
      />
      {/* ADM-02/VEH-03: conductores, vehículos e incidencias, solo para el administrador. */}
      <Tabs.Screen
        name="flota"
        options={{
          title: 'Flota',
          href: esAdmin ? undefined : null,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="construct-outline" color={color as string} size={size} />
          ),
        }}
      />
      {/* VEH-03: solo el conductor ve esta pestaña. */}
      <Tabs.Screen
        name="mis-turnos"
        options={{
          title: 'Mis turnos',
          href: esConductor ? undefined : null,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="clipboard-outline" color={color as string} size={size} />
          ),
        }}
      />
      {/* NTF-02: avisos del conductor, con la cantidad de avisos sin leer como insignia. */}
      <Tabs.Screen
        name="avisos"
        options={{
          title: 'Avisos',
          href: esConductor ? undefined : null,
          tabBarBadge: esConductor && noLeidas > 0 ? noLeidas : undefined,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="notifications-outline" color={color as string} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
