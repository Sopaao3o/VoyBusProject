import { Platform } from 'react-native';

// Dirección del backend. Se define en Frontend/.env (EXPO_PUBLIC_API_URL).
// Celular con Expo Go: la IP de tu PC en la red Wi-Fi. Emulador de Android: http://10.0.2.2:3000
// En la versión web (navegador del mismo PC) se usa el mismo equipo que sirve la página, en el
// puerto 3000: así funciona aunque cambie la IP de la red (Wi-Fi de la U, datos del celular…).
const URL_ENV = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000').replace(/\/$/, '');

export const API_URL =
  Platform.OS === 'web' && typeof window !== 'undefined'
    ? `${window.location.protocol}//${window.location.hostname}:3000`
    : URL_ENV;
