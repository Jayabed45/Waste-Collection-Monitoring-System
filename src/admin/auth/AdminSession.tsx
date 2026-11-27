import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import { mockAdmin } from '../data/mockAdmin';

const sessionKey = 'mock-admin.session.v1';

const Session = createContext<{
  ready: boolean;
  signedIn: boolean;
  signOut: () => Promise<void>;
  signIn: (email: string, password: string, remember: boolean) => Promise<boolean>;
} | null>(null);

export function AdminSessionProvider({ children }: PropsWithChildren) {
  const [signedIn, setSignedIn] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let current = true;
    AsyncStorage.getItem(sessionKey)
      .then(value => { if (current) setSignedIn(value === 'admin'); })
      .catch(() => { /* A missing or inaccessible session requires login. */ })
      .finally(() => { if (current) setReady(true); });
    return () => { current = false; };
  }, []);

  async function signIn(email: string, password: string, remember: boolean) {
    if (email.trim().toLowerCase() !== mockAdmin.email || password !== mockAdmin.password) return false;
    if (remember) await AsyncStorage.setItem(sessionKey, 'admin');
    else await AsyncStorage.removeItem(sessionKey);
    setSignedIn(true);
    return true;
  }
  async function signOut() {
    await AsyncStorage.removeItem(sessionKey);
    setSignedIn(false);
  }
  return <Session.Provider value={{ ready, signedIn, signIn, signOut }}>{children}</Session.Provider>;
}

export function useAdminSession() {
  const session = useContext(Session);
  if (!session) throw new Error('Missing admin session provider');
  return session;
}
