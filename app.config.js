module.exports = ({ config }) => {
  const plugins = (config.plugins ?? []).filter(plugin => {
    const pluginName = Array.isArray(plugin) ? plugin[0] : plugin;
    return pluginName !== 'react-native-maps' && pluginName !== '@maplibre/maplibre-react-native';
  });

  return {
    ...config,
    plugins: [...plugins, '@maplibre/maplibre-react-native'],
  };
};
