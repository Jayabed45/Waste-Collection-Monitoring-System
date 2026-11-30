import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { supabase } from '@/backend/supabase';
import { publishTruckLocation } from '@/backend/services/collector.service';

const task = 'collector-active-trip-location';
const key = 'collector-tracking-trip';
const errorKey = 'collector-tracking-last-error';

export async function stopBackgroundTracking() {
  if (Platform.OS === 'web') return;
  await AsyncStorage.removeItem(key);
  if (await TaskManager.isAvailableAsync() && await Location.hasStartedLocationUpdatesAsync(task)) {
    await Location.stopLocationUpdatesAsync(task);
  }
}

if (Platform.OS !== 'web') {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(task, async ({ data, error }) => {
    try {
      const fix = data?.locations?.at(-1);
      if (error || !fix || !supabase) return;
      const tripId = await AsyncStorage.getItem(key);
      if (!tripId) return;
      const { data: trip, error: readError } = await supabase.from('collection_trips')
        .select('truck_id,status,collector_id').eq('id', tripId).maybeSingle();
      if (readError) throw readError;
      const { data: { session } } = await supabase.auth.getSession();
      if (await AsyncStorage.getItem(key) !== tripId) return;
      if (trip?.status !== 'active' || trip.collector_id !== session?.user.id) {
        await stopBackgroundTracking();
        return;
      }
      await publishTruckLocation(supabase, { tripId, truckId: trip.truck_id, ...fix.coords });
      await AsyncStorage.removeItem(errorKey);
    } catch (taskError) {
      const message = taskError instanceof Error ? taskError.message : 'Background GPS update failed.';
      try { await AsyncStorage.setItem(errorKey, message); } catch { /* Keep TaskManager from rejecting the task. */ }
      console.warn('Background GPS update rejected:', message);
    }
  });
}

export async function backgroundTrackingActive(tripId: string) {
  return Platform.OS !== 'web' && await TaskManager.isAvailableAsync() &&
    await AsyncStorage.getItem(key) === tripId && await Location.hasStartedLocationUpdatesAsync(task);
}

export async function startBackgroundTracking(tripId: string) {
  if (Platform.OS === 'web' || !(await TaskManager.isAvailableAsync())) return false;
  if (!(await Location.requestForegroundPermissionsAsync()).granted) return false;
  if (!(await Location.requestBackgroundPermissionsAsync()).granted) return false;
  await AsyncStorage.setItem(key, tripId);
  await AsyncStorage.removeItem(errorKey);
  if (!(await Location.hasStartedLocationUpdatesAsync(task))) {
    await Location.startLocationUpdatesAsync(task, {
      accuracy: Location.Accuracy.Balanced, distanceInterval: 10, timeInterval: 5000,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'Collection tracking active',
        notificationBody: 'Sharing truck location during your active trip.',
      },
    });
  }
  return true;
}
