import { useEffect, useMemo, useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';
import { supabase } from '@/backend/supabase';
import { styles as s } from '../styles/admin.styles';
import { BoundaryMap } from './BoundaryMap';
import type { BoundaryMapProps, Household, MapFocus } from './areaGeometry';

export function CityHouseholdMap({ region, city, barangay, fitHomes, ...map }: BoundaryMapProps & {
  region: string; city: string; barangay?: string; fitHomes?: boolean;
}) {
  const [homes, setHomes] = useState<Household[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [status, setStatus] = useState('Loading registered residences...');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!city || !region) return;
    const client = supabase;
    let current = true;
    async function load() {
      try {
        if (!client) throw new Error('Supabase connection unavailable.');
        const result: Household[] = [];
        const pageSize = 500;
        while (current) {
          const { data, error } = await client.rpc('admin_city_households', { target_region: region, target_city: city })
            .order('id').range(result.length, result.length + pageSize - 1);
          if (error) throw new Error(error.message);
          result.push(...data);
          if (data.length < pageSize) break;
        }
        if (current) { setHomes(result); setStatus(''); }
      } catch (error) {
        if (current) setStatus(error instanceof Error ? error.message : 'Could not load registered residences.');
      }
    }
    void load();
    return () => { current = false; };
  }, [region, city, refresh]);

  const visibleHomes = useMemo(() => {
    const target = barangay?.trim().toLowerCase();
    if (!target) return homes;
    const matched = homes.filter(h => (h.barangay ?? '').trim().toLowerCase() === target);
    return matched.length > 0 ? matched : homes;
  }, [homes, barangay]);

  const barangayMatchedCount = useMemo(() => {
    const target = barangay?.trim().toLowerCase();
    if (!target) return 0;
    return homes.filter(h => (h.barangay ?? '').trim().toLowerCase() === target).length;
  }, [homes, barangay]);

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
    {!!city && !!region && <>
      <Text style={s.fieldLabel}>
        {barangay && barangayMatchedCount > 0
          ? `Registered trash pins in ${barangay} (${barangayMatchedCount})`
          : `Registered residences in ${city}`}
      </Text>
      <Text style={s.muted}>{status || (visibleHomes.length
        ? visibleHomes.length + ' registered trash pins shown. Tap a trash icon for details. Orange = reported waste ready for pickup.'
        : 'No active residents with a registered home in this city or municipality.')}</Text>
      <Pressable accessibilityRole="button" onPress={() => {
        setStatus('Loading registered residences...'); setRefresh(n => n + 1);
      }}><Text style={s.link}>Refresh residences</Text></Pressable>
      {selected && <View style={s.listItem}>
        <Text style={s.itemTitle}>{selected.resident_name || 'Resident'}</Text>
        <Text style={s.itemBody}>{selected.address}</Text>
        <Text style={s.itemBody}>{selected.waste_description || 'No open household pickup report.'}</Text>
        {selected.reported_at && <Text style={s.muted}>Reported {new Date(selected.reported_at).toLocaleString()}</Text>}
        {selected.image_url && <Image source={{ uri: selected.image_url }} contentFit="contain"
          accessibilityLabel="Resident-submitted waste photo" style={{ height: 160, width: '100%' }} />}
      </View>}
    </>}
  </View>;
}
