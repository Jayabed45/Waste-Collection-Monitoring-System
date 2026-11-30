import { useFocusEffect } from 'expo-router';
import { supabase } from '@/backend/supabase';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';
import { fetchSavedHouseholds, matchesLocation, type SavedHousehold } from './savedHouseholds';
import { styles as s } from '../styles/admin.styles';
import { BoundaryMap } from './BoundaryMap';
import type { BoundaryMapProps, MapFocus } from './areaGeometry';

export function CityHouseholdMap({ region, city, barangay, fitHomes, ...map }: BoundaryMapProps & {
  region: string; city: string; barangay?: string; fitHomes?: boolean;
}) {
  const [homes, setHomes] = useState<SavedHousehold[]>([]);
  const selection = JSON.stringify([region, city, barangay]);
  const [allPinsSelection, setAllPinsSelection] = useState('');
  const showAll = allPinsSelection === selection;
  const [selectedId, setSelectedId] = useState('');
  const [status, setStatus] = useState('Loading registered residences...');
  const refresh = useRef<() => Promise<void> | undefined>(undefined);
  useFocusEffect(useCallback(() => {
    let version = 0;
    let current = true;
    async function load() {
      const request = ++version;
      try {
        const result = await fetchSavedHouseholds();
        if (current && request === version) { setHomes(result); setStatus(''); }
      } catch (error) {
        if (current && request === version) setStatus(error instanceof Error ? error.message : 'Could not load registered residences.');
      }
    }
    refresh.current = load;
    void load();
    const client = supabase;
    const channel = client?.channel('household-map-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'residences' }, load)
      .subscribe();
    return () => {
      current = false;
      refresh.current = undefined;
      if (channel && client) void client.removeChannel(channel);
    };
  }, []));

  const matchingHomes = useMemo(() => region ? homes.filter(home => matchesLocation(home, region, city, barangay)) : homes,
    [homes, region, city, barangay]);
  const visibleHomes = showAll ? homes : matchingHomes;

  const location = barangay || city || region;

  const homeFocus = useMemo<MapFocus | null>(() => {
    if (!fitHomes || !visibleHomes.length) return null;
    let west = 180, south = 90, east = -180, north = -90;
    for (const home of visibleHomes) {
      west = Math.min(west, home.longitude); east = Math.max(east, home.longitude);
      south = Math.min(south, home.latitude); north = Math.max(north, home.latitude);
    }
    return { bounds: [[west - 0.001, south - 0.001], [east + 0.001, north + 0.001]] };
  }, [fitHomes, visibleHomes]);
  const selected = visibleHomes.find(home => home.id === selectedId);
  return <View style={{ gap: 8 }}>
    <BoundaryMap {...map} focus={homeFocus ?? map.focus} households={visibleHomes} onHousehold={setSelectedId} />
    <>
      <Text style={s.fieldLabel}>
        {showAll || !region ? 'All saved pickup pins' : 'Registered pickup pins in ' + location}{!status && ' (' + visibleHomes.length + ')'}
      </Text>
      <Text style={s.muted}>{status || (visibleHomes.length
        ? visibleHomes.length + ' registered trash pins shown. Tap a trash icon for details. Orange = reported waste ready for pickup.'
        : homes.length ? 'No saved pin matches these location labels.' : 'No saved pickup pins are visible to this account.')}</Text>
      {!status && homes.length > matchingHomes.length && <Pressable accessibilityRole="button" onPress={() => setAllPinsSelection(showAll ? '' : selection)}>
        <Text style={s.link}>{showAll ? 'Show selected location' : 'View all saved pins (' + homes.length + ')'}</Text>
      </Pressable>}
      <Pressable accessibilityRole="button" onPress={() => {
        setStatus('Loading registered residences...'); void refresh.current?.();
      }}><Text style={s.link}>Refresh residences</Text></Pressable>
      {selected && <View style={s.listItem}>
        <Text style={s.itemTitle}>{selected.resident_name || 'Resident'}</Text>
        <Text style={s.itemBody}>{selected.address}</Text>
        <Text style={s.muted}>{[selected.barangay, selected.city, selected.region].filter(Boolean).join(', ') || 'Location labels unavailable'}</Text>
        <Text style={s.itemBody}>{selected.waste_description || 'No open household pickup report.'}</Text>
        {selected.reported_at && <Text style={s.muted}>Reported {new Date(selected.reported_at).toLocaleString()}</Text>}
        {selected.image_url && <Image source={{ uri: selected.image_url }} contentFit="contain"
          accessibilityLabel="Resident-submitted waste photo" style={{ height: 160, width: '100%' }} />}
      </View>}
    </>
  </View>;
}
