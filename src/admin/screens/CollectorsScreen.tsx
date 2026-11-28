import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { Database } from '@/backend/database.types';
import { useAuthSession } from '@/features/auth/AuthSession';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { Card } from '../components/Card';
import { FormModal } from '../components/FormModal';
import { PageHeading } from '../components/PageHeading';
import { useAdminOperations } from '../data/useAdminOperations';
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
  const { profile } = useAuthSession();
  const { collectors, loading, failed, reload, inviteCollector, setCollectorStatus, removeCollector } = usePhase1();
  const { profiles, setUserAccess, reload: reloadOps } = useAdminOperations();

  const [filter, setFilter] = useState<'all' | AccountStatus>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [email, setEmail] = useState('');
  const [inviting, setInviting] = useState(false);

  // Never allow promoting the signed-in admin or existing admin accounts to collector
  const nonCollectors = profiles.filter(
    p => p.role !== 'collector' && p.role !== 'admin' && p.id !== profile?.id,
  );
  const filtered = filter === 'all' ? collectors : collectors.filter(c => c.status === filter);
  const selectedCollector = collectors.find(c => c.id === selectedId) ?? null;

  async function handleInvite() {
    setErrorMsg('');
    setFeedback('');
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setErrorMsg('Enter a valid email address.');
      return;
    }
    setInviting(true);
    try {
      await inviteCollector(trimmed);
      await reloadOps();
      setEmail('');
      setShowAdd(false);
      setFeedback(`Collector account provisioned for ${trimmed}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `${err.message} You can also promote a registered user below.`
          : 'Could not invite collector.',
      );
    } finally {
      setInviting(false);
    }
  }

  async function handlePromote(userId: string, name: string) {
    setBusyId(userId);
    setErrorMsg('');
    setFeedback('');
    try {
      await setUserAccess(userId, 'collector', 'active');
      await reload('collectors');
      setShowAdd(false);
      setFeedback(`${name || 'User'} assigned as active collector.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not promote user.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleStatus(userId: string, status: AccountStatus) {
    setBusyId(userId);
    setErrorMsg('');
    setFeedback('');
    try {
      await setCollectorStatus(userId, status);
      await reloadOps();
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
      await reloadOps();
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
      {failed && <Text style={s.errorText}>Could not load collectors.</Text>}
      {!!feedback && <Text style={s.successText}>{feedback}</Text>}
      {!!errorMsg && <Text style={s.errorText}>{errorMsg}</Text>}

      <Card
        title={`Collector Roster (${filtered.length})`}
        action="+ Add"
        onPress={() => {
          setErrorMsg('');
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

      <FormModal visible={showAdd} title="Add Collector" onClose={() => setShowAdd(false)}>
        <Text style={s.fieldLabel}>Invite by Email</Text>
        <TextInput
          style={s.textInput}
          value={email}
          onChangeText={setEmail}
          placeholder="collector@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <Pressable
          accessibilityRole="button"
          disabled={inviting}
          onPress={handleInvite}
          style={({ pressed }) => [s.primaryButton, (pressed || inviting) && s.buttonPressed]}
        >
          <Text style={s.primaryButtonText}>{inviting ? 'Provisioning…' : 'Send Invite'}</Text>
        </Pressable>

        {nonCollectors.length > 0 && (
          <>
            <Text style={s.fieldLabel}>Or Promote Existing Resident</Text>
            {nonCollectors.slice(0, 6).map((u, i, arr) => (
              <View key={u.id} style={[s.line, i === arr.length - 1 && s.lineLast]}>
                <View style={{ flex: 1 }}>
                  <Text style={s.itemTitle}>{u.full_name || 'Unnamed User'}</Text>
                  <Text style={s.muted}>{u.role} · {u.status}</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  hitSlop={8}
                  disabled={busyId === u.id}
                  onPress={() => handlePromote(u.id, u.full_name)}
                >
                  <Text style={s.link}>Promote ›</Text>
                </Pressable>
              </View>
            ))}
          </>
        )}
        {!!errorMsg && <Text style={s.errorText}>{errorMsg}</Text>}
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
