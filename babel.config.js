const path = require('node:path');

// Resolve babel-preset-expo from expo's nested node_modules without adding a
// redundant top-level dependency (npm does not hoist it to root node_modules).
const expoPreset = require.resolve('babel-preset-expo', {
  paths: [__dirname, path.dirname(require.resolve('expo/package.json'))],
});

module.exports = function (api) {
  api.cache(true);
  return {
    presets: [expoPreset],
    // Do NOT add 'react-native-worklets/plugin' manually here.
    // babel-preset-expo@55.0.25 automatically injects require('react-native-worklets/plugin')
    // when react-native-worklets is installed (see node_modules/expo/node_modules/babel-preset-expo lines 315-320).
    // Adding it manually would duplicate the worklets Babel transform.
  };
};
