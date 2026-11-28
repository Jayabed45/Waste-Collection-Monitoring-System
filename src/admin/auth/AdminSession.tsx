import { AuthSessionProvider, useAuthSession } from '@/features/auth/AuthSession';

export const AdminSessionProvider = AuthSessionProvider;

export function useAdminSession() {
  const { ready, role, signIn, signOut } = useAuthSession();
  return {
    ready,
    signedIn: role === 'admin',
    signOut,
    signIn: async (email: string, password: string, remember: boolean) => {
      await signIn(email, password, remember);
      return true;
    },
  };
}
