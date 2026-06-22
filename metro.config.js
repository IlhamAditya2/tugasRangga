const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

config.resolver.resolveRequest = (context, moduleName, platform) => {
  // Hanya redirect di iOS & Android, biarkan web pakai default
  if (moduleName === '@firebase/auth' && platform !== 'web') {
    return {
      type: 'sourceFile',
      filePath: path.resolve(
        __dirname,
        'node_modules/firebase/node_modules/@firebase/auth/dist/esm2017/index.js'
      ),
    };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;