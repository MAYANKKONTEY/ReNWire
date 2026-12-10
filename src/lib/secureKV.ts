/**
 * Small-secret storage. Native: Keychain / Android Keystore via expo-secure-store,
 * "this device only" (excluded from iCloud/Google backups — a stolen backup can't
 * unlock data). Web: localStorage — NOT hardware protected; documented in README.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export const isHardwareBacked = Platform.OS !== 'web';

const OPTS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

const WEB_PREFIX = 'renwire.secure.';

export async function secureGet(key: string): Promise<string | null> {
  if (!isHardwareBacked) return AsyncStorage.getItem(WEB_PREFIX + key);
  return SecureStore.getItemAsync(key, OPTS);
}

export async function secureSet(key: string, value: string): Promise<void> {
  if (!isHardwareBacked) return AsyncStorage.setItem(WEB_PREFIX + key, value);
  return SecureStore.setItemAsync(key, value, OPTS);
}

export async function secureDelete(key: string): Promise<void> {
  if (!isHardwareBacked) return AsyncStorage.removeItem(WEB_PREFIX + key);
  return SecureStore.deleteItemAsync(key, OPTS);
}
