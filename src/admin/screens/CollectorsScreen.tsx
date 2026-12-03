import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { Database } from '@/backend/database.types';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { Card } from '../components/Card';
import { FormModal } from '../components/FormModal';
import { PageHeading } from '../components/PageHeading';
import { usePhase1 } from '../data/usePhase1';
import { ink, mutedInk, styles as s } from '../styles/admin.styles';

type AccountStatus = Database['public']['Enums']['account_status'];
const STATUSES: AccountStatus[] = ['active', 'pending', 'suspended', 'inactive'];

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'C';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const ls = StyleSheet.create({
  row: {
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomColor: '#edf0ed',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#edf8ee',
    borderWidth: 1,
    borderColor: '#d7ebd9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#16822e',
    fontSize: 13,
    fontWeight: '700',
  },
  info: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontSize: 14,
    fontWeight: '600',
    color: ink,
  },
  sub: {
    fontSize: 12,
    color: mutedInk,
  },
  right: {
    alignItems: 'flex-end',
    gap: 4,
  },
  modalProfile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#f6f8f5',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8e1',
  },
  credentialBox: {
    gap: 6,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#f2f8f1',
    borderWidth: 1,
    borderColor: '#cfe4cf',
  },
  credentialValue: {
    color: ink,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 6,
  },
  dangerButton: {
    minHeight: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e5b8af',
    backgroundColor: '#fde8e4',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  dangerButtonText: {
    color: '#853825',
    fontSize: 13,
    fontWeight: '700',
  },
});

export default function CollectorsScreen() {
  const { collectors, loading, failed, loadError, inviteCollector, setCollectorStatus, removeCollector } = usePhase1('collectors');

  const [filter, setFilter] = useState<'all' | AccountStatus>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [createdCredentials, setCreatedCredentials] = useState<{
    email: string; password: string; emailSent: boolean; emailError?: string;
  } | null>(null);
  const [inviting, setInviting] = useState(false);

  const filtered = filter === 'all' ? collectors : collectors.filter(c => c.status === filter);
  const selectedCollector = collectors.find(c => c.id === selectedId) ?? null;

  async function handleInvite() {
    setErrorMsg('');
    setFeedback('');
    const name = fullName.trim();
    const trimmed = email.trim();
    if (!name) {
      setErrorMsg('Enter the collector name.');
      return;
    }
    if (!trimmed || !trimmed.includes('@')) {
      setErrorMsg('Enter a valid email address.');
      return;
    }
    if (password.trim() && password.trim().length < 8) {
      setErrorMsg('A custom password must be at least 8 characters.');
      return;
    }
    setInviting(true);
    try {
      const credentials = await inviteCollector({
        fullName: name,
        email: trimmed,
        password: password.trim() || undefined,
      });
      setCreatedCredentials({
        email: credentials.email,
        password: credentials.temporaryPassword,
        emailSent: credentials.emailSent,
        emailError: credentials.emailError,
      });
      setFullName('');
      setEmail('');
      setPassword('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not invite collector.',
      );
    } finally {
      setInviting(false);
    }
  }

  async function handleStatus(userId: string, status: AccountStatus) {
    setBusyId(userId);
    setErrorMsg('');
    setFeedback('');
    try {
      await setCollectorStatus(userId, status);
      setSelectedId(null);
      setFeedback(`Collector status set to ${status}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update status.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemove(userId: string) {
    setBusyId(userId);
    setErrorMsg('');
    setFeedback('');
    try {
      await removeCollector(userId);
      setSelectedId(null);
      setFeedback('Collector removed from active roster.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not remove collector.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHeading
        title="Manage Collectors"
        description="Collector roster and account access"
        backHref="/admin/manage"
        backLabel="Back to Manage"
      />
      {failed && <Text style={s.errorText}>{loadError || 'Could not load collectors.'}</Text>}
      {!!feedback && <Text style={s.successText}>{feedback}</Text>}
      {!!errorMsg && <Text style={s.errorText}>{errorMsg}</Text>}

      <Card
        title={`Collector Roster (${filtered.length})`}
        action="+ Add"
        onPress={() => {
          setErrorMsg('');
          setCreatedCredentials(null);
          setFullName('');
          setEmail('');
          setPassword('');
          setShowAdd(true);
        }}
      >
        <View style={s.chipRow}>
          {(['all', ...STATUSES] as const).map(st => {
            const count = st === 'all' ? collectors.length : collectors.filter(c => c.status === st).length;
            return (
              <Pressable
                key={st}
                accessibilityRole="button"
                onPress={() => setFilter(st)}
                style={[s.chip, filter === st && s.chipSelected]}
              >
                <Text style={[s.chipText, filter === st && s.chipTextSelected]}>
                  {st.charAt(0).toUpperCase() + st.slice(1)} ({count})
                </Text>
              </Pressable>
            );
          })}
        </View>

        {loading && collectors.length === 0 ? (
          <Text style={s.muted}>Loading…</Text>
        ) : filtered.length === 0 ? (
          <Text style={s.muted}>No collectors in this view.</Text>
        ) : (
          filtered.map((c, i) => {
            const name = c.full_name || 'Unnamed Collector';
            return (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                onPress={() => {
                  setErrorMsg('');
                  setSelectedId(c.id);
                }}
                style={({ pressed }) => [
                  ls.row,
                  i === filtered.length - 1 && s.lineLast,
                  pressed && s.buttonPressed,
                ]}
              >
                <View style={ls.avatar}>
                  <Text style={ls.avatarText}>{initialsOf(name)}</Text>
                </View>
                <View style={ls.info}>
                  <Text style={ls.name} numberOfLines={1}>{name}</Text>
                  <Text style={ls.sub} numberOfLines={1}>{c.phone_number || 'No phone on file'}</Text>
                </View>
                <View style={ls.right}>
                  <StatusBadge status={c.status} />
                  <Text style={s.link}>Manage ›</Text>
                </View>
              </Pressable>
            );
          })
        )}
      </Card>

      <FormModal
        visible={showAdd}
        title="Add Collector"
        onClose={() => {
          setShowAdd(false);
          setCreatedCredentials(null);
        }}
      >
        {createdCredentials ? (
          <>
            <Text style={s.successText}>
              {createdCredentials.emailSent
                ? 'Collector account created and activation email sent.'
                : 'Collector account created and activated.'}
            </Text>
            {!createdCredentials.emailSent && <Text style={s.errorText}>
              Email was not sent: {createdCredentials.emailError || 'Check Gmail SMTP secrets and Edge Function logs.'}
            </Text>}
            <Text style={s.muted}>Share these sign-in details with the collector. This password is shown only now.</Text>
            <View style={ls.credentialBox}>
              <Text style={s.fieldLabel}>Email</Text>
              <Text style={ls.credentialValue}>{createdCredentials.email}</Text>
              <Text style={s.fieldLabel}>Temporary password</Text>
              <Text selectable style={ls.credentialValue}>{createdCredentials.password}</Text>
            </View>
            <Text style={s.muted}>An in-app notification is waiting in the collector’s Notifications screen. Share the sign-in details if email delivery failed.</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setCreatedCredentials(null);
                setShowAdd(false);
              }}
              style={({ pressed }) => [s.primaryButton, pressed && s.buttonPressed]}
            >
              <Text style={s.primaryButtonText}>Done</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={s.fieldLabel}>Collector name</Text>
            <TextInput
              style={s.textInput}
              value={fullName}
              onChangeText={setFullName}
              placeholder="Full name"
              autoCapitalize="words"
              autoComplete="name"
            />
            <Text style={s.fieldLabel}>Email</Text>
            <TextInput
              style={s.textInput}
              value={email}
              onChangeText={setEmail}
              placeholder="collector@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
            />
            <Text style={s.fieldLabel}>Temporary password (optional)</Text>
            <TextInput
              style={s.textInput}
              value={password}
              onChangeText={setPassword}
              placeholder="Leave blank to generate one"
              secureTextEntry
              autoCapitalize="none"
              autoComplete="new-password"
            />
            <Text style={s.muted}>The account will be active with the Collector role. A blank password is generated securely.</Text>
            <Pressable
              accessibilityRole="button"
              disabled={inviting}
              onPress={handleInvite}
              style={({ pressed }) => [s.primaryButton, (pressed || inviting) && s.buttonPressed]}
            >
              <Text style={s.primaryButtonText}>{inviting ? 'Creating account…' : 'Create Collector'}</Text>
            </Pressable>

            {!!errorMsg && <Text style={s.errorText}>{errorMsg}</Text>}
          </>
        )}
      </FormModal>

      <FormModal
        visible={Boolean(selectedCollector)}
        title="Manage Collector"
        onClose={() => setSelectedId(null)}
      >
        {selectedCollector && (
          <>
            <View style={ls.modalProfile}>
              <View style={ls.avatar}>
                <Text style={ls.avatarText}>
                  {initialsOf(selectedCollector.full_name || 'Unnamed Collector')}
                </Text>
              </View>
              <View style={ls.info}>
                <Text style={ls.name}>{selectedCollector.full_name || 'Unnamed Collector'}</Text>
                <Text style={ls.sub}>{selectedCollector.phone_number || 'No phone on file'}</Text>
              </View>
              <StatusBadge status={selectedCollector.status} />
            </View>

            <Text style={s.fieldLabel}>Account Status</Text>
            <View style={s.chipRow}>
              {STATUSES.map(st => {
                const busy = busyId === selectedCollector.id;
                return (
                  <Pressable
                    key={st}
                    disabled={busy}
                    onPress={() => handleStatus(selectedCollector.id, st)}
                    style={[s.chip, selectedCollector.status === st && s.chipSelected]}
                  >
                    <Text style={[s.chipText, selectedCollector.status === st && s.chipTextSelected]}>
                      {st}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {!!errorMsg && <Text style={s.errorText}>{errorMsg}</Text>}

            <Pressable
              accessibilityRole="button"
              disabled={busyId === selectedCollector.id}
              onPress={() => handleRemove(selectedCollector.id)}
              style={({ pressed }) => [
                ls.dangerButton,
                (pressed || busyId === selectedCollector.id) && s.buttonPressed,
              ]}
            >
              <Text style={ls.dangerButtonText}>Remove from Collector Roster</Text>
            </Pressable>
          </>
        )}
      </FormModal>
    </>
  );
}
