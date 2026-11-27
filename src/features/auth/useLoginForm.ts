import { useState } from 'react';
import { useAdminSession } from '@/admin/auth/AdminSession';

export function useLoginForm() {
  const { signIn } = useAdminSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');

  const [remember, setRemember] = useState(true);

  async function submit() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setMessage('Enter a valid email address.');
    } else if (!password) {
      setMessage('Enter your password.');
    } else {
      try {
        if (!await signIn(email, password, remember)) setMessage('Incorrect email or password.');
      } catch {
        setMessage('Could not save your session. Please try again.');
      }
    }
  }

  function changeEmail(value: string) {
    setEmail(value);
    setMessage('');
  }

  function changePassword(value: string) {
    setPassword(value);
    setMessage('');
  }

  return { email, password, remember, setRemember, message, setMessage, changeEmail, changePassword, submit };
}

