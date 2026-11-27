import { Stack } from 'expo-router';
import { AdminSessionProvider, useAdminSession } from '@/admin/auth/AdminSession';
import { useCallback, useState } from 'react';

import { StartupScreen } from '@/features/startup/StartupScreen';

export default function RootLayout() {
  return <AdminSessionProvider><AppNavigator /></AdminSessionProvider>;
}

function AppNavigator() {
  const { ready, signedIn } = useAdminSession();
  const [loading, setLoading] = useState(true);
  const finish = useCallback(() => setLoading(false), []);
  if (loading || !ready) return <StartupScreen onFinish={finish} />;
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!signedIn}><Stack.Screen name="index" /></Stack.Protected>
      <Stack.Protected guard={signedIn}><Stack.Screen name="admin" /></Stack.Protected>
    </Stack>
  );
}
