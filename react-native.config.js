// These arrive only as transitive peers (expo-router's drawer). The app never imports them, and their
// generated C++ paths exceed the Windows path limit in local Android builds, so skip native linking.
const unlinked = { platforms: { android: null, ios: null } };

module.exports = {
  dependencies: {
    'react-native-gesture-handler': unlinked,
    'react-native-reanimated': unlinked,
    'react-native-worklets': unlinked,
  },
};
