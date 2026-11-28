import { useRef, useState } from 'react';
import { registerResident, type Role } from '@/backend/auth/auth.service';
import { createTemporaryAuthClient } from '@/backend/supabase';

const initial = { name: '', email: '', password: '', confirmation: '' };
export function useRegistration() {
  const [fields, setFields] = useState(initial);
  const [role, setRole] = useState<Role>('resident');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);
  const submitting = useRef(false);

  function change(field: keyof typeof initial, value: string) {
    setFields(previous => ({ ...previous, [field]: value }));
    setError('');
  }

  async function submit() {
    if (submitting.current || complete) return;
    const { name, email, password, confirmation } = fields;
    if (!name.trim()) return setError('Enter your full name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Enter a valid email address.');
    if (!password) return setError('Choose a password.');
    if (password !== confirmation) return setError('Your passwords do not match.');
    submitting.current = true;
    setBusy(true);
    try {
      await registerResident(createTemporaryAuthClient(), email, password, name, role);
      setFields(previous => ({ ...previous, password: '', confirmation: '' }));
      setComplete(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not register. Please try again.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return { fields, role, setRole, error, busy, complete, change, submit };
}
