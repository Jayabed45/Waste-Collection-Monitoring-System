import { useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';
import { useLocalSearchParams } from 'expo-router';
import { supabase } from '@/backend/supabase';
import { backgroundTrackingActive, startBackgroundTracking, stopBackgroundTracking } from '../data/backgroundTracking';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';

import { Card } from '@/shared/components/Card';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { SummaryRow } from '@/shared/components/SummaryRow';
import { TrackingPreview } from '@/shared/components/TrackingPreview';
import { styles as base } from '@/shared/styles/portal.styles';
import { useCollectorData } from '../data/useCollectorData';
import { styles as c } from '../styles/collector.styles';

type ActivePhase = 'active' | 'paused' | 'completed';
type TripPhase = 'idle' | ActivePhase;
type StopOutcome = 'collected' | 'missed' | 'skipped';
type GpsState = 'standby' | 'requesting' | 'streaming' | 'denied' | 'error';

function formatElapsed(seconds: number) {
  const hrs = String(Math.floor(seconds / 3600)).padStart(2, '0');
  const mins = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}

export default function ActiveCollectionScreen() {
  const { assignmentId: routeParamId } = useLocalSearchParams<{ assignmentId?: string }>();
  const {
    assignments,
    activeTrip,
    logs,
    residences,
    truckLocations,
    primaryTruck,
    startTrip,
    setTripStatus,
    sendGpsPing,
    logStop,
  } = useCollectorData();

  const [selectedAssignmentId, setSelectedAssignmentId] = useState('');
  const [selectedResidenceId, setSelectedResidenceId] = useState('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [stopNote, setStopNote] = useState('');
  const [gpsState, setGpsState] = useState<GpsState>('standby');
  const [gpsNote, setGpsNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  const sendGpsPingRef = useRef(sendGpsPing);
  useEffect(() => {
    sendGpsPingRef.current = sendGpsPing;
  }, [sendGpsPing]);

  const phase: TripPhase = activeTrip ? (activeTrip.status === 'paused' ? 'paused' : 'active') : 'idle';
  const unstartedAssignments = assignments.filter(item => !item.trip);
  const targetAssignmentId = activeTrip?.assignment_id ?? (selectedAssignmentId || routeParamId);
  const selectedAssignment =
    assignments.find(item => item.id === targetAssignmentId) ??
    unstartedAssignments[0] ??
    assignments[0] ??
    null;

  const canStartSelected = Boolean(selectedAssignment && !selectedAssignment.trip);

  const routeId = selectedAssignment?.route?.id;
  const [plan, setPlan] = useState<{
    routeId: string; ids: string[]; path: { latitude: number; longitude: number }[];
  } | null>(null);
  const [routeError, setRouteError] = useState(false);
  useEffect(() => {
    let current = true;
    if (routeId && supabase) {
      void supabase.rpc('collector_itinerary', { target_route: routeId }).maybeSingle().then(({ data, error }) => {
        if (!current) return;
        setRouteError(Boolean(error));
        setPlan(data ? { routeId, ids: data.stop_ids, path: (data.path?.coordinates ?? [])
          .map(([longitude, latitude]) => ({ latitude, longitude })) } : null);
      });
    }
    return () => { current = false; };
  }, [routeId]);
  const itinerary = plan?.routeId === routeId ? plan : null;
  const order = new Map(itinerary?.ids.map((id, index) => [id, index]));
  const areaResidences = residences.filter(res => res.area_id === selectedAssignment?.area?.id)
    .sort((a, b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity) ||
      a.address.localeCompare(b.address) || a.id.localeCompare(b.id));
  const stopMarkers = areaResidences.map((res, i) => ({
    id: res.id, latitude: res.latitude, longitude: res.longitude, title: (i + 1) + '. ' + res.address, kind: 'home' as const,
  }));
  const path = itinerary?.path.length ? itinerary.path : stopMarkers;
  const tripId = activeTrip?.id;
  const truckId = activeTrip?.truck_id;
  const [backgroundTrip, setBackgroundTrip] = useState('');
  const background = Boolean(tripId && backgroundTrip === tripId && phase === 'active');
  useEffect(() => {
    let current = true;
    if (tripId && phase === 'active') void backgroundTrackingActive(tripId).then(enabled => {
      if (current && enabled) setBackgroundTrip(tripId);
    }).catch(() => {});
    return () => { current = false; };
  }, [tripId, phase]);

  async function enableBackground() {
    if (!tripId) return;
    setBusy(true);
    try {
      if (await startBackgroundTracking(tripId)) {
        setBackgroundTrip(tripId);
        setGpsNote('');
      } else setGpsNote('Allow background location in device settings to share while the screen is locked.');
    } catch (error) {
      setGpsNote(error instanceof Error ? error.message : 'Could not start background tracking.');
    } finally { setBusy(false); }
  }
  const activeResidence =
    areaResidences.find(res => res.id === selectedResidenceId) ?? areaResidences[0] ?? null;

  const activeLocation =
    truckLocations.find(loc => activeTrip && loc.trip_id === activeTrip.id) ?? null;
  const tripLogs = activeTrip ? logs.filter(log => log.trip_id === activeTrip.id) : logs.slice(0, 5);
  const residenceAddressById = new Map(residences.map(r => [r.id, r.address]));

  // Real-time elapsed timer synced to DB started_at
  useEffect(() => {
    if (phase !== 'active' || !activeTrip) return;
    const syncElapsed = () => {
      const startedMs = new Date(activeTrip.started_at).getTime();
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedMs) / 1000)));
    };
    syncElapsed();
    const timer = setInterval(syncElapsed, 1000);
    return () => clearInterval(timer);
  }, [phase, activeTrip]);

  // Automatic real-time device/browser GPS streaming while trip is active
  useEffect(() => {
    if (phase !== 'active' || !tripId || !truckId || background) return;
    const ids = { tripId, truckId };

    let cancelled = false;
    let subscription: Location.LocationSubscription | null = null;


    async function publishFix(coords: Location.LocationObjectCoords) {
      if (cancelled) return;
      try {
        await sendGpsPingRef.current({
          ...ids,
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
          speed: coords.speed,
          heading: coords.heading,
        });
        if (!cancelled) {
          setGpsState('streaming');
          setGpsNote('');
        }
      } catch (err) {
        if (!cancelled) {
          setGpsState('error');
          setGpsNote(err instanceof Error ? err.message : 'Could not publish GPS.');
        }
      }
    }

    async function startWatching() {
      setGpsState('requesting');
      setGpsNote('');
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (cancelled) return;
        if (perm.status !== 'granted') {
          setGpsState('denied');
          setGpsNote('Enable location permission to stream live GPS.');
          return;
        }

        const current = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        await publishFix(current.coords);

        if (cancelled) return;
        subscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: 5000,
            distanceInterval: 10,
          },
          loc => {
            void publishFix(loc.coords);
          },
        );
      } catch (err) {
        if (!cancelled) {
          setGpsState('error');
          setGpsNote(err instanceof Error ? err.message : 'GPS unavailable on this device.');
        }
      }
    }

    void startWatching();

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [phase, tripId, truckId, background]);

  async function handleTransition(next: ActivePhase) {
    if (!selectedAssignment) {
      setFeedback({ text: 'Select an assigned route first.', isError: true });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      if (next === 'active' && !activeTrip) {
        if (selectedAssignment.trip) {
          setFeedback({ text: 'This assignment already has a recorded trip.', isError: true });
          return;
        }
        await startTrip(selectedAssignment.id, selectedAssignment.truck_id);
        setFeedback({ text: 'Collection trip started — live GPS enabled.', isError: false });
      } else if (activeTrip) {
        await setTripStatus(activeTrip.id, next);
        if (next !== 'active') {
          setBackgroundTrip('');
          setGpsState('standby');
          await stopBackgroundTracking();
        }
        if (next === 'completed') {
          setSelectedAssignmentId('');
          setSelectedResidenceId('');
        }
        setFeedback({
          text:
            next === 'completed'
              ? 'Mission completed! Ready for next assignment.'
              : next === 'paused'
                ? 'Collection route paused.'
                : 'Collection route resumed.',
          isError: false,
        });
      }
    } catch (error) {
      setFeedback({
        text: error instanceof Error ? error.message : 'Could not update collection trip.',
        isError: true,
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleManualSyncGps() {
    if (!activeTrip || activeTrip.status !== 'active') {
      setFeedback({ text: 'Start or resume the trip to sync GPS.', isError: true });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        setGpsState('denied');
        setFeedback({ text: 'Location permission denied.', isError: true });
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      await sendGpsPing({
        truckId: activeTrip.truck_id,
        tripId: activeTrip.id,
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        speed: pos.coords.speed,
        heading: pos.coords.heading,
      });
      setGpsState('streaming');
      setGpsNote('');
      setFeedback({ text: 'Live GPS position synced.', isError: false });
    } catch (error) {
      setGpsState('error');
      setFeedback({
        text: error instanceof Error ? error.message : 'Could not read device GPS.',
        isError: true,
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleRecordStop(status: StopOutcome) {
    if (!activeTrip) {
      setFeedback({ text: 'Start a collection trip before logging stops.', isError: true });
      return;
    }
    if (!activeResidence) {
      setFeedback({ text: 'No registered residence found in this service area.', isError: true });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await logStop({
        tripId: activeTrip.id,
        residenceId: activeResidence.id,
        status,
        remarks: stopNote,
      });
      setStopNote('');
      setFeedback({ text: `Logged "${activeResidence.address}" as ${status}.`, isError: false });
    } catch (error) {
      setFeedback({
        text: error instanceof Error ? error.message : 'Could not record stop check-in.',
        isError: true,
      });
    } finally {
      setBusy(false);
    }
  }

  const gpsBadgeLabel =
    phase !== 'active'
      ? 'GPS STANDBY'
      : background ? 'BACKGROUND GPS' : gpsState === 'streaming'
        ? 'GPS LIVE'
        : gpsState === 'requesting'
          ? 'ACQUIRING GPS'
          : gpsState === 'denied'
            ? 'GPS BLOCKED'
            : activeLocation
              ? 'GPS LOCKED'
              : 'ROUTE LIVE';

  return (
    <>
      <View
        style={[
          c.dispatchHero,
          phase === 'paused' && c.dispatchPaused,
          phase === 'idle' && c.dispatchIdle,
        ]}
      >
        <View style={c.heroTop}>
          <Text style={c.heroEyebrow}>Active Shift Console</Text>
          <View style={c.heroPill}>
            <View style={c.heroDot} />
            <Text style={c.heroPillText}>{phase}</Text>
          </View>
        </View>
        <Text style={c.heroTimer}>{phase === 'idle' ? '00:00:00' : formatElapsed(elapsedSeconds)}</Text>
        <Text style={c.heroTitle}>
          {selectedAssignment?.route?.route_name ?? 'No Assignment Selected'}
        </Text>
        <Text style={c.heroSub}>
          {[
            selectedAssignment?.area?.name,
            selectedAssignment?.truck
              ? `Truck ${selectedAssignment.truck.truck_number} (${selectedAssignment.truck.plate_number})`
              : primaryTruck
                ? `Truck ${primaryTruck.truck_number}`
                : null,
          ]
            .filter(Boolean)
            .join(' · ') || 'Assign a route to begin collection'}
        </Text>

        <View style={base.row}>
          {phase === 'idle' && (
            <Pressable
              accessibilityRole="button"
              disabled={busy || !canStartSelected}
              onPress={() => handleTransition('active')}
              style={({ pressed }) => [
                c.heroCta,
                { flex: 1 },
                (pressed || busy || !canStartSelected) && base.buttonPressed,
              ]}
            >
              <Text style={c.heroCtaText}>
                {selectedAssignment?.trip
                  ? `Shift ${selectedAssignment.trip.status}`
                  : 'Start Collection'}
              </Text>
            </Pressable>
          )}
          {phase === 'active' && (
            <>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => handleTransition('paused')}
                style={({ pressed }) => [c.actionPause, (pressed || busy) && base.buttonPressed]}
              >
                <Text style={c.actionTextWhite}>Pause Shift</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => handleTransition('completed')}
                style={({ pressed }) => [c.actionComplete, (pressed || busy) && base.buttonPressed]}
              >
                <Text style={c.actionTextWhite}>Complete Route</Text>
              </Pressable>
            </>
          )}
          {phase === 'paused' && (
            <>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => handleTransition('active')}
                style={({ pressed }) => [c.heroCta, { flex: 1 }, (pressed || busy) && base.buttonPressed]}
              >
                <Text style={c.heroCtaText}>Resume</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => handleTransition('completed')}
                style={({ pressed }) => [c.actionComplete, (pressed || busy) && base.buttonPressed]}
              >
                <Text style={c.actionTextWhite}>Complete Route</Text>
              </Pressable>
            </>
          )}
        </View>
        {feedback ? (
          <Text style={{ color: feedback.isError ? '#fde8e4' : '#e2f0e5', fontSize: 12 }}>
            {feedback.text}
          </Text>
        ) : null}
      </View>

      <Card title="Live GPS Telemetry">
        <TrackingPreview
          path={path}
          markers={[
            ...(activeLocation
              ? [
                  {
                    id: `truck-${activeLocation.truck_id}`,
                    latitude: activeLocation.latitude,
                    longitude: activeLocation.longitude,
                    title: primaryTruck ? `Truck ${primaryTruck.truck_number}` : 'Active Truck',
                    subtitle: `Updated ${new Date(activeLocation.updated_at).toLocaleTimeString()}`,
                    kind: 'truck' as const,
                  },
                ]
              : []),
            ...stopMarkers,
          ]}
          message={
            activeLocation
              ? `Lat ${activeLocation.latitude.toFixed(5)}, Lng ${activeLocation.longitude.toFixed(5)} · ${new Date(activeLocation.updated_at).toLocaleTimeString()}`
              : phase === 'active'
                ? 'Acquiring live GPS fix from device…'
                : 'Start collection to stream live GPS automatically.'
          }
        >
          <View style={c.gpsBadgeOverlay}>
            <View style={c.heroDot} />
            <Text style={c.gpsBadgeText}>{gpsBadgeLabel}</Text>
          </View>
        </TrackingPreview>

        {routeError && <Text style={base.errorText}>Route geometry unavailable. Showing stops in address order.</Text>}
        {Platform.OS !== 'web' && phase === 'active' && (
          <Pressable accessibilityRole="button" disabled={busy || background} onPress={enableBackground} style={base.secondaryButton}>
            <Text style={base.secondaryButtonText}>{background ? 'Background GPS enabled' : 'Enable background GPS'}</Text>
          </Pressable>
        )}
        {!!gpsNote && <Text style={base.errorText}>{gpsNote}</Text>}

        <Pressable
          accessibilityRole="button"
          disabled={busy || phase !== 'active'}
          onPress={handleManualSyncGps}
          style={({ pressed }) => [
            base.secondaryButton,
            (pressed || busy || phase !== 'active') && base.buttonPressed,
          ]}
        >
          <Text style={base.secondaryButtonText}>Sync Current GPS Now</Text>
        </Pressable>
        <SummaryRow
          label="Started at"
          value={activeTrip ? new Date(activeTrip.started_at).toLocaleTimeString() : 'Not started'}
          last
        />
      </Card>

      {assignments.length > 1 && phase === 'idle' && (
        <Card title="Select Assigned Route">
          <View style={base.chipRow}>
            {assignments.map(item => {
              const selected = item.id === selectedAssignment?.id;
              const done = Boolean(item.trip);
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  onPress={() => setSelectedAssignmentId(item.id)}
                  style={[base.chip, selected && base.chipSelected, done && { opacity: 0.6 }]}
                >
                  <Text style={[base.chipText, selected && base.chipTextSelected]}>
                    {item.route?.route_name ?? item.schedule?.collection_date ?? 'Assignment'}
                    {done ? ` (${item.trip?.status})` : ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>
      )}

      <Card title="Stop Check-In Logger">
        {areaResidences.length === 0 ? (
          <Text style={base.muted}>No registered residences found in this service area yet.</Text>
        ) : (
          <>
            <Text style={base.fieldLabel}>Select household stop</Text>
            <View style={base.chipRow}>
              {areaResidences.map((res, index) => {
                const selected = res.id === activeResidence?.id;
                return (
                  <Pressable
                    key={res.id}
                    accessibilityRole="button"
                    onPress={() => setSelectedResidenceId(res.id)}
                    style={[base.chip, selected && base.chipSelected]}
                  >
                    <Text style={[base.chipText, selected && base.chipTextSelected]}>{index + 1}. {res.address}</Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              accessibilityLabel="Stop remarks"
              placeholder="Remarks (optional)"
              placeholderTextColor="#616561"
              value={stopNote}
              onChangeText={setStopNote}
              style={base.textInput}
            />
            <View style={c.stopBtnRow}>
              <Pressable
                accessibilityRole="button"
                disabled={busy || !activeTrip}
                onPress={() => handleRecordStop('collected')}
                style={({ pressed }) => [c.stopBtnCollected, (pressed || busy) && base.buttonPressed]}
              >
                <Text style={{ color: '#146525', fontWeight: '700', fontSize: 13 }}>✓ Collected</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busy || !activeTrip}
                onPress={() => handleRecordStop('missed')}
                style={({ pressed }) => [c.stopBtnMissed, (pressed || busy) && base.buttonPressed]}
              >
                <Text style={{ color: '#853825', fontWeight: '700', fontSize: 13 }}>✕ Missed</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busy || !activeTrip}
                onPress={() => handleRecordStop('skipped')}
                style={({ pressed }) => [c.stopBtnSkipped, (pressed || busy) && base.buttonPressed]}
              >
                <Text style={{ color: '#405046', fontWeight: '700', fontSize: 13 }}>⏭ Skipped</Text>
              </Pressable>
            </View>
          </>
        )}

        {tripLogs.length > 0 && (
          <View style={{ marginTop: 4 }}>
            {tripLogs.slice(0, 6).map((stop, index) => (
              <View
                key={stop.id}
                style={[base.line, index === Math.min(tripLogs.length, 6) - 1 && base.lineLast]}
              >
                <Text style={base.label}>
                  {residenceAddressById.get(stop.residence_id) ?? 'Residence'} ·{' '}
                  {new Date(stop.collected_at).toLocaleTimeString()}
                </Text>
                <StatusBadge status={stop.status} />
              </View>
            ))}
          </View>
        )}
      </Card>
    </>
  );
}

