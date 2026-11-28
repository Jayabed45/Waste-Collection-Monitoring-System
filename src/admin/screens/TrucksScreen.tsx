import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { Database } from '@/backend/database.types';
import type { TruckRow } from '@/backend/services/admin.service';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { AdminIcon } from '../components/AdminIcon';
import { Card } from '../components/Card';
import { FormModal } from '../components/FormModal';
import { PageHeading } from '../components/PageHeading';
import { usePhase1 } from '../data/usePhase1';
import { ink, mutedInk, styles as s } from '../styles/admin.styles';

type TruckStatus = Database['public']['Enums']['truck_status'];
const STATUSES: TruckStatus[] = ['available', 'maintenance', 'retired'];

const ls = StyleSheet.create({
  row: {
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomColor: '#edf0ed',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: '#edf8ee',
    borderWidth: 1,
    borderColor: '#d7ebd9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
    color: ink,
  },
  sub: {
    fontSize: 12,
    color: mutedInk,
    fontVariant: ['tabular-nums'],
  },
  right: {
    alignItems: 'flex-end',
    gap: 4,
  },
  modalSummary: {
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
  },
  dangerButtonText: {
    color: '#853825',
    fontSize: 13,
    fontWeight: '700',
  },
});

export default function TrucksScreen() {
  const { trucks, loading, failed, addTruck, editTruck, removeTruck } = usePhase1();
  const [filter, setFilter] = useState<'all' | TruckStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [form, setForm] = useState<{
    truck_number: string;
    plate_number: string;
    capacity_kg: string;
    status: TruckStatus;
  }>({ truck_number: '', plate_number: '', capacity_kg: '', status: 'available' });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const filtered = filter === 'all' ? trucks : trucks.filter(t => t.status === filter);

  function openCreate() {
    setEditingId(null);
    setFormError('');
    setForm({ truck_number: '', plate_number: '', capacity_kg: '', status: 'available' });
    setModalOpen(true);
  }

  function startEdit(truck: TruckRow) {
    setEditingId(truck.id);
    setFormError('');
    setFeedback('');
    setForm({
      truck_number: truck.truck_number,
      plate_number: truck.plate_number,
      capacity_kg: String(truck.capacity_kg),
      status: truck.status,
    });
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditingId(null);
    setFormError('');
  }

  async function handleSubmit() {
    setFormError('');
    setFeedback('');
    const cap = parseFloat(form.capacity_kg);
    if (!form.truck_number.trim()) { setFormError('Truck number is required.'); return; }
    if (!form.plate_number.trim()) { setFormError('Plate number is required.'); return; }
    if (!cap || cap <= 0) { setFormError('Enter a valid capacity (kg).'); return; }

    setSubmitting(true);
    try {
      if (editingId) {
        await editTruck(editingId, {
          truck_number: form.truck_number,
          plate_number: form.plate_number,
          capacity_kg: cap,
          status: form.status,
        });
        setFeedback(`Truck ${form.truck_number.trim()} updated.`);
      } else {
        await addTruck({
          truck_number: form.truck_number,
          plate_number: form.plate_number,
          capacity_kg: cap,
        });
        setFeedback('Truck registered successfully.');
      }
      closeModal();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save truck.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemove(truckId: string) {
    setBusyId(truckId);
    setFormError('');
    setFeedback('');
    try {
      await removeTruck(truckId);
      closeModal();
      setFeedback('Truck removed from fleet.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not remove truck.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHeading
        title="Garbage Trucks"
        description="Fleet units, plate numbers, and availability"
        backHref="/admin/manage"
        backLabel="Back to Manage"
      />
      {!!feedback && <Text style={s.successText}>{feedback}</Text>}

      <Card title={`Fleet (${filtered.length})`} action="+ Register" onPress={openCreate}>
        <View style={s.chipRow}>
          {(['all', ...STATUSES] as const).map(st => {
            const count = st === 'all' ? trucks.length : trucks.filter(t => t.status === st).length;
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

        {loading && trucks.length === 0 ? (
          <Text style={s.muted}>Loading fleet…</Text>
        ) : failed ? (
          <Text style={s.errorText}>Could not load trucks.</Text>
        ) : filtered.length === 0 ? (
          <Text style={s.muted}>No trucks in this view.</Text>
        ) : (
          filtered.map((t, i) => (
            <Pressable
              key={t.id}
              accessibilityRole="button"
              onPress={() => startEdit(t)}
              style={({ pressed }) => [
                ls.row,
                i === filtered.length - 1 && s.lineLast,
                pressed && s.buttonPressed,
              ]}
            >
              <View style={ls.iconBox}>
                <AdminIcon name="truck" size={20} color="#16822e" />
              </View>
              <View style={ls.info}>
                <Text style={ls.title} numberOfLines={1}>{t.truck_number}</Text>
                <Text style={ls.sub} numberOfLines={1}>
                  {t.plate_number} · {t.capacity_kg.toLocaleString()} kg
                </Text>
              </View>
              <View style={ls.right}>
                <StatusBadge status={t.status} />
                <Text style={s.link}>Manage ›</Text>
              </View>
            </Pressable>
          ))
        )}
      </Card>

      <FormModal
        visible={modalOpen}
        title={editingId ? `Manage Truck` : 'Register New Truck'}
        onClose={closeModal}
      >
        {editingId && (
          <View style={ls.modalSummary}>
            <View style={ls.iconBox}>
              <AdminIcon name="truck" size={20} color="#16822e" />
            </View>
            <View style={ls.info}>
              <Text style={ls.title}>{form.truck_number || 'Truck'}</Text>
              <Text style={ls.sub}>{form.plate_number || '—'}</Text>
            </View>
            <StatusBadge status={form.status} />
          </View>
        )}

        <Text style={s.fieldLabel}>Truck Number</Text>
        <TextInput
          style={s.textInput}
          value={form.truck_number}
          onChangeText={v => setForm(f => ({ ...f, truck_number: v }))}
          placeholder="e.g. TRK-001"
          autoCapitalize="characters"
        />
        <Text style={s.fieldLabel}>Plate Number</Text>
        <TextInput
          style={s.textInput}
          value={form.plate_number}
          onChangeText={v => setForm(f => ({ ...f, plate_number: v }))}
          placeholder="e.g. ABC 1234"
          autoCapitalize="characters"
        />
        <Text style={s.fieldLabel}>Capacity (kg)</Text>
        <TextInput
          style={s.textInput}
          value={form.capacity_kg}
          onChangeText={v => setForm(f => ({ ...f, capacity_kg: v }))}
          placeholder="e.g. 5000"
          keyboardType="numeric"
        />

        {editingId && (
          <>
            <Text style={s.fieldLabel}>Operational Status</Text>
            <View style={s.chipRow}>
              {STATUSES.map(st => (
                <Pressable
                  key={st}
                  accessibilityRole="radio"
                  onPress={() => setForm(f => ({ ...f, status: st }))}
                  style={[s.chip, form.status === st && s.chipSelected]}
                >
                  <Text style={[s.chipText, form.status === st && s.chipTextSelected]}>{st}</Text>
                </Pressable>
              ))}
            </View>
          </>
        )}

        {!!formError && <Text style={s.errorText}>{formError}</Text>}
        <Pressable
          accessibilityRole="button"
          disabled={submitting}
          onPress={handleSubmit}
          style={({ pressed }) => [s.primaryButton, (pressed || submitting) && s.buttonPressed]}
        >
          <Text style={s.primaryButtonText}>
            {submitting ? 'Saving…' : editingId ? 'Save Changes' : 'Register Truck'}
          </Text>
        </Pressable>

        {editingId && (
          <Pressable
            accessibilityRole="button"
            disabled={busyId === editingId}
            onPress={() => handleRemove(editingId)}
            style={({ pressed }) => [
              ls.dangerButton,
              (pressed || busyId === editingId) && s.buttonPressed,
            ]}
          >
            <Text style={ls.dangerButtonText}>Remove Truck from Fleet</Text>
          </Pressable>
        )}
      </FormModal>
    </>
  );
}
