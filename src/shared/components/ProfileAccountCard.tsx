import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { updateProfileDetails } from '@/backend/services/portal.service';
import { supabase } from '@/backend/supabase';
import { useAuthSession } from '@/features/auth/AuthSession';
import { Card } from './Card';
import { StatusBadge } from './StatusBadge';
import { SummaryRow } from './SummaryRow';
import { styles as s } from '../styles/portal.styles';

export function ProfileAccountCard({ title }: { title: string }) {
  const { profile, refreshProfile } = useAuthSession();
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone_number ?? '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  async function saveProfile() {
    if (!supabase || !profile) return;
    setSaving(true);
    setFeedback(null);
    try {
      await updateProfileDetails(supabase, profile.id, { fullName, phoneNumber: phone });
      await refreshProfile();
      setFeedback({ text: 'Profile updated.', isError: false });
    } catch (error) {
      setFeedback({
        text: error instanceof Error ? error.message : 'Could not save profile changes.',
        isError: true,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title={title}>
      <SummaryRow label="Role" value={profile?.role ?? '—'} />
      <View style={s.line}>
        <Text style={s.label}>Account status</Text>
        <StatusBadge status={profile?.status ?? 'active'} />
      </View>

      <Text style={s.fieldLabel}>Full name</Text>
      <TextInput
        accessibilityLabel="Full name"
        editable={!saving}
        value={fullName}
        onChangeText={value => {
          setFullName(value);
          if (feedback) setFeedback(null);
        }}
        style={s.textInput}
      />

      <Text style={s.fieldLabel}>Phone number</Text>
      <TextInput
        accessibilityLabel="Phone number"
        editable={!saving}
        keyboardType="phone-pad"
        placeholder="Add contact number"
        placeholderTextColor="#616561"
        value={phone}
        onChangeText={value => {
          setPhone(value);
          if (feedback) setFeedback(null);
        }}
        style={s.textInput}
      />

      {feedback ? (
        <Text accessibilityRole="alert" style={feedback.isError ? s.errorText : s.successText}>
          {feedback.text}
        </Text>
      ) : null}

      <Pressable
        accessibilityRole="button"
        disabled={saving}
        onPress={saveProfile}
        style={({ pressed }) => [s.primaryButton, (pressed || saving) && s.buttonPressed]}
      >
        <Text style={s.primaryButtonText}>{saving ? 'Saving…' : 'Save changes'}</Text>
      </Pressable>
    </Card>
  );
}

export function LogoutCard() {
  const { signOut } = useAuthSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleLogout() {
    setBusy(true);
    setError('');
    try {
      await signOut();
    } catch {
      setBusy(false);
      setError('Couldn’t log out. Please try again.');
    }
  }

  return (
    <Card title="Account Session">
      {error ? <Text style={s.errorText}>{error}</Text> : null}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={handleLogout}
        style={({ pressed }) => [s.secondaryButton, (pressed || busy) && s.buttonPressed]}
      >
        <Text style={s.secondaryButtonText}>{busy ? 'Logging out…' : 'Log out'}</Text>
      </Pressable>
    </Card>
  );
}
