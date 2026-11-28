import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import type { Database } from './database.types';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export function createTemporaryAuthClient() {
  if (!url || !key) throw new Error('Supabase connection settings are missing.');
  return createClient<Database>(url, key, { auth: {
    storageKey: 'waste-auth-temporary-' + Math.random().toString(36).slice(2),
    persistSession: false, detectSessionInUrl: false, autoRefreshToken: false,
  } });
}
const memory = new Map<string, string>();
let persistent = true;

export function rememberSession(remember: boolean) {
  persistent = remember;
}

// Server rendering must not access browser storage or retain a user's session.
const server = Platform.OS === 'web' && typeof window === 'undefined';
export const supabase = url && key ? createClient<Database>(url, key, {
  auth: {
    persistSession: !server,
    detectSessionInUrl: false,
    autoRefreshToken: !server,
    storage: {
      getItem: async name => memory.get(name) ?? (persistent ? await AsyncStorage.getItem(name) : null),
      setItem: async (name, value) => {
        if (persistent) {
          await AsyncStorage.setItem(name, value);
          memory.delete(name);
        } else {
          await AsyncStorage.removeItem(name);
          memory.set(name, value);
        }
      },
      removeItem: async name => {
        memory.delete(name);
        await AsyncStorage.removeItem(name);
      },
    },
  },
}) : null;
