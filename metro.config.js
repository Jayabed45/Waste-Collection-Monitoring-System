const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

// Keep Windows development sessions out of the shared, locked Temp cache.
if (process.platform === 'win32') {
  process.env.EXPO_METRO_CACHE_OUTPUT_DIR ??= path.join(__dirname, '.expo', 'metro-cache');
}

module.exports = getDefaultConfig(__dirname);
