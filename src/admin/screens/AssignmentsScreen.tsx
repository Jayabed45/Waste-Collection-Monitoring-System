import { Link, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { AssignmentFull } from '@/backend/services/admin.service';
import { TrackingPreview } from '@/shared/components/TrackingPreview';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { buildTrackingRoutePath, filterRouteResidences } from '@/shared/utils/residenceFilters';
import { formatPhilippinesWallTime, philippinesDateISO, philippinesScheduleEnd } from '@/shared/utils/philippinesTime';
import { Card } from '../components/Card';
import { FormModal } from '../components/FormModal';
import { PageHeading } from '../components/PageHeading';
import { useAdminOperations } from '../data/useAdminOperations';
import { usePhase1 } from '../data/usePhase1';
import { styles as s } from '../styles/admin.styles';

export default function AssignmentsScreen() {
  const { scheduleId, scheduleIds } = useLocalSearchParams<{ scheduleId?: string; scheduleIds?: string }>();
  const { collectors, trucks, routes, assignments, loading, failed, addAssignment, editAssignment, removeAssignment } =
    usePhase1();
  const { schedules, residences, completedTrips } = useAdminOperations();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [feedback, setFeedback] = useState('');
  const [listError, setListError] = useState('');
  const initialScheduleIds = scheduleIds
    ? scheduleIds.split(',').filter(Boolean)
    : scheduleId ? [scheduleId] : [];
  const [modalOpen, setModalOpen] = useState(initialScheduleIds.length > 0);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [form, setForm] = useState({
    schedule_ids: initialScheduleIds,
    collector_id: '',
    truck_id: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [multiAreaConfirmed, setMultiAreaConfirmed] = useState(Boolean(scheduleIds));

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const completedScheduleIds = new Set(assignments
    .filter(assignment => assignment.scheduleStatus === 'completed' || assignment.tripStatus === 'completed')
    .map(assignment => assignment.schedule_id));
  completedTrips.forEach(trip => completedScheduleIds.add(trip.scheduleId));
  const todayIso = philippinesDateISO();
  const upcomingSchedules = schedules.filter(sc =>
    sc.status === 'scheduled' &&
    sc.collection_date >= todayIso &&
    philippinesScheduleEnd(sc.collection_date, sc.end_time).getTime() > nowMs &&
    !completedScheduleIds.has(sc.id),
  );
  const eligibleScheduleIds = new Set(upcomingSchedules.map(schedule => schedule.id));
  const selectedSchedules = schedules.filter(sc => form.schedule_ids.includes(sc.id) && eligibleScheduleIds.has(sc.id));
  const pinnedStopMap = new Map<string, (typeof residences)[number]>();
  for (const sc of selectedSchedules) {
    const scRoute = routes.find(r => r.id === sc.route_id);
    const stops = filterRouteResidences(residences, {
      areaId: scRoute?.area_id,
      areaName: scRoute?.areaName ?? sc.areaName,
      barangays: scRoute?.barangays,
    });
    for (const st of stops) pinnedStopMap.set(st.id, st);
  }
  const selectedPinnedStops = [...pinnedStopMap.values()];
  const selectedAreaNames = [...new Set(selectedSchedules.flatMap(sc => {
    const route = routes.find(r => r.id === sc.route_id);
    return route?.barangays?.length ? route.barangays : [route?.areaName ?? sc.areaName].filter(Boolean);
  }))];
  const selectedStopMarkers = selectedPinnedStops.map((stop, index) => ({
    id: stop.id,
    latitude: stop.latitude,
    longitude: stop.longitude,
    title: `${index + 1}. ${stop.address}`,
    subtitle: stop.residentName,
    kind: 'home' as const,
  }));
  const selectedRoutePath = buildTrackingRoutePath([], selectedPinnedStops);
  const currentAssignments = assignments.filter(
    assignment => assignment.scheduleStatus !== 'completed' && assignment.tripStatus !== 'completed',
  );

  // Prevent duplicate resources on the exact same schedule. A collector or truck
  // may cover different areas whose schedule windows overlap.
  const conflictingAssignments = assignments.filter(a => {
    if (editingId && a.id === editingId) return false;
    return form.schedule_ids.includes(a.schedule_id);
  });

  const busyCollectorIds = new Set(conflictingAssignments.map(a => a.collector_id));
  const busyTruckIds = new Set(conflictingAssignments.map(a => a.truck_id));

  function conflictReason(items: AssignmentFull[]) {
    return items.map(item => `${item.routeName} · ${item.collectionDate}${item.startTime
      ? ` ${formatPhilippinesWallTime(item.startTime)}–${formatPhilippinesWallTime(item.endTime)} PHT`
      : ''}`).join(', ');
  }

  function openCreate() {
    setEditingId(null);
    setFormError('');
    setMultiAreaConfirmed(false);
    setForm({ schedule_ids: [], collector_id: '', truck_id: '' });
    setModalOpen(true);
  }

  function startEdit(a: AssignmentFull) {
    setEditingId(a.id);
    setFormError('');
    setFeedback('');
    setMultiAreaConfirmed(false);
    setForm({
      schedule_ids: [a.schedule_id],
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

  function selectSchedule(id: string) {
    setMultiAreaConfirmed(false);
    setForm(f => {
      const validIds = f.schedule_ids.filter(scheduleId => eligibleScheduleIds.has(scheduleId));
      const nextIds = editingId
        ? [id]
        : validIds.includes(id)
          ? validIds.filter(item => item !== id)
          : [...validIds, id];
      return {
        ...f,
        schedule_ids: nextIds,
      };
    });
  }

  async function handleSubmit() {
    setFormError('');
    setFeedback('');
    if (form.schedule_ids.length === 0) { setFormError('Select at least one route schedule.'); return; }
    if (form.schedule_ids.some(id => !upcomingSchedules.some(schedule => schedule.id === id))) {
      setFormError('Remove completed or past schedules and select an upcoming schedule.');
      return;
    }
    if (!form.collector_id) { setFormError('Select an available collector.'); return; }
    if (!form.truck_id) { setFormError('Select an available truck.'); return; }
    if (!editingId && selectedAreaNames.length > 1 && !multiAreaConfirmed) {
      setMultiAreaConfirmed(true);
      return;
    }

    setSubmitting(true);
    try {
      if (editingId) {
        await editAssignment(editingId, {
          schedule_id: form.schedule_ids[0],
          collector_id: form.collector_id,
          truck_id: form.truck_id,
        });
        setFeedback('Assignment updated.');
      } else {
        for (const sid of form.schedule_ids) {
          await addAssignment({
            schedule_id: sid,
            collector_id: form.collector_id,
            truck_id: form.truck_id,
          });
        }
        setFeedback(
          form.schedule_ids.length > 1
            ? `${form.schedule_ids.length} route assignments created successfully.`
            : 'Assignment created successfully.',
        );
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

      <Card title={`Current Assignments (${currentAssignments.length})`} action="+ Assign" onPress={openCreate}>
        {loading && currentAssignments.length === 0 ? (
          <Text style={s.muted}>Loading…</Text>
        ) : failed ? (
          <Text style={s.errorText}>Could not load assignments.</Text>
        ) : currentAssignments.length === 0 ? (
          <Text style={s.muted}>No current assignments. Completed assignments remain in collection history.</Text>
        ) : (
          currentAssignments.map((a, i) => {
            const busy = busyId === a.id;
            const isCompleted = a.scheduleStatus === 'completed' || a.tripStatus === 'completed';
            const sched = schedules.find(sc => sc.id === a.schedule_id);
            const route = sched ? routes.find(r => r.id === sched.route_id) : undefined;
            const nextCollectionDate = sched
              ? (() => {
                  const [year, month, day] = sched.collection_date.split('-').map(Number);
                  const next = new Date(year, month - 1, day + 1);
                  return [next.getFullYear(), String(next.getMonth() + 1).padStart(2, '0'), String(next.getDate()).padStart(2, '0')].join('-');
                })()
              : undefined;
            const pinnedStops = filterRouteResidences(residences, {
              areaId: route?.area_id,
              areaName: route?.areaName ?? sched?.areaName,
              barangays: route?.barangays,
            });
            return (
              <View key={a.id} style={[s.listItem, i === currentAssignments.length - 1 && s.lineLast]}>
                <View style={s.spread}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.itemTitle}>{a.collectorName}</Text>
                    <Text style={s.muted}>
                      {a.truckNumber} · {a.routeName}
                    </Text>
                    <Text style={s.muted}>
                      {a.collectionDate}
                      {a.startTime && a.endTime
                        ? ` (${formatPhilippinesWallTime(a.startTime)}–${formatPhilippinesWallTime(a.endTime)} PHT)`
                        : ''}
                    </Text>
                    <Text style={s.muted}>
                      {pinnedStops.length} pinned {pinnedStops.length === 1 ? 'residence' : 'residences'}
                      {pinnedStops.length > 0 ? `: ${pinnedStops.slice(0, 2).map(p => p.address).join(', ')}${pinnedStops.length > 2 ? ` +${pinnedStops.length - 2} more` : ''}` : ''}
                    </Text>
                  </View>
                  <StatusBadge status={a.tripStatus ?? a.scheduleStatus} />
                </View>
                <View style={s.spread}>
                  {isCompleted ? (
                    <View style={{ gap: 4 }}>
                      <Text style={s.muted}>Mission completed · {a.collectorName} · Truck {a.truckNumber}</Text>
                      {sched && (
                        <Link
                          style={s.link}
                          href={{
                            pathname: '/admin/schedules',
                            params: {
                              routeId: sched.route_id,
                              repeatDate: nextCollectionDate,
                              repeatStart: sched.start_time,
                              repeatEnd: sched.end_time,
                            },
                          }}
                        >
                          Schedule this route again ›
                        </Link>
                      )}
                    </View>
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
        <Text style={s.fieldLabel}>
          {editingId
            ? '1. Select Schedule'
            : `1. Select Route Schedules (${form.schedule_ids.filter(id => eligibleScheduleIds.has(id)).length} selected)`}
        </Text>
        {upcomingSchedules.length === 0 ? (
          <Text style={s.muted}>No upcoming schedules. Create a schedule first.</Text>
        ) : (
          <View style={s.chipRow}>
            {upcomingSchedules.map(sc => {
              const selected = form.schedule_ids.includes(sc.id);
              return (
                <Pressable
                  key={sc.id}
                  accessibilityRole={editingId ? 'radio' : 'checkbox'}
                  accessibilityState={{ checked: selected }}
                  onPress={() => selectSchedule(sc.id)}
                  style={[s.chip, selected && s.chipSelected]}
                >
                  <Text style={[s.chipText, selected && s.chipTextSelected]}>
                    {sc.routeName} · {sc.collection_date} ({formatPhilippinesWallTime(sc.start_time)}–{formatPhilippinesWallTime(sc.end_time)} PHT)
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        {selectedSchedules.length > 0 && (
          <View style={{ gap: 4, paddingVertical: 6 }}>
            <Text style={s.fieldLabel}>
              Pinned Resident Pickup Locations ({selectedPinnedStops.length})
            </Text>
            {selectedPinnedStops.length === 0 ? (
              <Text style={s.muted}>No pinned locations registered by residences for this route yet.</Text>
            ) : (
              <>
                <Text style={s.muted}>The green line connects these pickup pins in suggested collection order.</Text>
                <TrackingPreview height={210} path={selectedRoutePath} markers={selectedStopMarkers}
                  message={`${selectedPinnedStops.length} pickup ${selectedPinnedStops.length === 1 ? 'location' : 'locations'} across ${selectedAreaNames.length || 1} ${selectedAreaNames.length === 1 ? 'area' : 'areas'}`} />
                {selectedPinnedStops.slice(0, 8).map((stop, index) => (
                <Text key={stop.id} style={s.muted}>
                  • {stop.residentName} — {stop.address} ({stop.latitude.toFixed(4)}, {stop.longitude.toFixed(4)})
                </Text>
                ))}
              </>
            )}
            {selectedPinnedStops.length > 8 && (
              <Text style={s.muted}>+{selectedPinnedStops.length - 8} more pinned residences</Text>
            )}
          </View>
        )}

        {selectedAreaNames.length > 1 && (
          <View style={{ gap: 5, padding: 10, borderRadius: 10, backgroundColor: '#fdf3dc' }}>
            <Text style={s.fieldLabel}>Multiple service areas selected</Text>
            <Text style={s.muted}>
              This assigns {form.schedule_ids.length} route schedules across {selectedAreaNames.length} areas to the same collector. Different area schedules may overlap. The collector can open each assignment separately, and its stop logger shows locations for the selected route only.
            </Text>
            <Text style={s.muted}>{selectedAreaNames.join(' · ')}</Text>
            {multiAreaConfirmed && <Text style={s.successText}>Confirmed. Press below to create these assignments.</Text>}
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
                  accessibilityHint={conflict ? `Already assigned: ${conflictReason(conflictingAssignments.filter(a => a.collector_id === c.id))}` : undefined}
                >
                  <Text style={[s.chipText, selected && s.chipTextSelected]}>
                    {c.full_name}{conflict ? ` · Busy: ${conflictReason(conflictingAssignments.filter(a => a.collector_id === c.id))}` : ''}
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
                  accessibilityHint={conflict ? `Already assigned: ${conflictReason(conflictingAssignments.filter(a => a.truck_id === t.id))}` : undefined}
                >
                  <Text style={[s.chipText, selected && s.chipTextSelected]}>
                    {t.truck_number}{conflict ? ` · In Use: ${conflictReason(conflictingAssignments.filter(a => a.truck_id === t.id))}` : ''}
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
            {submitting
              ? 'Saving…'
              : editingId
                ? 'Save Reassignment'
                : form.schedule_ids.length === 0
                  ? 'Select a Route Schedule'
                  : !form.collector_id
                    ? 'Select an Available Collector'
                    : !form.truck_id
                      ? 'Select an Available Truck'
                : selectedAreaNames.length > 1 && !multiAreaConfirmed
                  ? `Confirm ${selectedAreaNames.length} Areas`
                : form.schedule_ids.length > 1
                  ? `Assign ${form.schedule_ids.length} Routes`
                  : 'Create Assignment'}
          </Text>
        </Pressable>
      </FormModal>
    </>
  );
}
