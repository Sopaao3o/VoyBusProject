// Dónde se guarda la sesión en el equipo. En el celular, el almacenamiento seguro del sistema
// (expo-secure-store). En la versión web no existe: se usa el localStorage del navegador, para
// que la sesión no se pierda al recargar la página (la web es solo para probar).
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const enWeb = Platform.OS === 'web';

export async function leer(clave: string): Promise<string | null> {
  if (!enWeb) return SecureStore.getItemAsync(clave);
  try {
    return globalThis.localStorage?.getItem(clave) ?? null;
  } catch {
    return null;
  }
}

export async function escribir(clave: string, valor: string): Promise<void> {
  if (!enWeb) return SecureStore.setItemAsync(clave, valor);
  try {
    globalThis.localStorage?.setItem(clave, valor);
  } catch {
    // Navegador sin almacenamiento (modo privado): la sesión dura hasta recargar.
  }
}

export async function borrar(clave: string): Promise<void> {
  if (!enWeb) return SecureStore.deleteItemAsync(clave);
  try {
    globalThis.localStorage?.removeItem(clave);
  } catch {
    // Nada que borrar.
  }
}
