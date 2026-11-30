import { Link } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import type { RouteWithArea } from '@/backend/services/admin.service';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { isPinnedResidentLocation } from '@/shared/utils/residenceFilters';
import { BoundaryMap } from '../components/BoundaryMap';
import type { Household, MapFocus, Outline, Position } from '../components/areaGeometry';
import { Card } from '../components/Card';
import { FormModal } from '../components/FormModal';
import { PageHeading } from '../components/PageHeading';
import { useAdminOperations } from '../data/useAdminOperations';
import { usePhase1 } from '../data/usePhase1';
import { styles as s } from '../styles/admin.styles';

const emptyOutline: Outline = [];

function distSq(a: Position, b: Position): number {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  return dx * dx + dy * dy;
}

/** Orders stops using nearest-neighbor starting from `start`. */
function buildDynamicRoute(start: Position, stops: Position[]): Position[] {
  if (!stops.length) return [start];
  const remaining = [...stops];
  const ordered: Position[] = [start];
  let current = start;
  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = distSq(current, remaining[0]);
    for (let i = 1; i < remaining.length; i++) {
      const d = distSq(current, remaining[i]);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const [next] = remaining.splice(bestIdx, 1);
    ordered.push(next);
    current = next;
  }
  return ordered;
}

export default function ManageRoutesScreen() {
  const { routes, areas, loading, failed, addRoute, editRoute, setRouteActive, removeRoute } = usePhase1();
  const { residences } = useAdminOperations();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [form, setForm] = useState({ route_name: '', area_ids: [] as string[], is_active: true });
  const nameEdited = useRef(false);
  const [startPoint, setStartPoint] = useState<Position | null>(null);
  const [animState, setAnimState] = useState({ key: '', step: 0 });
  const [animRun, setAnimRun] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const activeAreas = useMemo(
    () => areas.filter(a => a.is_active || form.area_ids.includes(a.id)),
    [areas, form.area_ids],
  );

  const selectedAreas = useMemo(
    () => activeAreas.filter(a => form.area_ids.includes(a.id)),
    [activeAreas, form.area_ids],
  );

  const selectedBarangayNames = useMemo(
    () => selectedAreas.map(a => a.name),
    [selectedAreas],
  );

  const matchingHouseholds = useMemo<Household[]>(() => {
    if (!selectedAreas.length) return [];
    const areaIdSet = new Set(selectedAreas.map(a => a.id));
    const barangayNameSet = new Set(selectedAreas.map(a => a.name.trim().toLowerCase()));
    return residences
      .filter(r =>
        isPinnedResidentLocation(r) &&
        ((r.area_id && areaIdSet.has(r.area_id)) ||
          (r.barangay && barangayNameSet.has(r.barangay.trim().toLowerCase()))),
      )
      .map(r => ({
        id: r.id,
        resident_name: r.residentName,
        address: r.address,
        latitude: r.latitude,
        longitude: r.longitude,
        waste_description: null,
        image_url: null,
        reported_at: null,
        barangay: r.barangay ?? r.areaName,
      }));
  }, [residences, selectedAreas]);

  const dynamicPath = useMemo<Position[]>(() => {
    if (!startPoint) return [];
    const stops = matchingHouseholds.map(h => [h.longitude, h.latitude] as Position);
    return buildDynamicRoute(startPoint, stops);
  }, [startPoint, matchingHouseholds]);

  const animKey = `${animRun}:${dynamicPath.length}`;

  // Animate the dynamic route step-by-step whenever path or replay trigger changes.
  useEffect(() => {
    if (!modalOpen || dynamicPath.length < 2) return;
    const timer = setInterval(() => {
      setAnimState(prev => {
        const currentStep = prev.key === animKey ? prev.step : 1;
        if (currentStep >= dynamicPath.length) {
          clearInterval(timer);
          return { key: animKey, step: dynamicPath.length };
        }
        return { key: animKey, step: currentStep + 1 };
      });
    }, 380);
    return () => clearInterval(timer);
  }, [modalOpen, dynamicPath.length, animKey]);

  const animStep = !modalOpen || dynamicPath.length < 2
    ? dynamicPath.length
    : animState.key === animKey
      ? animState.step
      : 1;

  const visibleRoutePath = useMemo(
    () => (animStep > 0 ? dynamicPath.slice(0, animStep) : []),
    [dynamicPath, animStep],
  );
  const routeHead = visibleRoutePath.length > 0 && animStep < dynamicPath.length
    ? visibleRoutePath[visibleRoutePath.length - 1]
    : null;

  const mapOutlines = useMemo(
    () => selectedAreas.map(a => a.outline.coordinates).filter(o => o.length > 0),
    [selectedAreas],
  );

  const mapFocus = useMemo<MapFocus | null>(() => {
    const pts: Position[] = [
      ...matchingHouseholds.map(h => [h.longitude, h.latitude] as Position),
      ...(startPoint ? [startPoint] : []),
    ];
    if (!pts.length) return null;
    let west = 180, south = 90, east = -180, north = -90;
    for (const [lng, lat] of pts) {
      west = Math.min(west, lng); east = Math.max(east, lng);
      south = Math.min(south, lat); north = Math.max(north, lat);
    }
    return { bounds: [[west - 0.002, south - 0.002], [east + 0.002, north + 0.002]] };
  }, [matchingHouseholds, startPoint]);

  function openCreate() {
    setEditingId(null);
    setFormError('');
    nameEdited.current = false;
    setStartPoint(null);
    setForm({ route_name: '', area_ids: [], is_active: true });
    setModalOpen(true);
  }

  function startEdit(route: RouteWithArea) {
    setEditingId(route.id);
    setFormError('');
    setFeedback('');
    nameEdited.current = true;
    const savedNames = new Set((route.barangays ?? []).map(n => n.trim().toLowerCase()));
    const matchedIds = areas
      .filter(a => a.id === route.area_id || savedNames.has(a.name.trim().toLowerCase()))
      .map(a => a.id);
    const coords = route.geojson?.coordinates ?? [];
    setStartPoint(coords.length ? coords[0] : null);
    setForm({
      route_name: route.route_name,
      area_ids: matchedIds.length ? matchedIds : [route.area_id],
      is_active: route.is_active,
    });
    setModalOpen(true);
  }

  function toggleBarangay(areaId: string) {
    setForm(f => {
      const exists = f.area_ids.includes(areaId);
      const nextIds = exists ? f.area_ids.filter(id => id !== areaId) : [...f.area_ids, areaId];
      const nextNames = activeAreas.filter(a => nextIds.includes(a.id)).map(a => a.name);
      const autoName = nextNames.length ? `${nextNames.join(' + ')} Route` : '';
      return {
        ...f,
        area_ids: nextIds,
        route_name: nameEdited.current ? f.route_name : autoName,
      };
    });
  }

  function closeModal() {
    setModalOpen(false);
    setEditingId(null);
    setFormError('');
  }

  async function handleSubmit() {
    setFormError('');
    setFeedback('');
    if (!form.route_name.trim()) { setFormError('Route name is required.'); return; }
    if (!form.area_ids.length) { setFormError('Select at least one barangay.'); return; }
    const primaryAreaId = form.area_ids[0];
    const route_path = dynamicPath.length >= 2
      ? { type: 'LineString' as const, coordinates: dynamicPath }
      : null;

    setSubmitting(true);
    try {
      if (editingId) {
        await editRoute(editingId, {
          route_name: form.route_name,
          area_id: primaryAreaId,
          barangays: selectedBarangayNames,
          route_path,
          is_active: form.is_active,
        });
        setFeedback('Route updated.');
      } else {
        await addRoute({
          route_name: form.route_name,
          area_id: primaryAreaId,
          barangays: selectedBarangayNames,
          route_path,
        });
        setFeedback('Route created.');
      }
      closeModal();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save route.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggle(routeId: string, current: boolean) {
    setBusyId(routeId);
    setFeedback('');
    try {
      await setRouteActive(routeId, !current);
      setFeedback(`Route ${!current ? 'activated' : 'deactivated'}.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not update route.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemove(routeId: string) {
    setBusyId(routeId);
    setFeedback('');
    try {
      await removeRoute(routeId);
      if (editingId === routeId) closeModal();
      setFeedback('Route deleted.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not delete route.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHeading
        title="Collection Routes"
        description="Create, edit, and manage collection paths"
        backHref="/admin/manage"
        backLabel="Back to Manage"
      />
      {failed && <Text style={s.errorText}>Could not load routes.</Text>}
      {!!feedback && <Text style={s.successText}>{feedback}</Text>}

      <Card title={`All Routes (${routes.length})`} action="+ Create" onPress={openCreate}>
        {loading && routes.length === 0 ? (
          <Text style={s.muted}>Loading…</Text>
        ) : routes.length === 0 ? (
          <Text style={s.muted}>No routes created yet.</Text>
        ) : (
          routes.map((r, i) => {
            const busy = busyId === r.id;
            const areaLabel = r.barangays?.length ? r.barangays.join(', ') : r.areaName;
            const stopsCount = r.geojson?.coordinates?.length ?? 0;
            return (
              <View key={r.id} style={[s.listItem, i === routes.length - 1 && s.lineLast]}>
                <View style={s.spread}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.itemTitle}>{r.route_name}</Text>
                    <Text style={s.muted}>
                      {areaLabel}{stopsCount >= 2 ? ` · ${stopsCount} route points` : ''}
                    </Text>
                  </View>
                  <StatusBadge status={r.is_active ? 'active' : 'inactive'} />
                </View>
                <View style={s.spread}>
                  <View style={s.row}>
                    {r.is_active && <Link style={s.link} href={{ pathname: '/admin/schedules', params: { routeId: r.id } }}>Schedule</Link>}
                    <Pressable accessibilityRole="button" hitSlop={8} disabled={busy} onPress={() => startEdit(r)}>
                      <Text style={s.link}>Edit ›</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" hitSlop={8} disabled={busy} onPress={() => handleToggle(r.id, r.is_active)}>
                      <Text style={s.link}>{r.is_active ? 'Deactivate' : 'Activate'}</Text>
                    </Pressable>
                  </View>
                  {r.scheduleCount > 0 ? (
                    <Text style={s.muted}>{r.scheduleCount} schedule{r.scheduleCount === 1 ? '' : 's'} · Deactivate to archive</Text>
                  ) : (
                    <Pressable accessibilityRole="button" hitSlop={8} disabled={busy} onPress={() => handleRemove(r.id)}>
                      <Text style={[s.link, { color: '#853825' }]}>Delete</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })
        )}
      </Card>

      <FormModal
        visible={modalOpen}
        title={editingId ? `Edit Route (${form.route_name || 'Selected'})` : 'Create New Route'}
        onClose={closeModal}
      >
        <Text style={s.fieldLabel}>Route Name (auto-filled from selected barangays)</Text>
        <TextInput
          style={s.textInput}
          value={form.route_name}
          onChangeText={v => {
            nameEdited.current = v.trim().length > 0;
            setForm(f => ({ ...f, route_name: v }));
          }}
          placeholder="e.g. Barangay A + Barangay B Route"
          autoCapitalize="words"
        />
        <Text style={s.fieldLabel}>Service Areas / Barangays (select one or more)</Text>
        {activeAreas.length === 0 ? (
          <Text style={s.muted}>No active service areas — add a barangay first.</Text>
        ) : (
          <View style={s.chipRow}>
            {activeAreas.map(a => {
              const selected = form.area_ids.includes(a.id);
              return (
                <Pressable
                  key={a.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  onPress={() => toggleBarangay(a.id)}
                  style={[s.chip, selected && s.chipSelected]}
                >
                  <Text style={[s.chipText, selected && s.chipTextSelected]}>{a.name}</Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <Text style={s.fieldLabel}>Dynamic Route Builder</Text>
        <Text style={s.muted}>
          {matchingHouseholds.length
            ? `${matchingHouseholds.length} registered trash pin(s) found. Double-tap the map to set "Start here" and generate an animated route.`
            : form.area_ids.length
              ? 'No registered resident pins in the selected barangay(s) yet. Double-tap the map to set a start point.'
              : 'Select one or more barangays above to load registered resident trash pins.'}
        </Text>
        <BoundaryMap
          outline={emptyOutline}
          outlines={mapOutlines}
          draft={null}
          focus={mapFocus}
          households={matchingHouseholds}
          startPoint={startPoint}
          routePath={visibleRoutePath}
          routeHead={routeHead}
          onPoint={pos => { setStartPoint(pos); setAnimRun(n => n + 1); }}
        />
        <View style={s.chipRow}>
          {matchingHouseholds.length > 0 && (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setStartPoint([matchingHouseholds[0].longitude, matchingHouseholds[0].latitude]);
                setAnimRun(n => n + 1);
              }}
              style={s.secondaryButton}
            >
              <Text style={s.secondaryButtonText}>Start at first trash pin</Text>
            </Pressable>
          )}
          {dynamicPath.length >= 2 && (
            <Pressable
              accessibilityRole="button"
              onPress={() => setAnimRun(n => n + 1)}
              style={s.secondaryButton}
            >
              <Text style={s.secondaryButtonText}>Replay route animation</Text>
            </Pressable>
          )}
          {startPoint && (
            <Pressable
              accessibilityRole="button"
              onPress={() => setStartPoint(null)}
              style={s.secondaryButton}
            >
              <Text style={s.secondaryButtonText}>Clear start point</Text>
            </Pressable>
          )}
        </View>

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
            {submitting ? 'Saving…' : editingId ? 'Save Changes' : 'Create Route'}
          </Text>
        </Pressable>
      </FormModal>
    </>
  );
}
