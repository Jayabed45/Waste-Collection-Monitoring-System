import { useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { supabase } from '@/backend/supabase';
import { backgroundTrackingActive, startBackgroundTracking, stopBackgroundTracking } from '../data/backgroundTracking';
import { Platform, Pressable, Text, View } from 'react-native';

import { Card } from '@/shared/components/Card';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { SummaryRow } from '@/shared/components/SummaryRow';
import { TrackingPreview } from '@/shared/components/TrackingPreview';
import { buildTrackingRoutePath, filterRouteResidences } from '@/shared/utils/residenceFilters';
import { styles as base } from '@/shared/styles/portal.styles';
import { useCollectorData } from '../data/useCollectorData';
import { styles as c } from '../styles/collector.styles';
import { formatPhilippinesTime, philippinesScheduleEnd, philippinesScheduleStart } from '@/shared/utils/philippinesTime';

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

function getStartAvailability(schedule: { collection_date: string; start_time: string } | null) {
  if (!schedule) return { allowed: true, message: '' };
  const startsAt = philippinesScheduleStart(schedule.collection_date, schedule.start_time);
  const now = new Date();
  if (now < startsAt) {
    return {
      allowed: false,
      message: `Available ${schedule.collection_date} at ${schedule.start_time.slice(0, 5)} PHT`,
    };
  }
  return { allowed: true, message: '' };
}

export default function ActiveCollectionScreen() {
  const { assignmentId: routeParamId } = useLocalSearchParams<{ assignmentId?: string }>();
  const {
    assignments,
    activeTrip,
    logs,
    residences,
    failed: dataFailed,
    loadError,
    truckLocations,
    primaryTruck,
    startTrip,
    setTripStatus,
    sendGpsPing,
    logStop,
  } = useCollectorData();

  const [selectedAssignmentId, setSelectedAssignmentId] = useState('');
  const [selectedAssignmentIds, setSelectedAssignmentIds] = useState<string[]>([]);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [gpsState, setGpsState] = useState<GpsState>('standby');
  const [gpsNote, setGpsNote] = useState('');
  const [gpsSuppressed, setGpsSuppressed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  const gpsSuppressedRef = useRef(false);
  const sendGpsPingRef = useRef(sendGpsPing);
  const logStopRef = useRef(logStop);
  const setTripStatusRef = useRef(setTripStatus);
  const autoFinalizeTripRef = useRef<string | null>(null);
  const autoFinalizeContextRef = useRef<{
    tripId: string | null;
    canFinalize: boolean;
    deadlineMs: number | null;
    remainingResidenceIds: string[];
  }>({ tripId: null, canFinalize: false, deadlineMs: null, remainingResidenceIds: [] });
  useEffect(() => {
    sendGpsPingRef.current = sendGpsPing;
  }, [sendGpsPing]);
  useEffect(() => {
    logStopRef.current = logStop;
    setTripStatusRef.current = setTripStatus;
  }, [logStop, setTripStatus]);

  const phase: TripPhase = activeTrip ? (activeTrip.status === 'paused' ? 'paused' : 'active') : 'idle';
  const selectableAssignments = assignments.filter(item =>
    item.trip?.status !== 'completed' && item.trip?.status !== 'cancelled' &&
    item.schedule?.status !== 'completed' && item.schedule?.status !== 'cancelled',
  );
  const unstartedAssignments = selectableAssignments.filter(item => !item.trip);
  const allRoutesView = phase === 'idle' && selectableAssignments.length > 1 && selectedAssignmentId === '__all__';
  const targetAssignmentId = activeTrip?.assignment_id ??
    (selectedAssignmentId && selectedAssignmentId !== '__all__' ? selectedAssignmentId : routeParamId);
  const selectedAssignment =
    selectableAssignments.find(item => item.id === targetAssignmentId) ??
    unstartedAssignments[0] ??
    selectableAssignments[0] ??
    null;
  const liveSelectedAssignmentIds = selectedAssignmentIds.filter(id =>
    selectableAssignments.some(item => item.id === id),
  );
  const selectedMapAssignmentIds = activeTrip
    ? [...new Set([activeTrip.assignment_id, ...liveSelectedAssignmentIds])]
    : allRoutesView
    ? selectableAssignments.map(item => item.id)
    : selectedAssignmentIds.some(id => selectableAssignments.some(item => item.id === id))
      ? selectedAssignmentIds.filter(id => selectableAssignments.some(item => item.id === id))
      : selectedAssignment ? [selectedAssignment.id] : [];
  const mapAssignments = selectableAssignments.filter(item => selectedMapAssignmentIds.includes(item.id));

  const startAvailability = getStartAvailability(selectedAssignment?.schedule ?? null);
  const canStartSelected = Boolean(selectedAssignment && !selectedAssignment.trip && startAvailability.allowed);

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
  const selectedRouteResidences = filterRouteResidences(residences, {
    areaId: selectedAssignment?.area?.id ?? selectedAssignment?.route?.area_id,
    areaName: selectedAssignment?.area?.name,
    barangays: selectedAssignment?.route?.barangays,
  }).sort(
    (a, b) =>
      (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity) ||
      a.address.localeCompare(b.address) ||
      a.id.localeCompare(b.id),
  );
  const mapResidenceById = new Map<string, { residence: (typeof residences)[number]; areaName: string | null }>();
  for (const item of mapAssignments) {
    for (const residence of filterRouteResidences(residences, {
      areaId: item.area?.id ?? item.route?.area_id,
      areaName: item.area?.name,
      barangays: item.route?.barangays,
    })) {
      if (!mapResidenceById.has(residence.id)) {
        mapResidenceById.set(residence.id, { residence, areaName: item.area?.name ?? null });
      }
    }
  }
  const selectedMapResidenceItems = [...mapResidenceById.values()];
  const selectedMapResidences = selectedMapResidenceItems.map(item => item.residence);
  const loggerResidenceItems = allRoutesView || mapAssignments.length > 1
    ? selectedMapResidenceItems
    : selectedRouteResidences.map(residence => ({ residence, areaName: selectedAssignment?.area?.name ?? null }));
  const tripLogs = activeTrip ? logs.filter(log => log.trip_id === activeTrip.id) : [];
  const loggedResidenceIds = new Set(tripLogs.map(log => log.residence_id).filter((id): id is string => Boolean(id)));
  const activeSchedule = selectedAssignment?.schedule ?? null;
  useEffect(() => {
    autoFinalizeContextRef.current = {
      tripId: activeTrip?.id ?? null,
      canFinalize: Boolean(activeTrip && (activeTrip.status === 'active' || activeTrip.status === 'paused') && activeSchedule),
      deadlineMs: activeSchedule
        ? philippinesScheduleEnd(activeSchedule.collection_date, activeSchedule.end_time).getTime()
        : null,
      remainingResidenceIds: activeTrip
        ? selectedRouteResidences.filter(residence => !loggedResidenceIds.has(residence.id)).map(residence => residence.id)
        : [],
    };
  });
  const completedLoggerStopCount = loggerResidenceItems.filter(item => loggedResidenceIds.has(item.residence.id)).length;
  const nextLoggerResidence = loggerResidenceItems.find(item => !loggedResidenceIds.has(item.residence.id));
  const areaResidences = allRoutesView || mapAssignments.length > 1 ? selectedMapResidences : selectedRouteResidences;
  const stopMarkers = selectedMapResidences.map((res, i) => ({
    id: res.id, latitude: res.latitude, longitude: res.longitude, title: (i + 1) + '. ' + res.address, kind: 'home' as const,
  }));
  const path = allRoutesView || mapAssignments.length > 1
    ? buildTrackingRoutePath([], stopMarkers)
    : itinerary?.path.length ? itinerary.path : stopMarkers;
  const routeMapMessage = allRoutesView || mapAssignments.length > 1
    ? 'Connected route through the selected assigned areas.'
    : !selectedAssignment
    ? 'No assigned route is available to display.'
    : areaResidences.length === 0
      ? 'No registered pickup locations are available for this route.'
      : routeError
        ? 'Pickup locations are shown in address order because route directions are unavailable.'
        : 'Assigned route and registered pickup locations';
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
  const activeResidence = nextLoggerResidence?.residence ?? null;

  // At the scheduled cutoff, save all unlogged stops as missed and close the trip.
  // The periodic check also runs after the app returns from the background.
  useEffect(() => {
    let cancelled = false;
    async function finalizeExpiredTrip() {
      const context = autoFinalizeContextRef.current;
      if (!context.tripId || !context.canFinalize || context.deadlineMs === null || Date.now() < context.deadlineMs) return;
      if (autoFinalizeTripRef.current === context.tripId) return;
      autoFinalizeTripRef.current = context.tripId;
      setBusy(true);
      setFeedback({ text: 'Collection time ended. Recording remaining stops as missed…', isError: false });
      let recorded = 0;
      try {
        for (const residenceId of context.remainingResidenceIds) {
          await logStopRef.current({
            tripId: context.tripId,
            residenceId,
            status: 'missed',
            remarks: 'Automatically recorded as missed because the scheduled collection window ended.',
          });
          recorded += 1;
        }
        await setTripStatusRef.current(context.tripId, 'completed');
        if (!cancelled) {
          setFeedback({
            text: recorded > 0
              ? `Collection time ended. ${recorded} remaining stop${recorded === 1 ? ' was' : 's were'} recorded as missed.`
              : 'Collection time ended. All stops were already recorded.',
            isError: false,
          });
          router.replace('/collector/history');
        }
      } catch (error) {
        autoFinalizeTripRef.current = null;
        if (!cancelled) {
          setFeedback({
            text: error instanceof Error ? error.message : 'Could not automatically record remaining stops.',
            isError: true,
          });
        }
      } finally {
        if (!cancelled) setBusy(false);
      }
    }

    void finalizeExpiredTrip();
    const timer = setInterval(() => void finalizeExpiredTrip(), 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [activeTrip?.id]);

  const activeLocation =
    truckLocations.find(loc => activeTrip && loc.trip_id === activeTrip.id) ?? null;
  const completeLabel = selectedMapAssignmentIds.length > 1
    ? 'Complete Collection'
    : selectedAssignment?.route?.barangays && selectedAssignment.route.barangays.length > 1
      ? 'Complete Route'
      : `Complete ${selectedAssignment?.area?.name ?? 'Area'}`;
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
    if (phase !== 'active' || !tripId || !truckId || background || gpsSuppressed) return;
    const ids = { tripId, truckId };

    let cancelled = false;
    let subscription: Location.LocationSubscription | null = null;


    async function publishFix(coords: Location.LocationObjectCoords) {
      if (cancelled || gpsSuppressedRef.current) return;
      try {
        await sendGpsPingRef.current({
          ...ids,
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
          speed: coords.speed,
          heading: coords.heading,
        });
        if (!cancelled && !gpsSuppressedRef.current) {
          setGpsState('streaming');
          setGpsNote('');
        }
      } catch (err) {
        if (!cancelled && !gpsSuppressedRef.current) {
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
  }, [phase, tripId, truckId, background, gpsSuppressed]);

  async function handleTransition(next: ActivePhase) {
    if (!selectedAssignment) {
      setFeedback({ text: 'Select an assigned route first.', isError: true });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      if (activeTrip && next !== 'active') {
        gpsSuppressedRef.current = true;
        setGpsSuppressed(true);
        setBackgroundTrip('');
        await stopBackgroundTracking();
      }
      if (next === 'active' && !activeTrip) {
        if (selectedAssignment.trip) {
          setFeedback({ text: 'This assignment already has a recorded trip.', isError: true });
          return;
        }
        if (!startAvailability.allowed) {
          setFeedback({ text: `This assignment cannot start yet. ${startAvailability.message}.`, isError: true });
          return;
        }
        await startTrip(selectedAssignment.id, selectedAssignment.truck_id);
        setFeedback({ text: 'Collection trip started — live GPS enabled.', isError: false });
      } else if (activeTrip) {
        await setTripStatus(activeTrip.id, next);
        if (next === 'active') {
          gpsSuppressedRef.current = false;
          setGpsSuppressed(false);
        }
        if (next !== 'active') {
          setBackgroundTrip('');
          setGpsState('standby');
          await stopBackgroundTracking();
        }
        if (next === 'completed') {
          setSelectedAssignmentId('__all__');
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
        if (next === 'completed') router.replace('/collector/history');
      }
    } catch (error) {
      if (activeTrip?.status === 'active') {
        gpsSuppressedRef.current = false;
        setGpsSuppressed(false);
      }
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
      setFeedback({ text: 'No unreported stops remain in the selected areas.', isError: true });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await logStop({
        tripId: activeTrip.id,
        residenceId: activeResidence.id,
        status,
      });
      const allStopsComplete = loggerResidenceItems.every(item =>
        item.residence.id === activeResidence.id || loggedResidenceIds.has(item.residence.id),
      );
      if (allStopsComplete) {
        await setTripStatus(activeTrip.id, 'completed');
        setSelectedAssignmentId('__all__');
        setFeedback({ text: 'All selected stops are recorded. Collection completed.', isError: false });
        router.replace('/collector/history');
      } else {
        setFeedback({ text: `Logged "${activeResidence.address}" as ${status}. Moving to the next stop.`, isError: false });
      }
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
          {allRoutesView
            ? 'All Assigned Areas'
            : selectedMapAssignmentIds.length > 1
              ? `Collection Across ${selectedMapAssignmentIds.length} Areas`
              : selectedAssignment?.route?.route_name ?? 'No Assignment Selected'}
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
                {!startAvailability.allowed
                    ? startAvailability.message
                  : selectedAssignment?.trip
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
                <Text style={c.actionTextWhite}>{completeLabel}</Text>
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
                <Text style={c.actionTextWhite}>{completeLabel}</Text>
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
        {dataFailed && <Text accessibilityRole="alert" style={base.errorText}>{loadError || 'Could not load assigned collection data.'}</Text>}
        <TrackingPreview
          path={
            activeLocation && path.length > 0
              ? [{ latitude: activeLocation.latitude, longitude: activeLocation.longitude }, ...path]
              : path
          }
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
            allRoutesView
              ? routeMapMessage
              : activeLocation
              ? `Truck location updated ${new Date(activeLocation.updated_at).toLocaleTimeString()}`
              : phase === 'active'
                ? gpsState === 'denied'
                  ? 'Location permission is off. Route and pickup locations are still shown.'
                  : gpsState === 'error'
                    ? 'GPS update failed. Route and pickup locations are still shown.'
                    : gpsState === 'requesting'
                      ? 'Getting GPS location. Route and pickup locations are shown below.'
                      : 'Waiting for a GPS update. Route and pickup locations are shown below.'
                : routeMapMessage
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
        {!!gpsNote && (
          <View accessibilityRole="alert" style={{ gap: 6 }}>
            <Text style={gpsState === 'denied' ? base.muted : base.errorText}>{gpsNote}</Text>
            {gpsState === 'denied' && Platform.OS !== 'web' && (
              <Text style={base.muted}>
                You can continue viewing the assigned route and pickup locations. Enable location access in your device settings to share live GPS.
              </Text>
            )}
          </View>
        )}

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
          value={activeTrip ? formatPhilippinesTime(activeTrip.started_at) : 'Not started'}
          last
        />
      </Card>

      {selectableAssignments.length > 1 && phase === 'idle' && (
        <Card title={allRoutesView ? 'All Assigned Areas' : 'Select Assigned Areas'}>
          <Text style={base.muted}>Select multiple areas to connect their pickup locations on the map.</Text>
          <View style={base.chipRow}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: allRoutesView }}
              onPress={() => {
                setSelectedAssignmentId('__all__');
                setSelectedAssignmentIds(selectableAssignments.map(item => item.id));
              }}
              style={[base.chip, allRoutesView && base.chipSelected]}
            >
              <Text style={[base.chipText, allRoutesView && base.chipTextSelected]}>All Areas</Text>
            </Pressable>
            {selectableAssignments.map(item => {
              const selected = selectedMapAssignmentIds.includes(item.id);
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  onPress={() => {
                    const nextIds = selected
                      ? selectedMapAssignmentIds.filter(id => id !== item.id)
                      : [...selectedMapAssignmentIds, item.id];
                    const safeNextIds = nextIds.length > 0 ? nextIds : [item.id];
                    setSelectedAssignmentIds(safeNextIds);
                    setSelectedAssignmentId(safeNextIds.includes(item.id) ? item.id : safeNextIds[0]);
                  }}
                  style={[base.chip, selected && base.chipSelected]}
                >
                  <Text style={[base.chipText, selected && base.chipTextSelected]}>
                    {item.area?.name ?? item.route?.route_name ?? item.schedule?.collection_date ?? 'Assignment'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>
      )}

      <Card title="Stop Check-In Logger">
        {activeTrip && loggerResidenceItems.length > 0 && !activeResidence ? (
          <Text style={base.successText}>All selected stops are recorded.</Text>
        ) : loggerResidenceItems.length === 0 ? (
          <Text style={base.muted}>No registered residences found in this service area yet.</Text>
        ) : (
          <>
            <Text style={base.fieldLabel}>{activeTrip ? 'Next household stop' : 'First household stop'}</Text>
            {(allRoutesView || mapAssignments.length > 1) && (
              <Text style={base.muted}>
                {activeTrip
                  ? `Stop ${completedLoggerStopCount + 1} of ${loggerResidenceItems.length} across ${mapAssignments.length} selected areas.`
                  : `Stops across ${mapAssignments.length} selected areas. Start collection to enable check-ins.`}
              </Text>
            )}
            <View style={base.chip}>
              <Text style={base.chipText}>
                {activeTrip ? completedLoggerStopCount + 1 : 1}. {loggerResidenceItems.find(item => item.residence.id === activeResidence?.id)?.areaName
                  ? `${loggerResidenceItems.find(item => item.residence.id === activeResidence?.id)?.areaName} · `
                  : ''}{activeResidence?.address}
              </Text>
            </View>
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
                  {(stop.residence_id ? residenceAddressById.get(stop.residence_id) : null) ?? 'Residence'} ·{' '}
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

