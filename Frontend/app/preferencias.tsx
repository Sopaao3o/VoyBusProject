import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import type { ActualizarPreferenciasBody, Idioma, Tema } from '../src/api/tipos';
import { CajaError, Cargando, ErrorMensaje } from '../src/components/Estados';
import { Boton } from '../src/components/Formulario';
import {
  FilaInterruptor,
  OpcionSeleccionable,
  Seccion,
} from '../src/components/preferencias/Controles';
import { usePreferencias } from '../src/session/PreferenciasContext';
import { useUsuario } from '../src/session/UsuarioContext';
import { fechaHora } from '../src/utils/fechas';

type EstadoPermiso = 'concedido' | 'denegado' | 'no_solicitado' | 'no_disponible';

// ACC-06: preferencias personales de la cuenta. Los cambios se guardan al instante y el tema se
// aplica en toda la app; las opciones salen del catálogo del backend para no ofrecer valores que
// la app no soporta.
export default function PreferenciasScreen() {
  const { usuario } = useUsuario();
  const {
    preferencias,
    opciones,
    cargando,
    guardando,
    error,
    colores,
    temaEfectivo,
    recargar,
    cambiar,
    restablecer,
  } = usePreferencias();

  const [permiso, setPermiso] = useState<EstadoPermiso>('no_solicitado');
  const [solicitandoPermiso, setSolicitandoPermiso] = useState(false);
  const [errorLocal, setErrorLocal] = useState<string | null>(null);

  const revisarPermiso = useCallback(async () => {
    if (Platform.OS === 'web') {
      setPermiso('no_disponible');
      return;
    }
    try {
      const Notifications = await import('expo-notifications');
      const { status } = await Notifications.getPermissionsAsync();
      setPermiso(
        status === 'granted' ? 'concedido' : status === 'denied' ? 'denegado' : 'no_solicitado',
      );
    } catch {
      setPermiso('no_disponible');
    }
  }, []);

  useEffect(() => {
    let vigente = true;
    const revisar = async () => {
      // Comprueba el permiso fuera del cuerpo síncrono del efecto.
      await Promise.resolve();
      if (vigente) await revisarPermiso();
    };
    void revisar();

    // Al volver de los ajustes del teléfono se revisa de nuevo el permiso.
    const suscripcion = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') void revisarPermiso();
    });

    return () => {
      vigente = false;
      suscripcion.remove();
    };
  }, [revisarPermiso]);

  async function pedirPermiso() {
    setSolicitandoPermiso(true);
    setErrorLocal(null);
    try {
      const Notifications = await import('expo-notifications');
      const { status } = await Notifications.requestPermissionsAsync();
      setPermiso(status === 'granted' ? 'concedido' : 'denegado');
    } catch {
      setPermiso('no_disponible');
      setErrorLocal('No se pudo pedir el permiso de notificaciones en este teléfono.');
    } finally {
      setSolicitandoPermiso(false);
    }
  }

  async function abrirAjustes() {
    setErrorLocal(null);
    try {
      await Linking.openSettings();
    } catch {
      setErrorLocal('No se pudieron abrir los ajustes del teléfono.');
    }
  }

  async function guardar(cambios: ActualizarPreferenciasBody, nombre: string) {
    const guardado = await cambiar(cambios);
    if (!guardado) {
      Alert.alert('No se pudo guardar', `No se pudo guardar ${nombre}. Revisa tu conexión.`);
    }
  }

  function confirmarRestablecer() {
    Alert.alert(
      'Restablecer preferencias',
      'Se volverá al idioma español, tema automático, avisos necesarios activos y actividad no compartida. ¿Quieres continuar?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Restablecer',
          style: 'destructive',
          onPress: async () => {
            const listo = await restablecer();
            if (listo) {
              Alert.alert(
                'Preferencias restablecidas',
                'Se aplicaron los valores por defecto de VoyBus.',
              );
            } else {
              Alert.alert('No se pudo restablecer', 'Revisa tu conexión e inténtalo de nuevo.');
            }
          },
        },
      ],
    );
  }

  if (!usuario) {
    return <ErrorMensaje mensaje="Inicia sesión para configurar tus preferencias." />;
  }
  if (usuario.tipo_acceso === 'invitado') {
    return (
      <ErrorMensaje mensaje="Crea una cuenta para conservar tus preferencias. La cuenta de invitado es temporal." />
    );
  }
  if (cargando && !opciones) return <Cargando />;
  if (!opciones) {
    return (
      <ErrorMensaje
        mensaje={error ?? 'No se pudieron cargar tus preferencias.'}
        onReintentar={() => void recargar()}
      />
    );
  }

  const elegirIdioma = (valor: Idioma) =>
    valor === preferencias.idioma ? undefined : void guardar({ idioma: valor }, 'el idioma');

  const elegirTema = (valor: Tema) =>
    valor === preferencias.tema ? undefined : void guardar({ tema: valor }, 'el tema');

  return (
    <ScrollView
      style={{ backgroundColor: colores.background }}
      contentContainerStyle={styles.contenido}
    >
      <View
        style={[styles.intro, { backgroundColor: colores.surfaceAlt, borderColor: colores.border }]}
      >
        <Ionicons name="options-outline" size={22} color={colores.primary} />
        <Text style={[styles.introTexto, { color: colores.text }]}>
          Elige cómo se ve y se comporta VoyBus. Los cambios se guardan en tu cuenta y se aplican al
          instante.
        </Text>
      </View>

      {guardando && (
        <View style={styles.guardando}>
          <ActivityIndicator size="small" color={colores.primary} />
          <Text style={[styles.guardandoTexto, { color: colores.textMuted }]}>Guardando…</Text>
        </View>
      )}

      <CajaError mensaje={error ?? errorLocal} />

      <Seccion titulo="Idioma" descripcion="Elige el idioma que prefieres para la app.">
        {opciones.idiomas.map((idioma) => (
          <OpcionSeleccionable
            key={idioma.valor}
            titulo={idioma.nombre}
            seleccionada={preferencias.idioma === idioma.valor}
            onPress={() => elegirIdioma(idioma.valor)}
          />
        ))}
      </Seccion>

      <Seccion
        titulo="Tema"
        descripcion="Elige los colores de la app. El cambio se ve de inmediato."
      >
        {opciones.temas.map((tema) => (
          <OpcionSeleccionable
            key={tema.valor}
            titulo={tema.nombre}
            descripcion={tema.descripcion}
            seleccionada={preferencias.tema === tema.valor}
            onPress={() => elegirTema(tema.valor)}
          />
        ))}
        <Text style={[styles.nota, { color: colores.textMuted }]}>
          Tema en uso: {temaEfectivo === 'oscuro' ? 'oscuro' : 'claro'}.
        </Text>
      </Seccion>

      <Seccion
        titulo="Notificaciones"
        descripcion="Elige qué avisos quieres recibir. Los avisos del viaje vienen activados para que no te pierdas tu parada."
      >
        {permiso !== 'concedido' && (
          <View
            style={[
              styles.avisoPermiso,
              { backgroundColor: colores.warningBg, borderColor: colores.warning },
            ]}
          >
            <Ionicons
              name={permiso === 'denegado' ? 'notifications-off-outline' : 'notifications-outline'}
              size={22}
              color={colores.warning}
            />
            <View style={styles.avisoTextos}>
              <Text style={[styles.avisoTitulo, { color: colores.warning }]}>
                {permiso === 'denegado'
                  ? 'El teléfono bloquea las notificaciones'
                  : permiso === 'no_disponible'
                    ? 'No se puede comprobar el permiso'
                    : 'Permite las notificaciones'}
              </Text>
              <Text style={[styles.avisoTexto, { color: colores.text }]}>
                {permiso === 'denegado'
                  ? 'Abre los ajustes del teléfono, entra en Aplicaciones → VoyBus → Notificaciones y actívalas.'
                  : permiso === 'no_disponible'
                    ? 'Si no recibes avisos, revisa el permiso de notificaciones de VoyBus en los ajustes del teléfono.'
                    : 'Para recibir los avisos que elijas, permite que VoyBus te envíe notificaciones.'}
              </Text>
              {permiso === 'denegado' && (
                <Boton
                  titulo="Abrir ajustes del teléfono"
                  variante="secundario"
                  onPress={() => void abrirAjustes()}
                />
              )}
              {permiso === 'no_solicitado' && (
                <Boton
                  titulo={solicitandoPermiso ? 'Pidiendo permiso…' : 'Permitir notificaciones'}
                  variante="secundario"
                  onPress={() => void pedirPermiso()}
                  deshabilitado={solicitandoPermiso}
                />
              )}
            </View>
          </View>
        )}

        {opciones.notificaciones.map((notificacion) => (
          <FilaInterruptor
            key={notificacion.tipo}
            titulo={notificacion.nombre}
            descripcion={notificacion.descripcion}
            valor={preferencias.notificaciones[notificacion.tipo]}
            onCambio={(valor) =>
              void guardar(
                { notificaciones: { [notificacion.tipo]: valor } },
                `el aviso «${notificacion.nombre}»`,
              )
            }
          />
        ))}
      </Seccion>

      <Seccion
        titulo="Privacidad"
        descripcion="Tú decides qué información compartes. Por defecto, tu actividad no se muestra."
      >
        {opciones.privacidad.map((privacidad) => (
          <FilaInterruptor
            key={privacidad.clave}
            titulo={privacidad.nombre}
            descripcion={privacidad.descripcion}
            valor={preferencias.privacidad[privacidad.clave]}
            onCambio={(valor) =>
              void guardar(
                { privacidad: { [privacidad.clave]: valor } },
                `la opción «${privacidad.nombre}»`,
              )
            }
          />
        ))}
      </Seccion>

      <View style={[styles.pie, { borderTopColor: colores.border }]}>
        {preferencias.actualizado_en && (
          <Text style={[styles.pieTexto, { color: colores.textMuted }]}>
            Última actualización: {fechaHora(preferencias.actualizado_en)}
          </Text>
        )}
        <Boton
          titulo="Restablecer preferencias"
          variante="secundario"
          onPress={confirmarRestablecer}
          deshabilitado={guardando}
        />
        <Text style={[styles.pieTexto, { color: colores.textMuted }]}>
          Al restablecer se aplican los valores seguros: idioma español, tema automático y actividad
          privada.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  contenido: { padding: 16, gap: 18, paddingBottom: 40 },
  intro: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  introTexto: { flex: 1, fontSize: 14, lineHeight: 20 },
  guardando: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  guardandoTexto: { fontSize: 13 },
  nota: { fontSize: 13, fontStyle: 'italic' },
  avisoPermiso: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  avisoTextos: { flex: 1, gap: 6 },
  avisoTitulo: { fontSize: 14, fontWeight: '700' },
  avisoTexto: { fontSize: 13, lineHeight: 18 },
  pie: { borderTopWidth: 1, paddingTop: 16, gap: 10 },
  pieTexto: { fontSize: 12, lineHeight: 17 },
});
