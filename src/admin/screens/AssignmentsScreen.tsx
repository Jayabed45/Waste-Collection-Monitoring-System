import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { AssignmentFull } from '@/backend/services/admin.service';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { Card } from '../components/Card';
import { FormModal } from '../components/FormModal';
import { PageHeading } from '../components/PageHeading';
import { useAdminOperations } from '../data/useAdminOperations';
import { usePhase1 } from '../data/usePhase1';
import { styles as s } from '../styles/admin.styles';

export default function AssignmentsScreen() {
  const { collectors, trucks, assignments, loading, failed, addAssignment, editAssignment, removeAssignment } =
    usePhase1();
  const { schedules } = useAdminOperations();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [listError, setListError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [form, setForm] = useState({ schedule_id: '', collector_id: '', truck_id: '' });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const selectedSchedule = schedules.find(sc => sc.id === form.schedule_id);

  // Detect collectors/trucks already assigned to an open (non-completed) shift on the same schedule or date
  const conflictingAssignments = assignments.filter(a => {
    if (editingId && a.id === editingId) return false;
    if (!form.schedule_id) return false;
    const isFinished = a.scheduleStatus === 'completed' || a.tripStatus === 'completed';
    if (a.schedule_id === form.schedule_id) return true;
    if (isFinished) return false;
    return Boolean(selectedSchedule && a.collectionDate === selectedSchedule.collection_date);
  });

  const busyCollectorIds = new Set(conflictingAssignments.map(a => a.collector_id));
  const busyTruckIds = new Set(conflictingAssignments.map(a => a.truck_id));

  function openCreate() {
    setEditingId(null);
    setFormError('');
    setForm({ schedule_id: '', collector_id: '', truck_id: '' });
    setModalOpen(true);
  }

  function startEdit(a: AssignmentFull) {
    setEditingId(a.id);
    setFormError('');
    setFeedback('');
    setForm({
      schedule_id: a.schedule_id,
      collector_id: a.collector_id,
      truck_id: a.truck_id,
    });
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditingId(null);
    setFormError('');
  }

  function selectSchedule(scheduleId: string) {
    setForm(f => ({
      ...f,
      schedule_id: scheduleId,
      collector_id: '',
      truck_id: '',
    }));
  }

  async function handleSubmit() {
    setFormError('');
    setFeedback('');
    if (!form.schedule_id) { setFormError('Select a schedule first.'); return; }
    if (!form.collector_id) { setFormError('Select an available collector.'); return; }
    if (!form.truck_id) { setFormError('Select an available truck.'); return; }

    setSubmitting(true);
    try {
      if (editingId) {
        await editAssignment(editingId, form);
        setFeedback('Assignment updated.');
      } else {
        await addAssignment(form);
        setFeedback('Assignment created successfully.');
      }
      closeModal();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save assignment.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemove(assignmentId: string) {
    setBusyId(assignmentId);
    setFeedback('');
    setListError('');
    try {
      await removeAssignment(assignmentId);
      if (editingId === assignmentId) closeModal();
      setFeedback('Assignment removed.');
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Could not remove assignment.');
    } finally {
      setBusyId(null);
    }
  }

  const activeCollectors = collectors.filter(c => c.status === 'active' || c.id === form.collector_id);
  const availableTrucks = trucks.filter(t => t.status === 'available' || t.id === form.truck_id);
  const upcomingSchedules = schedules.filter(sc => sc.status === 'scheduled' || sc.id === form.schedule_id);

  return (
    <>
      <PageHeading
        title="Driver & Truck Assignments"
        description="Pair available collectors and trucks with schedules"
        backHref="/admin/manage"
        backLabel="Back to Manage"
      />
      {!!feedback && <Text style={s.successText}>{feedback}</Text>}
      {!!listError && <Text style={s.errorText}>{listError}</Text>}

      <Card title={`Current Assignments (${assignments.length})`} action="+ Assign" onPress={openCreate}>
        {loading && assignments.length === 0 ? (
          <Text style={s.muted}>Loading…</Text>
        ) : failed ? (
          <Text style={s.errorText}>Could not load assignments.</Text>
        ) : assignments.length === 0 ? (
          <Text style={s.muted}>No assignments yet.</Text>
        ) : (
          assignments.map((a, i) => {
            const busy = busyId === a.id;
            const isCompleted = a.scheduleStatus === 'completed' || a.tripStatus === 'completed';
            return (
              <View key={a.id} style={[s.listItem, i === assignments.length - 1 && s.lineLast]}>
                <View style={s.spread}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.itemTitle}>{a.collectorName}</Text>
                    <Text style={s.muted}>
                      {a.truckNumber} · {a.routeName}
                    </Text>
                    <Text style={s.muted}>
                      {a.collectionDate}
                      {a.startTime && a.endTime ? ` (${a.startTime}–${a.endTime})` : ''} · {a.wasteType}
                    </Text>
                  </View>
                  <StatusBadge status={a.tripStatus ?? a.scheduleStatus} />
                </View>
                <View style={s.spread}>
                  {isCompleted ? (
                    <Text style={s.muted}>Mission completed</Text>
                  ) : (
                    <Pressable accessibilityRole="button" hitSlop={8} disabled={busy} onPress={() => startEdit(a)}>
                      <Text style={s.link}>Reassign ›</Text>
                    </Pressable>
                  )}
                  <Pressable accessibilityRole="button" hitSlop={8} disabled={busy} onPress={() => handleRemove(a.id)}>
                    <Text style={[s.link, { color: '#853825' }]}>{busy ? 'Removing…' : 'Remove'}</Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </Card>

      <FormModal
        visible={modalOpen}
        title={editingId ? 'Reassign Shift' : 'Create Assignment'}
        onClose={closeModal}
      >
        <Text style={s.fieldLabel}>1. Select Schedule</Text>
        {upcomingSchedules.length === 0 ? (
          <Text style={s.muted}>No upcoming schedules. Create a schedule first.</Text>
        ) : (
          <View style={s.chipRow}>
            {upcomingSchedules.map(sc => (
              <Pressable
                key={sc.id}
                accessibilityRole="radio"
                onPress={() => selectSchedule(sc.id)}
                style={[s.chip, form.schedule_id === sc.id && s.chipSelected]}
              >
                <Text style={[s.chipText, form.schedule_id === sc.id && s.chipTextSelected]}>
                  {sc.routeName} · {sc.collection_date} ({sc.start_time.slice(0, 5)})
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        <Text style={s.fieldLabel}>2. Select Collector</Text>
        {activeCollectors.length === 0 ? (
          <Text style={s.muted}>No active collectors. Activate a collector account first.</Text>
        ) : (
          <View style={s.chipRow}>
            {activeCollectors.map(c => {
              const conflict = busyCollectorIds.has(c.id);
              const selected = form.collector_id === c.id;
              return (
                <Pressable
                  key={c.id}
                  accessibilityRole="radio"
                  disabled={conflict}
                  onPress={() => setForm(f => ({ ...f, collector_id: c.id }))}
                  style={[s.chip, selected && s.chipSelected, conflict && { opacity: 0.45 }]}
                >
                  <Text style={[s.chipText, selected && s.chipTextSelected]}>
                    {c.full_name}{conflict ? ' · Busy' : ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <Text style={s.fieldLabel}>3. Select Truck</Text>
        {availableTrucks.length === 0 ? (
          <Text style={s.muted}>No available trucks. Register or free up a truck first.</Text>
        ) : (
          <View style={s.chipRow}>
            {availableTrucks.map(t => {
              const conflict = busyTruckIds.has(t.id);
              const selected = form.truck_id === t.id;
              return (
                <Pressable
                  key={t.id}
                  accessibilityRole="radio"
                  disabled={conflict}
                  onPress={() => setForm(f => ({ ...f, truck_id: t.id }))}
                  style={[s.chip, selected && s.chipSelected, conflict && { opacity: 0.45 }]}
                >
                  <Text style={[s.chipText, selected && s.chipTextSelected]}>
                    {t.truck_number}{conflict ? ' · In Use' : ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        {!!formError && <Text style={s.errorText}>{formError}</Text>}
        <Pressable
          accessibilityRole="button"
          disabled={submitting}
          onPress={handleSubmit}
          style={({ pressed }) => [s.primaryButton, (pressed || submitting) && s.buttonPressed]}
        >
          <Text style={s.primaryButtonText}>
            {submitting ? 'Saving…' : editingId ? 'Save Reassignment' : 'Create Assignment'}
          </Text>
        </Pressable>
      </FormModal>
    </>
  );
}
