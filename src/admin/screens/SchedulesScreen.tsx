import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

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
import { formatPhilippinesWallTime, philippinesDateISO } from '@/shared/utils/philippinesTime';

type ScheduleStatus = Database['public']['Enums']['schedule_status'];
const TIME_SLOTS = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, '0')}:00`);
const SCHEDULE_STATUSES: ScheduleStatus[] = ['scheduled', 'completed', 'cancelled'];
const timePickerStyles = StyleSheet.create({
  field: { minHeight: 48, borderWidth: 1, borderColor: '#cbd5ce', borderRadius: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff' },
  value: { color: '#203329', fontSize: 15, fontWeight: '600' },
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: 'rgba(16, 37, 26, 0.48)' },
  sheet: { width: '100%', maxWidth: 420, padding: 18, gap: 14, borderRadius: 16, backgroundColor: '#fff' },
  sheetTitle: { color: '#203329', fontSize: 18, fontWeight: '700' },
  inputLabel: { color: '#52645a', fontSize: 12, fontWeight: '700' },
  input: { minHeight: 48, borderWidth: 1, borderColor: '#cbd5ce', borderRadius: 9, paddingHorizontal: 12, color: '#203329', fontSize: 16, backgroundColor: '#fff' },
});

function parsePhilippinesWallTime(value: string): string | null {
  const match = value.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 1 || hour > 12 || minute < 0 || minute > 59) return null;
  const period = match[3].toUpperCase();
  const hour24 = period === 'AM' ? hour % 12 : (hour % 12) + 12;
  return `${String(hour24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function todayIso(): string {
  return philippinesDateISO();
}

export default function SchedulesScreen() {
  const { routeId, repeatDate, repeatStart, repeatEnd, assignAfter, multiArea } = useLocalSearchParams<{
    routeId?: string;
    repeatDate?: string;
    repeatStart?: string;
    repeatEnd?: string;
    assignAfter?: string;
    multiArea?: string;
  }>();
  const { areas, routes, assignments, addSchedule, editSchedule, removeSchedule } = usePhase1();
  const { schedules, loading, failed, reload } = useAdminOperations();
  const [feedback, setFeedback] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(Boolean(routeId || repeatDate || assignAfter === '1'));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedAreaIds, setSelectedAreaIds] = useState<string[]>([]);
  const areaSelectionMode = assignAfter === '1' && multiArea === '1';

  const [form, setForm] = useState<{
    route_id: string;
    collection_date: string;
    start_time: string;
    end_time: string;
    status: ScheduleStatus;
  }>({
    route_id: routeId ?? '',
    collection_date: repeatDate ?? todayIso(),
    start_time: repeatStart ?? '06:00',
    end_time: repeatEnd ?? '10:00',
    status: 'scheduled',
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [openTimePicker, setOpenTimePicker] = useState<'start' | 'end' | null>(null);
  const [pickerTimeText, setPickerTimeText] = useState('6:00 AM');

  function openCreate() {
    setEditingId(null);
    setFormError('');
    setForm({
      route_id: '',
      collection_date: todayIso(),
      start_time: '06:00',
      end_time: '10:00',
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
      const nextEnd = f.end_time > slot ? f.end_time : (TIME_SLOTS.find(t => t > slot) ?? '23:00');
      return { ...f, start_time: slot, end_time: nextEnd };
    });
  }

  async function handleSubmit() {
    setFormError('');
    setFeedback('');
    if (loading || failed) {
      setFormError('Schedule records are unavailable. Refresh the list before creating a schedule.');
      return;
    }
    const routeIds = areaSelectionMode
      ? availableRoutes.filter(route => selectedAreaIds.includes(route.area_id)).map(route => route.id)
      : [form.route_id].filter(Boolean);
    if (routeIds.length === 0) {
      setFormError(areaSelectionMode ? 'Select at least one area with an active route.' : 'Select a route.');
      return;
    }
    if (!form.collection_date) { setFormError('Select a collection date on the calendar.'); return; }
    const blockedRouteId = routeIds.find(routeId => {
      const route = routes.find(item => item.id === routeId);
      return route && scheduledAreaIds.has(route.area_id);
    });
    if (blockedRouteId) {
      const route = routes.find(item => item.id === blockedRouteId);
      const area = areas.find(item => item.id === route?.area_id);
      setFormError(`${area?.name ?? 'This area'} already has a schedule on ${form.collection_date}. Choose another date.`);
      return;
    }
    if (!form.start_time || !form.end_time || form.end_time <= form.start_time) {
      setFormError('End time must be after start time.');
      return;
    }
    const duplicate = schedules.find(schedule =>
      schedule.id !== editingId &&
      routeIds.includes(schedule.route_id) &&
      schedule.collection_date === form.collection_date &&
      schedule.start_time.slice(0, 5) === form.start_time &&
      schedule.status === 'scheduled',
    );
    if (duplicate) {
      setFormError(
        `${duplicate.routeName} already has a ${formatPhilippinesWallTime(duplicate.start_time)} schedule on ${duplicate.collection_date}. Choose a different time or edit the existing schedule.`,
      );
      return;
    }
    setSubmitting(true);
    try {
      if (editingId) {
        await editSchedule(editingId, form);
        setFeedback('Schedule updated.');
      } else {
        const createdScheduleIds: string[] = [];
        for (const selectedRouteId of routeIds) {
          createdScheduleIds.push(await addSchedule({ ...form, route_id: selectedRouteId }));
        }
        setFeedback('Schedule created.');
        if (assignAfter === '1') {
          await reload();
          closeModal();
          router.replace({ pathname: '/admin/assignments', params: { scheduleIds: createdScheduleIds.join(',') } });
          return;
        }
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

  const scheduledAreaIds = new Set(schedules
    .filter(schedule => schedule.collection_date === form.collection_date && schedule.status !== 'cancelled' && schedule.id !== editingId)
    .map(schedule => routes.find(route => route.id === schedule.route_id)?.area_id)
    .filter((areaId): areaId is string => Boolean(areaId)));
  const activeRoutes = routes.filter(r => r.is_active || r.id === form.route_id);
  const availableRoutes = activeRoutes.filter(route =>
    !scheduledAreaIds.has(route.area_id) || (editingId !== null && route.id === form.route_id),
  );
  const availableAreas = areas.filter(area => area.is_active && !scheduledAreaIds.has(area.id));
  function openTimeSelection(kind: 'start' | 'end') {
    const value = kind === 'start' ? form.start_time : form.end_time;
    setPickerTimeText(formatPhilippinesWallTime(value));
    setOpenTimePicker(kind);
  }

  function confirmTimeSelection() {
    const value = parsePhilippinesWallTime(pickerTimeText);
    if (!value) {
      setFormError('Enter a time like 1:11 AM or 1:11 PM.');
      return;
    }
    if (openTimePicker === 'start' && value >= '23:00') {
      setFormError('Start time must leave time for an end time on the same day.');
      return;
    }
    if (openTimePicker === 'start') pickStartTime(value);
    else if (openTimePicker === 'end' && value > form.start_time) setForm(f => ({ ...f, end_time: value }));
    else if (openTimePicker === 'end') {
      setFormError('End time must be after the start time.');
      return;
    }
    setOpenTimePicker(null);
    setFormError('');
  }
  const visibleSchedules = schedules.filter(item => item.status !== 'completed');

  return (
    <>
      <PageHeading
        title="Collection Schedules"
        description="Pick calendar dates, time windows, and routes"
        backHref="/admin/manage"
        backLabel="Back to Manage"
      />
      {!!feedback && <Text style={s.successText}>{feedback}</Text>}

      <Card title={`Schedules (${visibleSchedules.length})`} action="+ Schedule" onPress={openCreate}>
        {loading && visibleSchedules.length === 0 ? (
          <Text style={s.muted}>Loading…</Text>
        ) : failed ? (
          <Text style={s.errorText}>Could not load schedules.</Text>
        ) : visibleSchedules.length === 0 ? (
          <Text style={s.muted}>No upcoming schedules. Completed schedules are kept in collection history.</Text>
        ) : (
          visibleSchedules.map((item, i) => {
            const busy = busyId === item.id;
            return (
              <View key={item.id} style={[s.listItem, i === visibleSchedules.length - 1 && s.lineLast]}>
                <View style={s.spread}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.itemTitle}>{item.routeName} · {item.areaName}</Text>
                    <Text style={s.muted}>
                      {item.collection_date} · {formatPhilippinesWallTime(item.start_time)}–{formatPhilippinesWallTime(item.end_time)} PHT
                    </Text>
                  </View>
                  <StatusBadge status={item.status} />
                </View>
                <View style={s.spread}>
                  <Pressable accessibilityRole="button" hitSlop={8} disabled={busy} onPress={() => startEdit(item)}>
                    <Text style={s.link}>Edit ›</Text>
                  </Pressable>
                  {item.status !== 'scheduled' && <Pressable accessibilityRole="button" hitSlop={8} disabled={busy} onPress={() => handleDelete(item.id)}>
                    <Text style={[s.link, { color: '#853825' }]}>Delete</Text>
                  </Pressable>}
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
        {areaSelectionMode ? (
          <>
            <Text style={s.fieldLabel}>Select service areas</Text>
            <Text style={s.muted}>Choose one or more areas. A schedule will be created for each selected area.</Text>
            {availableAreas.length === 0 ? (
              <Text style={s.muted}>
                {areas.some(area => area.is_active)
                  ? `All active service areas already have a schedule on ${form.collection_date}.`
                  : 'No active service areas available.'}
              </Text>
            ) : (
              <View style={s.chipRow}>
                {availableAreas.map(area => {
                  const areaRoutes = routes.filter(route => route.is_active && route.area_id === area.id);
                  const selected = selectedAreaIds.includes(area.id);
                  return (
                    <Pressable
                      key={area.id}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected, disabled: areaRoutes.length === 0 }}
                      disabled={areaRoutes.length === 0}
                      onPress={() => setSelectedAreaIds(current => selected
                        ? current.filter(id => id !== area.id)
                        : [...current, area.id])}
                      style={[s.chip, selected && s.chipSelected, areaRoutes.length === 0 && { opacity: 0.45 }]}
                    >
                      <Text style={[s.chipText, selected && s.chipTextSelected]}>
                        {area.name}{areaRoutes.length > 1 ? ` (${areaRoutes.length} routes)` : areaRoutes.length === 0 ? ' (no active route)' : ''}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </>
        ) : <>
          <Text style={s.fieldLabel}>Route</Text>
          {availableRoutes.length === 0 ? (
            <Text style={s.muted}>No active routes — create a route first.</Text>
          ) : (
          <View style={s.chipRow}>
            {availableRoutes.map(r => (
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
        </>}

        <Text style={s.fieldLabel}>Collection Date ({form.collection_date})</Text>
        <CalendarPicker
          value={form.collection_date}
          onChange={iso => {
            setForm(f => ({ ...f, collection_date: iso }));
            setSelectedAreaIds([]);
          }}
        />

        <Text style={s.fieldLabel}>Start Time ({formatPhilippinesWallTime(form.start_time)} PHT)</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Start time ${formatPhilippinesWallTime(form.start_time)} PHT`}
          onPress={() => openTimeSelection('start')}
          style={timePickerStyles.field}
        >
          <Text style={timePickerStyles.value}>{formatPhilippinesWallTime(form.start_time)} PHT</Text>
          <Text style={s.muted}>Choose</Text>
        </Pressable>
        <Modal visible={openTimePicker === 'start'} transparent animationType="fade" onRequestClose={() => setOpenTimePicker(null)}>
          <View style={timePickerStyles.overlay}>
            <View style={timePickerStyles.sheet}>
              <Text style={timePickerStyles.sheetTitle}>Choose start time</Text>
              <Text style={s.muted}>Philippine time (PHT)</Text>
              <Text style={timePickerStyles.inputLabel}>TIME (example: 1:11 AM)</Text>
              <TextInput
                accessibilityLabel="Start time in Philippine time"
                autoCapitalize="characters"
                onChangeText={setPickerTimeText}
                placeholder="1:11 AM"
                style={timePickerStyles.input}
                value={pickerTimeText}
              />
              <View style={s.chipRow}>
                <Pressable accessibilityRole="button" onPress={() => setOpenTimePicker(null)} style={s.secondaryButton}>
                  <Text style={s.secondaryButtonText}>Cancel</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={confirmTimeSelection} style={s.primaryButton}>
                  <Text style={s.primaryButtonText}>Set Time</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>

        <Text style={s.fieldLabel}>End Time ({formatPhilippinesWallTime(form.end_time)} PHT)</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`End time ${formatPhilippinesWallTime(form.end_time)} PHT`}
          onPress={() => openTimeSelection('end')}
          style={timePickerStyles.field}
        >
          <Text style={timePickerStyles.value}>{formatPhilippinesWallTime(form.end_time)} PHT</Text>
          <Text style={s.muted}>Choose</Text>
        </Pressable>
        <Modal visible={openTimePicker === 'end'} transparent animationType="fade" onRequestClose={() => setOpenTimePicker(null)}>
          <View style={timePickerStyles.overlay}>
            <View style={timePickerStyles.sheet}>
              <Text style={timePickerStyles.sheetTitle}>Choose end time</Text>
              <Text style={s.muted}>Philippine time (PHT)</Text>
              <Text style={timePickerStyles.inputLabel}>TIME (example: 1:11 PM)</Text>
              <TextInput
                accessibilityLabel="End time in Philippine time"
                autoCapitalize="characters"
                onChangeText={setPickerTimeText}
                placeholder="1:11 PM"
                style={timePickerStyles.input}
                value={pickerTimeText}
              />
              <View style={s.chipRow}>
                <Pressable accessibilityRole="button" onPress={() => setOpenTimePicker(null)} style={s.secondaryButton}>
                  <Text style={s.secondaryButtonText}>Cancel</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={confirmTimeSelection} style={s.primaryButton}>
                  <Text style={s.primaryButtonText}>Set Time</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>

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

        {editingId && form.status === 'scheduled' && (() => {
          const assignment = assignments.find(item => item.schedule_id === editingId);
          return (
            <View style={{ gap: 6 }}>
              <Text style={s.fieldLabel}>Collector &amp; Truck</Text>
              <Text style={s.muted}>
                {assignment
                  ? `${assignment.collectorName} · Truck ${assignment.truckNumber}`
                  : 'No collector or truck assigned yet.'}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  const scheduleToAssign = editingId;
                  closeModal();
                  router.push({ pathname: '/admin/assignments', params: { scheduleId: scheduleToAssign } });
                }}
              >
                <Text style={s.link}>{assignment ? 'Edit collector & truck ›' : 'Assign collector & truck ›'}</Text>
              </Pressable>
            </View>
          );
        })()}

        {!!formError && <Text style={s.errorText}>{formError}</Text>}
        <Pressable
          accessibilityRole="button"
          disabled={submitting}
          onPress={handleSubmit}
          style={({ pressed }) => [s.primaryButton, (pressed || submitting) && s.buttonPressed]}
        >
          <Text style={s.primaryButtonText}>
            {submitting ? 'Saving…' : editingId ? 'Save Changes' : assignAfter === '1' ? 'Create Schedule & Assign Collector' : 'Create Schedule'}
          </Text>
        </Pressable>
      </FormModal>
    </>
  );
}
