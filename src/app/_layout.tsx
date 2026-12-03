import { Stack } from 'expo-router';
import { AuthSessionProvider, useAuthSession } from '@/features/auth/AuthSession';
import { RolePushRegistration } from '@/features/notifications/RolePushRegistration';
import { useCallback, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { StartupScreen } from '@/features/startup/StartupScreen';

function RootLayout() {
  return <AuthSessionProvider><RolePushRegistration /><AppNavigator /></AuthSessionProvider>;
}

function AppNavigator() {
  const { ready, role } = useAuthSession();
  const reducedMotion = useReducedMotion();
  const [loading, setLoading] = useState(true);
  const finish = useCallback(() => setLoading(false), []);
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

export default RootLayout;
