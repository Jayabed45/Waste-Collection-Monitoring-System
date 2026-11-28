import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { Database } from '@/backend/database.types';
import type { AdminScheduleRow } from '@/backend/services/admin.service';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { CalendarPicker } from '../components/CalendarPicker';
import { Card } from '../components/Card';
import { FormModal } from '../components/FormModal';
import { PageHeading } from '../components/PageHeading';
import { useAdminOperations } from '../data/useAdminOperations';
import { usePhase1 } from '../data/usePhase1';
import { styles as s } from '../styles/admin.styles';

type ScheduleStatus = Database['public']['Enums']['schedule_status'];
const WASTE_TYPES = ['Biodegradable', 'Non-biodegradable', 'Recyclable', 'Hazardous', 'Residual'];
const TIME_SLOTS = ['05:00', '06:00', '07:00', '08:00', '09:00', '10:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'];
const SCHEDULE_STATUSES: ScheduleStatus[] = ['scheduled', 'completed', 'cancelled'];

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function SchedulesScreen() {
  const { routes, addSchedule, editSchedule, removeSchedule } = usePhase1();
  const { schedules, loading, failed, reload } = useAdminOperations();
  const [feedback, setFeedback] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [form, setForm] = useState<{
    route_id: string;
    collection_date: string;
    start_time: string;
    end_time: string;
    waste_type: string;
    status: ScheduleStatus;
  }>({
    route_id: '',
    collection_date: todayIso(),
    start_time: '06:00',
    end_time: '10:00',
    waste_type: '',
    status: 'scheduled',
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  function openCreate() {
    setEditingId(null);
    setFormError('');
    setForm({
      route_id: '',
      collection_date: todayIso(),
      start_time: '06:00',
      end_time: '10:00',
      waste_type: '',
      status: 'scheduled',
    });
    setModalOpen(true);
  }

  function startEdit(item: AdminScheduleRow) {
    setEditingId(item.id);
    setFormError('');
    setFeedback('');
    setForm({
      route_id: item.route_id,
      collection_date: item.collection_date,
      start_time: item.start_time.slice(0, 5),
      end_time: item.end_time.slice(0, 5),
      waste_type: item.waste_type,
      status: item.status,
    });
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditingId(null);
    setFormError('');
  }

  function pickStartTime(slot: string) {
    setForm(f => {
      const nextEnd = f.end_time > slot ? f.end_time : (TIME_SLOTS.find(t => t > slot) ?? '18:00');
      return { ...f, start_time: slot, end_time: nextEnd };
    });
  }

  async function handleSubmit() {
    setFormError('');
    setFeedback('');
    if (!form.route_id) { setFormError('Select a route.'); return; }
    if (!form.collection_date) { setFormError('Select a collection date on the calendar.'); return; }
    if (!form.start_time || !form.end_time || form.end_time <= form.start_time) {
      setFormError('End time must be after start time.');
      return;
    }
    if (!form.waste_type) { setFormError('Select a waste type.'); return; }

    setSubmitting(true);
    try {
      if (editingId) {
        await editSchedule(editingId, form);
        setFeedback('Schedule updated.');
      } else {
        await addSchedule(form);
        setFeedback('Schedule created.');
      }
      await reload();
      closeModal();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save schedule.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(scheduleId: string) {
    setBusyId(scheduleId);
    setFeedback('');
    try {
      await removeSchedule(scheduleId);
      if (editingId === scheduleId) closeModal();
      await reload();
      setFeedback('Schedule deleted.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not delete schedule.');
    } finally {
      setBusyId(null);
    }
  }

  const activeRoutes = routes.filter(r => r.is_active || r.id === form.route_id);
  const validEndTimes = TIME_SLOTS.filter(t => t > form.start_time);

  return (
    <>
      <PageHeading
        title="Collection Schedules"
        description="Pick calendar dates, time windows, and routes"
        backHref="/admin/manage"
        backLabel="Back to Manage"
      />
      {!!feedback && <Text style={s.successText}>{feedback}</Text>}

      <Card title={`Schedules (${schedules.length})`} action="+ Schedule" onPress={openCreate}>
        {loading && schedules.length === 0 ? (
          <Text style={s.muted}>Loading…</Text>
        ) : failed ? (
          <Text style={s.errorText}>Could not load schedules.</Text>
        ) : schedules.length === 0 ? (
          <Text style={s.muted}>No schedules created yet.</Text>
        ) : (
          schedules.map((item, i) => {
            const busy = busyId === item.id;
            return (
              <View key={item.id} style={[s.listItem, i === schedules.length - 1 && s.lineLast]}>
                <View style={s.spread}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.itemTitle}>{item.routeName} · {item.areaName}</Text>
                    <Text style={s.muted}>
                      {item.collection_date} · {item.start_time.slice(0, 5)}–{item.end_time.slice(0, 5)} · {item.waste_type}
                    </Text>
                  </View>
                  <StatusBadge status={item.status} />
                </View>
                <View style={s.spread}>
                  <Pressable accessibilityRole="button" hitSlop={8} disabled={busy} onPress={() => startEdit(item)}>
                    <Text style={s.link}>Edit ›</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" hitSlop={8} disabled={busy} onPress={() => handleDelete(item.id)}>
                    <Text style={[s.link, { color: '#853825' }]}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </Card>

      <FormModal
        visible={modalOpen}
        title={editingId ? 'Edit Schedule' : 'Create Schedule'}
        onClose={closeModal}
      >
        <Text style={s.fieldLabel}>Route</Text>
        {activeRoutes.length === 0 ? (
          <Text style={s.muted}>No active routes — create a route first.</Text>
        ) : (
          <View style={s.chipRow}>
            {activeRoutes.map(r => (
              <Pressable
                key={r.id}
                accessibilityRole="radio"
                onPress={() => setForm(f => ({ ...f, route_id: r.id }))}
                style={[s.chip, form.route_id === r.id && s.chipSelected]}
              >
                <Text style={[s.chipText, form.route_id === r.id && s.chipTextSelected]}>{r.route_name}</Text>
              </Pressable>
            ))}
          </View>
        )}

        <Text style={s.fieldLabel}>Collection Date ({form.collection_date})</Text>
        <CalendarPicker
          value={form.collection_date}
          onChange={iso => setForm(f => ({ ...f, collection_date: iso }))}
        />

        <Text style={s.fieldLabel}>Start Time ({form.start_time})</Text>
        <View style={s.chipRow}>
          {TIME_SLOTS.slice(0, -1).map(slot => (
            <Pressable
              key={`start-${slot}`}
              accessibilityRole="radio"
              onPress={() => pickStartTime(slot)}
              style={[s.chip, form.start_time === slot && s.chipSelected]}
            >
              <Text style={[s.chipText, form.start_time === slot && s.chipTextSelected]}>{slot}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={s.fieldLabel}>End Time ({form.end_time})</Text>
        <View style={s.chipRow}>
          {validEndTimes.map(slot => (
            <Pressable
              key={`end-${slot}`}
              accessibilityRole="radio"
              onPress={() => setForm(f => ({ ...f, end_time: slot }))}
              style={[s.chip, form.end_time === slot && s.chipSelected]}
            >
              <Text style={[s.chipText, form.end_time === slot && s.chipTextSelected]}>{slot}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={s.fieldLabel}>Waste Type</Text>
        <View style={s.chipRow}>
          {WASTE_TYPES.map(wt => (
            <Pressable
              key={wt}
              accessibilityRole="radio"
              onPress={() => setForm(f => ({ ...f, waste_type: wt }))}
              style={[s.chip, form.waste_type === wt && s.chipSelected]}
            >
              <Text style={[s.chipText, form.waste_type === wt && s.chipTextSelected]}>{wt}</Text>
            </Pressable>
          ))}
        </View>

        {editingId && (
          <>
            <Text style={s.fieldLabel}>Status</Text>
            <View style={s.chipRow}>
              {SCHEDULE_STATUSES.map(st => (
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
            {submitting ? 'Saving…' : editingId ? 'Save Changes' : 'Create Schedule'}
          </Text>
        </Pressable>
      </FormModal>
    </>
  );
}
