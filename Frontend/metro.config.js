// Configuración de Metro (el empaquetador de Expo).
// react-native-maps no funciona en la versión web: ahí se reemplaza por src/web/mapas-web.tsx,
// que muestra un aviso en lugar del mapa. En Android e iOS se usa el mapa real.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const resolverOriginal = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && moduleName === 'react-native-maps') {
    return { type: 'sourceFile', filePath: path.join(__dirname, 'src/web/mapas-web.tsx') };
  }
  return (resolverOriginal ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
