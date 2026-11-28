import { useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';
import { findPlace, placeQuery } from '@/shared/data/findPlace';
import { Pressable, Text, TextInput, View } from 'react-native';
import { styles as admin } from '@/admin/styles/admin.styles';
import { BoundaryMap } from '@/admin/components/BoundaryMap';
import type { MapFocus, Outline, Position } from '@/admin/components/areaGeometry';
import type { ResidentSnapshot } from '@/backend/services/resident.service';
import { supabase } from '@/backend/supabase';
import { styles as s } from '@/shared/styles/portal.styles';

import regionPlaces from '@/admin/data/regionPlaces.json';
import cityBarangays from '@/admin/data/cityBarangays.json';

const directoryCities: Record<string, string[]> = regionPlaces;
const directoryBarangays: Record<string, Record<string, string[]>> = cityBarangays;
type Area = ResidentSnapshot['areas'][number];
const regionName = (area: Area) => area.province?.trim() || 'Region unspecified';
const cityName = (area: Area) => area.city?.trim() || 'City unspecified';
const emptyOutline: Outline = [];
function near([lng, lat]: Position): MapFocus {
  return { bounds: [[lng - 0.001, lat - 0.001], [lng + 0.001, lat + 0.001]] };
}
const choices = (names: string[]) => [...new Set(names)].sort().map(name => ({ id: name, label: name }));

function LocationChoice({ label, options, value, open, toggle, choose }: {
  label: string; options: { id: string; label: string }[]; value: string; open: boolean;
  toggle: () => void; choose: (value: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(30);
  const matches = options.filter(item => item.label.toLowerCase().includes(search.trim().toLowerCase()));
  const prompt = !options.length && label === 'City or municipality' ? 'Select a region first'
    : !options.length && label === 'Barangay' ? 'Select a city or municipality first'
    : 'Select ' + label.toLowerCase();
  const searchLabel = label === 'City or municipality' ? 'Search cities and municipalities' : 'Search barangays';
  return <>
    <Text style={admin.fieldLabel}>{label}</Text>
    <Pressable style={[admin.textInput, admin.spread]} accessibilityRole="button"
      accessibilityLabel={label + ': ' + (value || prompt)}
      accessibilityState={{ expanded: open, disabled: !options.length }} disabled={!options.length}
      onPress={() => { setSearch(''); setLimit(30); toggle(); }}>
      <Text style={[admin.itemTitle, { flexShrink: 1 }]}>{value || prompt}</Text>
      {!!options.length && <Text style={admin.muted}>{open ? 'Hide' : 'Choose'}</Text>}
    </Pressable>
    {open && <View>
      {label !== 'Region' && <TextInput accessibilityLabel={searchLabel} placeholder={searchLabel} style={admin.textInput}
        value={search} onChangeText={text => { setSearch(text); setLimit(30); }} />}
      <View accessibilityRole="radiogroup" accessibilityLabel={label}>
        {matches.slice(0, limit).map(item => <Pressable key={item.id} style={admin.listItem} accessibilityRole="radio"
          accessibilityState={{ checked: value === item.id }} onPress={() => choose(item.id)}>
          <Text style={value === item.id ? admin.link : admin.itemTitle}>{item.label}</Text>
        </Pressable>)}
        {!matches.length && <Text style={admin.muted}>No matching {label.toLowerCase()}.</Text>}
      </View>
      {matches.length > limit && <Pressable accessibilityRole="button" onPress={() => setLimit(n => n + 30)}>
        <Text style={admin.link}>Show more</Text>
      </Pressable>}
    </View>}
  </>;
}

export function ResidenceLocationForm({ areas, residence, save, onSaved }: {
  areas: Area[]; residence: ResidentSnapshot['residence'];
  save: (
    areaId: string | null,
    address: string,
    latitude: number,
    longitude: number,
    place?: { region?: string | null; city?: string | null; barangay?: string | null },
  ) => Promise<void>;
  onSaved: () => void;
}) {
  const existing = areas.find(area => area.id === residence?.area_id);
  const [region, setRegion] = useState(existing ? regionName(existing) : (residence?.region ?? ''));
  const [city, setCity] = useState(existing ? cityName(existing) : (residence?.city ?? ''));
  const [barangay, setBarangay] = useState(existing?.name ?? residence?.barangay ?? '');
  const [address, setAddress] = useState(residence?.address ?? '');
  const [point, setPoint] = useState<Position | null>(residence && existing ? [residence.longitude, residence.latitude] : null);
  const [focus, setFocus] = useState<MapFocus | null>(() => point ? near(point) : null);
  const [prompt, setPrompt] = useState(true);
  const [locating, setLocating] = useState(false);
  const request = useRef(0);
  const addressEdited = useRef(false);
  useEffect(() => () => { request.current++; }, []);
  const [open, setOpen] = useState('');
  const [boundary, setBoundary] = useState<{ id: string; outline: Outline; error: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const regionAreas = areas.filter(area => regionName(area) === region);
  const cityAreas = regionAreas.filter(area => cityName(area) === city);
  const selectedArea =
    cityAreas.find(area => area.name === barangay)   // exact barangay match
    ?? cityAreas[0]                                   // any area in same city
    ?? regionAreas[0]                                 // any area in same region
    ?? areas[0]                                       // any active area at all
    ?? null;
  const areaId = selectedArea?.id ?? '';
  const outline = boundary?.id === areaId ? boundary.outline : emptyOutline;
  useEffect(() => {
    let current = true;
    if (areaId && supabase) void supabase.from('areas').select('outline:area_outline').eq('id', areaId)
      .single<{ outline: { coordinates: Outline } }>().then(({ data, error }) => {
        if (current) setBoundary({ id: areaId, outline: data?.outline?.coordinates ?? [], error: !!error });
      });
    return () => { current = false; };
  }, [areaId]);

  async function zoomTo(region: string, city: string, name: string) {
    const id = ++request.current;
    setLocating(false);
    setFocus(null);
    // The saved outline fits the exact covered barangay.
    if (areas.some(a => regionName(a) === region && cityName(a) === city && a.name === name)) return;
    await new Promise(resolve => setTimeout(resolve, 1100));
    if (id !== request.current) return;
    try {
      const place = await findPlace(placeQuery(region, city, name), name ? 0.008 : city ? 0.06 : 0.8);
      if (id === request.current && place) setFocus(place.focus);
    } catch { /* Manual pan and zoom remain available offline. */ }
  }

  async function matchPoint(position: Position, id: number) {
    if (!supabase) throw new Error('Service area lookup unavailable.');
    const [lng, lat] = position;
    const { data, error } = await supabase.rpc('pickup_service_area', { lng, lat });
    if (id !== request.current) return;
    if (error) throw new Error('Could not match this point to a service area. Select the barangay manually.');
    const match = areas.find(a => a.id === data);
    setRegion(match ? regionName(match) : '');
    setCity(match ? cityName(match) : '');
    setBarangay(match?.name ?? '');
    if (!match) setError('This point is outside the active service areas. Tap a covered pickup spot or choose a barangay.');
    return match;
  }

  async function currentLocation() {
    const id = ++request.current;
    setPrompt(false); setLocating(true); setError(''); setOpen('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (id !== request.current) return;
      if (!permission.granted) throw new Error('Location access was declined. Choose your barangay or tap the map.');
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      if (id !== request.current) return;
      const position: Position = [coords.longitude, coords.latitude];
      setPoint(position); setFocus(near(position));
      setRegion(''); setCity(''); setBarangay('');

      // Run service-area lookup and reverse geocoding in parallel.
      const [match, geocoded] = await Promise.all([
        matchPoint(position, id).catch(() => null),
        Location.reverseGeocodeAsync(coords).catch(() => [] as Location.LocationGeocodedAddress[]),
      ]);
      if (id !== request.current) return;

      const geo = Array.isArray(geocoded) ? geocoded[0] : undefined;

      // Build the suggested address string from geocoding.
      let suggested = '';
      if (geo) {
        suggested = geo.formattedAddress ||
          [geo.streetNumber, geo.street, geo.district, geo.city].filter(Boolean).join(' ');
      }
      if (!suggested && match) {
        suggested = [match.name, match.city, match.province].filter(Boolean).join(', ');
      }

      // If matchPoint found no service-area match, try to fill Region / City /
      // Barangay from the geocoded result by fuzzy-matching the directory.
      if (!match && geo) {
        const geocodedCity = (geo.city || geo.subregion || '').toLowerCase();
        const geocodedRegion = (geo.region || '').toLowerCase();
        const geocodedBarangay = (geo.district || geo.name || '').toLowerCase();

        // Helper: pick the best directory entry that partially matches a string.
        function bestMatch(list: string[], query: string): string {
          if (!query) return '';
          // Exact (case-insensitive) first, then substring.
          return list.find(e => e.toLowerCase() === query)
            || list.find(e => e.toLowerCase().includes(query) || query.includes(e.toLowerCase()))
            || '';
        }

        const regionKeys = Object.keys(directoryCities);
        const matchedRegion = bestMatch(regionKeys, geocodedRegion);
        if (matchedRegion) {
          setRegion(matchedRegion);
          const cityList = directoryCities[matchedRegion] ?? [];
          const matchedCity = bestMatch(cityList, geocodedCity);
          if (matchedCity) {
            setCity(matchedCity);
            const barangayList = directoryBarangays[matchedRegion]?.[matchedCity] ?? [];
            const matchedBarangay = bestMatch(barangayList, geocodedBarangay);
            if (matchedBarangay) setBarangay(matchedBarangay);
          }
        }
      }

      if (!addressEdited.current) setAddress(suggested);
    } catch (e) {
      if (id === request.current) setError(e instanceof Error ? e.message : 'Could not get your current location. Tap the map instead.');
    } finally {
      if (id === request.current) setLocating(false);
    }
  }

  async function tapPoint(position: Position) {
    const id = ++request.current;
    setLocating(false); setPrompt(false); setError(''); setPoint(position); setFocus(near(position));
    // Only attempt an automatic service-area lookup when the user hasn't
    // selected any barangay yet. If they already chose one (manually or via
    // "Use current location") just place the pin without overriding their
    // selection or showing a confusing error.
    if (!barangay) {
      try { await matchPoint(position, id); }
      catch (e) { if (id === request.current) setError(e instanceof Error ? e.message : 'Select the barangay manually.'); }
    }
  }

  function changeArea(name: string) {
    setBarangay(name); setPoint(null); setError('');
  }

  async function submit() {
    if (!point) {
      setError('Double-tap on the map to place your trash pickup point.');
      return;
    }
    if (!address.trim()) {
      setError('Enter your home address before saving.');
      return;
    }
    setSaving(true); setError('');
    try {
      await save(areaId || null, address, point[1], point[0], {
        region: region || null,
        city: city || null,
        barangay: barangay || null,
      });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the pickup point.');
    } finally { setSaving(false); }
  }

  return <View style={{ gap: 10 }}>
    {prompt ? <View style={{ gap: 8 }}>
      <Text style={s.fieldLabel}>Use your current location for trash pickup?</Text>
      <Text style={s.muted}>Allow location access to fill in your service area and place the trash icon. You can move it before saving.</Text>
      <Pressable accessibilityRole="button" style={s.primaryButton} onPress={currentLocation}>
        <Text style={s.primaryButtonText}>Use current location</Text>
      </Pressable>
      <Pressable accessibilityRole="button" style={s.secondaryButton} onPress={() => setPrompt(false)}>
        <Text style={s.secondaryButtonText}>Choose manually</Text>
      </Pressable>
    </View> : <Pressable accessibilityRole="button" disabled={locating} onPress={currentLocation}>
      <Text style={s.link}>{locating ? 'Finding your pickup location...' : 'Use current location'}</Text>
    </Pressable>}
    {!areas.length && <Text style={s.muted}>No active service areas are available for registration.</Text>}
    <LocationChoice label="Region" options={choices([...Object.keys(directoryCities), ...areas.map(regionName)])} value={region} open={open === 'region'}
      toggle={() => setOpen(open === 'region' ? '' : 'region')} choose={value => {
        if (value !== region) { setRegion(value); setCity(''); changeArea(''); void zoomTo(value, '', ''); }
        setOpen('');
      }} />
    <LocationChoice label="City or municipality" options={choices([...(directoryCities[region] ?? []), ...regionAreas.map(cityName)])} value={city} open={open === 'city'}
      toggle={() => setOpen(open === 'city' ? '' : 'city')} choose={value => {
        if (value !== city) { setCity(value); changeArea(''); void zoomTo(region, value, ''); }
        setOpen('');
      }} />
    <LocationChoice label="Barangay" options={choices([...(directoryBarangays[region]?.[city] ?? []), ...cityAreas.map(area => area.name)])}
      value={barangay} open={open === 'barangay'} toggle={() => setOpen(open === 'barangay' ? '' : 'barangay')}
      choose={name => { if (name !== barangay) { changeArea(name); void zoomTo(region, city, name); } setOpen(''); }} />
    <Text style={s.fieldLabel}>Home address</Text>
    <TextInput accessibilityLabel="Home address" value={address} onChangeText={value => { addressEdited.current = true; setAddress(value); }}
      placeholder="House number, street or landmark" style={s.textInput} />
    <>
      <Text style={s.fieldLabel}>Registered pickup point</Text>
      <Text style={s.muted}>{barangay
        ? 'Double-tap your home or pickup spot on the map. Double-tap again to move the pin.'
        : 'Select your barangay first, then double-tap the map to place your pickup pin.'}</Text>
      {boundary?.id === areaId && boundary.error && <Text style={s.errorText}>Could not load the service area boundary.</Text>}
      <BoundaryMap outline={outline} draft={null} focus={focus} pickupPoint={point} onPoint={tapPoint} />
      {point && <Text style={s.muted}>{point[1].toFixed(6)}, {point[0].toFixed(6)}</Text>}
    </>
    {!!error && <Text accessibilityRole="alert" style={s.errorText}>{error}</Text>}
    <Pressable accessibilityRole="button" disabled={saving || locating} onPress={submit} style={s.primaryButton}>
      <Text style={s.primaryButtonText}>{saving ? 'Saving...' : 'Save registered location'}</Text>
    </Pressable>
  </View>;
}
