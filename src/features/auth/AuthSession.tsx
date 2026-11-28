import { createContext, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { AppState, Platform } from 'react-native';

import { stopBackgroundTracking } from '@/collector/data/backgroundTracking';
import { getProfile, login, logout, type Profile, type Role } from '@/backend/auth/auth.service';
import { rememberSession, supabase } from '@/backend/supabase';

type AuthContextValue = {
  ready: boolean;
  signedIn: boolean;
  role: Role | null;
  profile: Profile | null;
  signOut: () => Promise<void>;
  signIn: (email: string, password: string, remember: boolean) => Promise<Profile>;
  refreshProfile: () => Promise<void>;
};

const AuthSessionContext = createContext<AuthContextValue | null>(null);

export function AuthSessionProvider({ children }: PropsWithChildren) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ready, setReady] = useState(!supabase);
  const generationRef = useRef({ count: 0 });

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    const generation = generationRef.current;
    let pending: ReturnType<typeof setTimeout>;

    // Leave the auth callback before querying PostgREST, which also needs the auth lock.
    function check(userId?: string) {
      const revision = ++generation.count;
      clearTimeout(pending);
      if (!userId) {
        setProfile(null);
        setReady(true);
        return;
      }
      pending = setTimeout(async () => {
        let activeProfile: Profile | null = null;
        try {
          const next = await getProfile(client!, userId);
          if (next.status === 'active') activeProfile = next;
        } catch {
          // Fail closed when the profile cannot be verified.
        }
        if (generation.count === revision) {
          setProfile(activeProfile);
          setReady(true);
        }
      }, 0);
    }

    const { data } = client.auth.onAuthStateChange((_event, session) => check(session?.user.id));

    function refresh(state: string | null | undefined) {
      if (state === 'active') {
        void client!.auth.startAutoRefresh();
        const revision = generation.count;
        void client!.auth.getSession().then(({ data: sessionData }) => {
          if (generation.count === revision) check(sessionData.session?.user.id);
        });
      } else {
        void client!.auth.stopAutoRefresh();
      }
    }

    const listener = Platform.OS === 'web' ? null : AppState.addEventListener('change', refresh);
    if (Platform.OS !== 'web') refresh(AppState.currentState);

    return () => {
      generation.count++;
      clearTimeout(pending);
      data.subscription.unsubscribe();
      listener?.remove();
      if (Platform.OS !== 'web') void client.auth.stopAutoRefresh();
    };
  }, []);

  async function signIn(email: string, password: string, remember: boolean) {
    if (!supabase) throw new Error('Supabase connection settings are missing.');
    rememberSession(remember);
    const verifiedProfile = await login(supabase, email, password);
    generationRef.current.count++;
    setProfile(verifiedProfile);
    setReady(true);
    return verifiedProfile;
  }

  async function refreshProfile() {
    if (!supabase || !profile) return;
    const updated = await getProfile(supabase, profile.id);
    if (updated.status === 'active') setProfile(updated);
  }

  async function signOut() {
    await stopBackgroundTracking();
    if (supabase) await logout(supabase);
    generationRef.current.count++;
    setProfile(null);
  }

  return (
    <AuthSessionContext.Provider
      value={{
        ready,
        signedIn: profile !== null,
        role: profile?.role ?? null,
        profile,
        signIn,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthSessionContext.Provider>
  );
}

export function useAuthSession() {
  const session = useContext(AuthSessionContext);
  if (!session) throw new Error('Missing auth session provider');
  return session;
}
