import * as SecureStore from 'expo-secure-store';

import type { SecureKeyValueStore } from './tokenVault';

// Keychain items stay on this device and are readable only while it is unlocked. Uploads read the token
// before starting, so a background transfer that continues while locked already carries its header.
const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export const secureKeyValueStore: SecureKeyValueStore = {
  getItem: (key) => SecureStore.getItemAsync(key, options),
  setItem: (key, value) => SecureStore.setItemAsync(key, value, options),
  deleteItem: (key) => SecureStore.deleteItemAsync(key, options),
};
