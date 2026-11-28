import { useRef, useState } from 'react';
import { useAuthSession } from '@/features/auth/AuthSession';
import { finishPasswordReset, requestPasswordReset, verifyRecoveryCode } from '@/backend/auth/auth.service';
import { createTemporaryAuthClient } from '@/backend/supabase';

const validEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

export function useLoginForm() {
  const { signIn } = useAuthSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');

  const [remember, setRemember] = useState(true);
  const busy = useRef(false);
  const recovery = useRef<{
    email: string;
    client: ReturnType<typeof createTemporaryAuthClient>;
    step: 'code' | 'password';
  } | null>(null);

  async function run(action: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    try {
      if (!validEmail(email)) throw new Error('Enter a valid email address.');
      await action();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Request failed. Please try again.');
    } finally {
      busy.current = false;
    }
  }

  async function submit() {
    if (recovery.current?.email === email.trim()) return resetPassword();
    return run(async () => {
      if (!password) throw new Error('Enter your password.');
      await signIn(email, password, remember);
    });
  }

  function resetPassword() {
    return run(async () => {
      const address = email.trim();
      const flow = recovery.current;
      if (!flow || flow.email !== address) {
        const client = createTemporaryAuthClient();
        await requestPasswordReset(client, address);
        recovery.current = { client, email: address, step: 'code' };
        setPassword('');
        setMessage('If this address has an account, a code will arrive by email. Enter it in Password and tap Forgot password again.');
      } else if (flow.step === 'code') {
        await verifyRecoveryCode(flow.client, address, password);
        flow.step = 'password';
        setPassword('');
        setMessage('Enter your new password and tap Forgot password again to save it.');
      } else {
        if (!password) throw new Error('Enter a new password.');
        await finishPasswordReset(flow.client, password);
        recovery.current = null;
        setPassword('');
        setMessage('Password updated. Sign in with your new password.');
      }
    });
  }

  function changeEmail(value: string) {
    recovery.current = null;
    setEmail(value);
    setMessage('');
  }

  function changePassword(value: string) {
    setPassword(value);
    if (!recovery.current) setMessage('');
  }

  return { email, password, remember, setRemember, message, changeEmail, changePassword, submit, resetPassword };
}

