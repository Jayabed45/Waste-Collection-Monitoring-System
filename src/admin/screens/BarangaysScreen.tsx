import { findPlace, placeQuery } from '@/shared/data/findPlace';
import { filterRouteResidences } from '@/shared/utils/residenceFilters';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import type { AreaRow } from '@/backend/services/admin.service';
import cityBarangays from '../data/cityBarangays.json';
import regionPlaces from '../data/regionPlaces.json';
import { CityHouseholdMap } from '../components/CityHouseholdMap';
import type { MapFocus, Outline, Position } from '../components/areaGeometry';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { Card } from '../components/Card';
import { FormModal } from '../components/FormModal';
import { PageHeading } from '../components/PageHeading';
import { useAdminOperations } from '../data/useAdminOperations';
import { usePhase1 } from '../data/usePhase1';
import { styles as s } from '../styles/admin.styles';

// Source: Philippine Statistics Authority, PSGC Q3 2026, https://psa.gov.ph/classification/psgc
const placesByRegion: Record<string, string[]> = regionPlaces;
const barangayDirectory: Record<string, Record<string, string[]>> = cityBarangays;
const regions = Object.keys(placesByRegion);

const emptyForm = { name: '', city: '', province: '', locality: '', description: '', is_active: true };
const emptyOutline: Outline = [];

export default function BarangaysScreen() {
  const { areas, loading, failed, loadError, editArea, setAreaActive, removeArea } = usePhase1();
  const { residences } = useAdminOperations();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [form, setForm] = useState(emptyForm);
  const [regionOpen, setRegionOpen] = useState(false);
  const [cityOpen, setCityOpen] = useState(false);
  const [citySearch, setCitySearch] = useState('');
  const cities = placesByRegion[form.province] ?? [];
  const matchingCities = cities.filter(name => name.toLowerCase().includes(citySearch.trim().toLowerCase()));
  const [barangayOpen, setBarangayOpen] = useState(false);
  const [barangaySearch, setBarangaySearch] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(30);
  const barangays = barangayDirectory[form.province]?.[form.city] ?? [];
  const matchingBarangays = barangays.filter(name => name.toLowerCase().includes(barangaySearch.trim().toLowerCase()));
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Auto-managed areas represent currently registered pickup locations. Keep
  // historical area rows in storage for schedules/logs, but don't list them as
  // current service areas after the last resident removes or moves away.
  const visibleAreas = areas.filter(area =>
    area.description !== 'Auto-populated from registered resident pickup locations' ||
    filterRouteResidences(residences, { areaId: area.id, areaName: area.name }).length > 0,
  );

  const [outline, setOutline] = useState<Outline>(emptyOutline);
  const [draft, setDraft] = useState<Position[] | null>([]);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [searchNote, setSearchNote] = useState('');
  const [searching, setSearching] = useState(false);
  const searchId = useRef(0);
  const placeCache = useRef(new Map<string, { focus: MapFocus; label: string }>());

  function resetMap(existing?: Outline) {
    setBarangayOpen(false);
    setBarangaySearch('');
    setRegionOpen(false);
    setCityOpen(false);
    setCitySearch('');
    searchId.current++;
    setSearching(false);
    setSearchNote('');
    setFocus(null);
    setOutline(existing ?? emptyOutline);
    setDraft(existing ? null : []);
  }

  async function locate(region: string, city: string, barangay: string) {
    const query = placeQuery(region, city, barangay);
    const id = ++searchId.current;
    const cached = placeCache.current.get(query);
    if (cached) {
      setFocus(cached.focus);
      setSearchNote(cached.label);
      setSearching(false);
      return;
    }
    setSearching(true);
    setSearchNote('');
    await new Promise(resolve => setTimeout(resolve, 1100));
    if (id !== searchId.current) return;
    try {
      const place = await findPlace(query, barangay ? 0.008 : city ? 0.06 : 0.8);
      if (id !== searchId.current) return;
      if (place) {
        placeCache.current.set(query, place);
        setFocus(place.focus);
        setSearchNote(place.label);
      } else setSearchNote('No matching place found. Pan and zoom to the desired area.');
    } catch {
      if (id === searchId.current) setSearchNote('Place search unavailable. Pan and zoom to locate the area.');
    } finally {
      if (id === searchId.current) setSearching(false);
    }
  }

  function startEdit(area: AreaRow) {
    setEditingId(area.id);
    setFormError('');
    setFeedback('');
    resetMap(area.outline.coordinates);
    setForm({
      city: area.city ?? '', province: area.province ?? '', locality: area.locality ?? '',
      name: area.name,
      description: area.description ?? '',
      is_active: area.is_active,
    });
    setModalOpen(true);
  }

  function closeModal() {
    searchId.current++;
    setModalOpen(false);
    setEditingId(null);
    setFormError('');
  }

  async function handleSubmit() {
    setFormError('');
    setFeedback('');
    if (!editingId) return;
    if (!form.city.trim()) { setFormError('Select a city or municipality.'); return; }
    if (!form.name.trim()) { setFormError('Barangay name is required.'); return; }
    if (draft && new Set(draft.map(p => p.join(','))).size < 3) {
      setFormError('Tap at least three different boundary corners on the map.'); return;
    }
    const boundary: AreaRow['outline'] | undefined = draft
      ? { type: 'MultiPolygon', coordinates: [[draft.concat([draft[0]])]] } : undefined;
    setSubmitting(true);
    try {
      await editArea(editingId, { ...form, boundary });
      setFeedback(`Barangay "${form.name.trim()}" updated.`);
      closeModal();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save barangay.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggle(areaId: string, current: boolean) {
    setBusyId(areaId);
    setFeedback('');
    try {
      await setAreaActive(areaId, !current);
      setFeedback(`Area ${!current ? 'activated' : 'deactivated'}.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not update area.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(areaId: string) {
    setBusyId(areaId);
    setFeedback('');
    try {
      await removeArea(areaId);
      if (editingId === areaId) closeModal();
      setFeedback('Barangay deleted.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not delete barangay.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHeading
        title="Barangays & Service Areas"
        description="Manage covered barangays populated from registered residences"
        backHref="/admin/manage"
        backLabel="Back to Manage"
      />
      {failed && <Text style={s.errorText}>Could not load service areas. {loadError}</Text>}
      {!!feedback && <Text style={s.successText}>{feedback}</Text>}

      <Pressable
        accessibilityRole="button"
        onPress={() => router.push({ pathname: '/admin/schedules', params: { assignAfter: '1', multiArea: '1' } })}
        style={s.primaryButton}
      >
        <Text style={s.primaryButtonText}>Schedule & Assign Collector</Text>
      </Pressable>

      <Card title={`Service Areas (${visibleAreas.length})`}>
        {loading && visibleAreas.length === 0 ? (
          <Text style={s.muted}>Loading…</Text>
        ) : visibleAreas.length === 0 ? (
          <Text style={s.muted}>{failed ? 'Service area list unavailable.' : 'No service areas yet. Areas appear automatically when residents register and pin their barangay.'}</Text>
        ) : (
          visibleAreas.map((a, i) => {
            const busy = busyId === a.id;
            const pinnedCount = filterRouteResidences(residences, { areaId: a.id, areaName: a.name }).length;
            return (
              <View key={a.id} style={[s.listItem, i === areas.length - 1 && s.lineLast]}>
                <View style={s.spread}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.itemTitle}>{a.name}</Text>
                    <Text style={s.muted}>
                      {[a.locality, a.city, a.province].filter(Boolean).join(', ')}
                      {pinnedCount > 0 ? ` · ${pinnedCount} pinned ${pinnedCount === 1 ? 'residence' : 'residences'}` : ''}
                    </Text>
                    {!!a.description && <Text style={s.muted}>{a.description}</Text>}
                  </View>
                  <StatusBadge status={a.is_active ? 'active' : 'inactive'} />
                </View>
                <View style={s.spread}>
                  <View style={s.row}>
                    <Pressable accessibilityRole="button" hitSlop={8} disabled={busy} onPress={() => startEdit(a)}>
                      <Text style={s.link}>Edit ›</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" hitSlop={8} disabled={busy} onPress={() => handleToggle(a.id, a.is_active)}>
                      <Text style={s.link}>{a.is_active ? 'Deactivate' : 'Activate'}</Text>
                    </Pressable>
                  </View>
                  <Pressable accessibilityRole="button" hitSlop={8} disabled={busy} onPress={() => handleDelete(a.id)}>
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
        title={`Edit Barangay (${form.name || 'Selected'})`}
        onClose={closeModal}
      >
        <Text style={s.fieldLabel}>Region</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={'Region: ' + (form.province || 'Select region')}
          accessibilityState={{ expanded: regionOpen }} style={[s.textInput, s.spread]}
          onPress={() => { setBarangayOpen(false); setCityOpen(false); setRegionOpen(open => !open); }}>
          <Text style={s.itemTitle}>{form.province || 'Select region'}</Text>
          <Text style={s.muted}>{regionOpen ? 'Hide' : 'Choose'}</Text>
        </Pressable>
        {regionOpen && <View accessibilityRole="radiogroup" accessibilityLabel="Region">
          {regions.map(region => (
            <Pressable key={region} accessibilityRole="radio"
              accessibilityState={{ checked: form.province === region }} style={s.listItem}
              onPress={() => {
                if (region !== form.province) {
                  setForm(current => ({ ...current, province: region, city: '', name: '' }));
                  void locate(region, '', '');
                }
                setCitySearch('');
                setRegionOpen(false);
              }}>
              <Text style={form.province === region ? s.link : s.itemTitle}>{region}</Text>
            </Pressable>
          ))}
        </View>}
        <Text style={s.fieldLabel}>City or municipality</Text>
        <Pressable accessibilityRole="button" disabled={!cities.length}
          accessibilityLabel={'City or municipality: ' + (form.city || 'Select city or municipality')}
          accessibilityState={{ expanded: cityOpen, disabled: !cities.length }} style={[s.textInput, s.spread]}
          onPress={() => { setBarangayOpen(false); setRegionOpen(false); setCitySearch(''); setCityOpen(open => !open); }}>
          <Text style={s.itemTitle}>{form.city || (cities.length ? 'Select city or municipality' : 'Select a region first')}</Text>
          {!!cities.length && <Text style={s.muted}>{cityOpen ? 'Hide' : 'Choose'}</Text>}
        </Pressable>
        {cityOpen && <View>
          <TextInput accessibilityLabel="Search cities and municipalities" placeholder="Search cities and municipalities"
            value={citySearch} onChangeText={setCitySearch} style={s.textInput} />
          <View accessibilityRole="radiogroup" accessibilityLabel="City or municipality">
            {matchingCities.map(city => (
              <Pressable key={city} accessibilityRole="radio" accessibilityState={{ checked: form.city === city }}
                style={s.listItem} onPress={() => {
                  if (city !== form.city) {
                    setForm(current => ({ ...current, city, name: '' }));
                    void locate(form.province, city, '');
                  }
                  setCityOpen(false);
                }}>
                <Text style={form.city === city ? s.link : s.itemTitle}>{city}</Text>
              </Pressable>
            ))}
            {!matchingCities.length && <Text style={s.muted}>No matching city or municipality.</Text>}
          </View>
        </View>}
        <Text style={s.fieldLabel}>Barangay</Text>
        <Pressable accessibilityRole="button" disabled={!barangays.length}
          accessibilityLabel={'Barangay: ' + (form.name || 'Select barangay')}
          accessibilityState={{ expanded: barangayOpen, disabled: !barangays.length }} style={[s.textInput, s.spread]}
          onPress={() => {
            setRegionOpen(false); setCityOpen(false); setBarangaySearch(''); setVisibleLimit(30);
            setBarangayOpen(open => !open);
          }}>
          <Text style={s.itemTitle}>{form.name || (barangays.length ? 'Select barangay' : 'Select a city or municipality first')}</Text>
          {!!barangays.length && <Text style={s.muted}>{barangayOpen ? 'Hide' : 'Choose'}</Text>}
        </Pressable>
        {barangayOpen && <View>
          <TextInput accessibilityLabel="Search barangays" placeholder="Search barangays" style={s.textInput}
            value={barangaySearch} onChangeText={text => { setBarangaySearch(text); setVisibleLimit(30); }} />
          <View accessibilityRole="radiogroup" accessibilityLabel="Barangay">
            {matchingBarangays.slice(0, visibleLimit).map(name => (
              <Pressable key={name} accessibilityRole="radio" accessibilityState={{ checked: form.name === name }}
                style={s.listItem} onPress={() => {
                  setForm(current => ({ ...current, name }));
                  setBarangayOpen(false);
                  void locate(form.province, form.city, name);
                }}>
                <Text style={form.name === name ? s.link : s.itemTitle}>{name}</Text>
              </Pressable>
            ))}
            {!matchingBarangays.length && <Text style={s.muted}>No matching barangay.</Text>}
          </View>
          {matchingBarangays.length > visibleLimit && <Pressable accessibilityRole="button"
            onPress={() => setVisibleLimit(n => n + 30)}><Text style={s.link}>Show more barangays</Text></Pressable>}
        </View>}
        <Text style={s.fieldLabel}>Service area boundary</Text>
        <Pressable accessibilityRole="button" disabled={searching || !form.city.trim()} onPress={() => void locate(form.province, form.city, form.name)}>
          <Text style={s.link}>{searching ? 'Finding place...' : 'Find barangay and city on map'}</Text>
        </Pressable>
        {!!searchNote && <Text style={s.muted}>{searchNote}</Text>}
        <Text style={s.muted}>{draft === null ? (outline.length ? 'Saved coverage area. Choose Redraw to replace the boundary.' : 'This barangay is available for scheduling. You can draw its boundary here.') :
          'Zoom in and tap each corner in order around the service area. The shaded region is the coverage you will save.'}</Text>
        <CityHouseholdMap key={JSON.stringify([form.province, form.city])} region={form.province} city={form.city} barangay={form.name}
          fitHomes={!editingId && (!draft || draft.length === 0)} outline={outline} draft={draft} focus={focus}
          onPoint={point => setDraft(current => current === null ? null : [...current, point])} />
        <View style={s.chipRow}>
          {draft === null ? (
            <Pressable accessibilityRole="button" onPress={() => setDraft([])}><Text style={s.link}>{outline.length ? 'Redraw boundary' : 'Draw boundary'}</Text></Pressable>
          ) : <>
            <Text style={s.muted}>{draft.length} corners</Text>
            <Pressable accessibilityRole="button" disabled={!draft.length} onPress={() => setDraft(draft.slice(0, -1))}>
              <Text style={s.link}>Undo last corner</Text>
            </Pressable>
            {editingId && <Pressable accessibilityRole="button" onPress={() => setDraft(null)}>
              <Text style={s.link}>Keep saved boundary</Text>
            </Pressable>}
          </>}
        </View>
        <Text style={s.fieldLabel}>District, zone or sitio (optional)</Text>
        <TextInput accessibilityLabel="District, zone or sitio" style={s.textInput} value={form.locality}
          placeholder="e.g. Zone 1" onChangeText={locality => setForm(current => ({ ...current, locality }))} />
        <Text style={s.fieldLabel}>Description (optional)</Text>
        <TextInput
          style={[s.textInput, s.textArea]}
          value={form.description}
          onChangeText={v => setForm(f => ({ ...f, description: v }))}
          placeholder="Boundaries, landmarks, notes…"
          multiline
        />
        {editingId && (
          <>
            <Text style={s.fieldLabel}>Status</Text>
            <View style={s.chipRow}>
              {[
                { label: 'Active', val: true },
                { label: 'Inactive', val: false },
              ].map(opt => (
                <Pressable
                  key={opt.label}
                  accessibilityRole="radio"
                  onPress={() => setForm(f => ({ ...f, is_active: opt.val }))}
                  style={[s.chip, form.is_active === opt.val && s.chipSelected]}
                >
                  <Text style={[s.chipText, form.is_active === opt.val && s.chipTextSelected]}>
                    {opt.label}
                  </Text>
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
            {submitting ? 'Saving…' : editingId ? 'Save Changes' : 'Add Barangay'}
          </Text>
        </Pressable>
      </FormModal>
    </>
  );
}
