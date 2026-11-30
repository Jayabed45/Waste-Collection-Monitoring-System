import { Stack } from 'expo-router';
import { Observe, ObserveRoot, useObserve } from 'expo-observe';
import { AuthSessionProvider, useAuthSession } from '@/features/auth/AuthSession';
import { useCallback, useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { StartupScreen } from '@/features/startup/StartupScreen';

Observe.configure({});

function RootLayout() {
  return <AuthSessionProvider><AppNavigator /></AuthSessionProvider>;
}

function AppNavigator() {
  const { ready, role } = useAuthSession();
  const { markInteractive } = useObserve();
  const reducedMotion = useReducedMotion();
  const [loading, setLoading] = useState(true);
  const finish = useCallback(() => setLoading(false), []);
  useEffect(() => {
    if (ready && !loading) markInteractive();
  }, [loading, markInteractive, ready]);
  if (loading || !ready) return <StartupScreen onFinish={finish} />;
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!role}>
        <Stack.Screen name="index" />
        <Stack.Screen name="register" options={{ animation: reducedMotion ? 'none' : 'slide_from_right' }} />
      </Stack.Protected>
      <Stack.Protected guard={role === 'admin'}><Stack.Screen name="admin" /></Stack.Protected>
      <Stack.Protected guard={role === 'collector'}><Stack.Screen name="collector" /></Stack.Protected>
      <Stack.Protected guard={role === 'resident'}><Stack.Screen name="resident" /></Stack.Protected>
    </Stack>
  );
}

export default ObserveRoot.wrap(RootLayout);
