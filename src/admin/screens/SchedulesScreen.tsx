import { Link, router, useLocalSearchParams } from 'expo-router';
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
  const { routeId, repeatDate, repeatStart, repeatEnd, assignAfter, multiArea } = useLocalSearchParams<{
    routeId?: string;
    repeatDate?: string;
    repeatStart?: string;
    repeatEnd?: string;
    assignAfter?: string;
    multiArea?: string;
  }>();
  const { areas, routes, addSchedule, editSchedule, removeSchedule } = usePhase1();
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
      const nextEnd = f.end_time > slot ? f.end_time : (TIME_SLOTS.find(t => t > slot) ?? '18:00');
      return { ...f, start_time: slot, end_time: nextEnd };
    });
  }

  async function handleSubmit() {
    setFormError('');
    setFeedback('');
    const routeIds = areaSelectionMode
      ? routes.filter(route => route.is_active && selectedAreaIds.includes(route.area_id)).map(route => route.id)
      : [form.route_id].filter(Boolean);
    if (routeIds.length === 0) {
      setFormError(areaSelectionMode ? 'Select at least one area with an active route.' : 'Select a route.');
      return;
    }
    if (!form.collection_date) { setFormError('Select a collection date on the calendar.'); return; }
    if (!form.start_time || !form.end_time || form.end_time <= form.start_time) {
      setFormError('End time must be after start time.');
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

  const activeRoutes = routes.filter(r => r.is_active || r.id === form.route_id);
  const activeAreas = areas.filter(area => area.is_active);
  const validEndTimes = TIME_SLOTS.filter(t => t > form.start_time);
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
                      {item.collection_date} · {item.start_time.slice(0, 5)}–{item.end_time.slice(0, 5)}
                    </Text>
                  </View>
                  <StatusBadge status={item.status} />
                </View>
                <View style={s.spread}>
                  {item.status === 'scheduled' && <Link style={s.link} href={{ pathname: '/admin/assignments', params: { scheduleId: item.id } }}>Assign driver &amp; truck</Link>}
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
        {areaSelectionMode ? (
          <>
            <Text style={s.fieldLabel}>Select service areas</Text>
            <Text style={s.muted}>Choose one or more areas. A schedule will be created for each selected area.</Text>
            {activeAreas.length === 0 ? (
              <Text style={s.muted}>No active service areas available.</Text>
            ) : (
              <View style={s.chipRow}>
                {activeAreas.map(area => {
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
        </>}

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
            {submitting ? 'Saving…' : editingId ? 'Save Changes' : assignAfter === '1' ? 'Create Schedule & Assign Collector' : 'Create Schedule'}
          </Text>
        </Pressable>
      </FormModal>
    </>
  );
}
