import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { FormModal } from '@/admin/components/FormModal';
import { ResidenceLocationForm } from '../components/ResidenceLocationForm';
import { Card } from '@/shared/components/Card';
import { PageHeading } from '@/shared/components/PageHeading';
import { LogoutCard, ProfileAccountCard } from '@/shared/components/ProfileAccountCard';
import { SummaryRow } from '@/shared/components/SummaryRow';
import { styles as s } from '@/shared/styles/portal.styles';
import { useResidentData } from '../data/useResidentData';

export default function ResidentProfileScreen() {
  const { residence, area, areas, loading, failed, reload, saveResidence, removeResidence } = useResidentData();
  const [editingLocation, setEditingLocation] = useState(false);
  const [confirmingRemoval, setConfirmingRemoval] = useState(false);
  const [locationFeedback, setLocationFeedback] = useState<{ text: string; isError: boolean } | null>(null);
  const [removing, setRemoving] = useState(false);

  function toggleEditLocation() {
    setEditingLocation(prev => !prev);
    setLocationFeedback(null);
  }

  function confirmRemove() {
    setLocationFeedback(null);
    setConfirmingRemoval(true);
  }

  async function removeLocation() {
    setRemoving(true);
    setLocationFeedback(null);
    try {
      await removeResidence();
      setLocationFeedback({ text: 'Registered location removed.', isError: false });
    } catch (e) {
      setLocationFeedback({ text: e instanceof Error ? e.message : 'Could not remove location.', isError: true });
    } finally {
      setRemoving(false);
      setConfirmingRemoval(false);
    }
  }

  return (
    <>
      <PageHeading title="Profile" description="Personal details, registered home location, and tools" />

      <ProfileAccountCard title="Personal Information" />

      <Card
        title="Registered Home Location"
        action={residence ? 'Edit' : 'Register'}
        onPress={toggleEditLocation}
      >
        {residence ? (
            <>
              <SummaryRow label="Address" value={residence.address} />
              <SummaryRow label="Service area" value={area?.name ?? '—'} />
              <SummaryRow
                label="Coordinates"
                value={`${residence.latitude.toFixed(5)}, ${residence.longitude.toFixed(5)}`}
                last
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Remove registered location"
                disabled={removing}
                onPress={confirmRemove}
                style={[s.logoutError, { marginTop: 10, borderRadius: 8, alignItems: 'center', justifyContent: 'center', minHeight: 44 }]}
              >
                <Text style={{ color: '#853825', fontWeight: '600', fontSize: 14 }}>
                  {removing ? 'Removing...' : 'Remove registered location'}
                </Text>
              </Pressable>
            </>
          ) : (
            <Text style={s.muted}>No home location registered yet.</Text>
          )}
        {locationFeedback ? (
          <Text accessibilityRole="alert" style={locationFeedback.isError ? s.errorText : s.successText}>
            {locationFeedback.text}
          </Text>
        ) : null}
      </Card>

      <FormModal
        visible={confirmingRemoval}
        title="Remove registered location?"
        onClose={() => { if (!removing) setConfirmingRemoval(false); }}
      >
        <Text style={s.muted}>
          This removes your current pickup point. Submitted collection history will be kept.
        </Text>
        <View style={[s.row, { justifyContent: 'flex-end', marginTop: 8 }]}>
          <Pressable
            accessibilityRole="button"
            disabled={removing}
            onPress={() => setConfirmingRemoval(false)}
            style={s.secondaryButton}
          >
            <Text style={s.secondaryButtonText}>Cancel</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={removing}
            onPress={() => void removeLocation()}
            style={[s.primaryButton, { backgroundColor: '#853825' }]}
          >
            <Text style={s.primaryButtonText}>{removing ? 'Removing...' : 'Remove location'}</Text>
          </Pressable>
        </View>
      </FormModal>

      <FormModal visible={editingLocation} title={residence ? 'Edit pickup location' : 'Register pickup location'}
        onClose={() => setEditingLocation(false)}>
        {loading ? <Text style={s.muted}>Loading service areas...</Text> : failed ? <>
          <Text style={s.errorText}>Could not load your location details.</Text>
          <Pressable accessibilityRole="button" onPress={() => void reload()}><Text style={s.link}>Retry</Text></Pressable>
        </> : <ResidenceLocationForm areas={areas} residence={residence} save={saveResidence}
          onSaved={() => {
            setEditingLocation(false);
            setLocationFeedback({ text: 'Registered pickup location saved.', isError: false });
          }} />}
      </FormModal>

      <Card title="More Resident Tools">
        <Pressable accessibilityRole="button" onPress={() => router.push('/resident/reports')} style={s.line}>
          <Text style={s.label}>Reports & Complaints</Text>
          <Text style={s.link}>Open ›</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push('/resident/history')} style={s.line}>
          <Text style={s.label}>Collection History</Text>
          <Text style={s.link}>Open ›</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push('/resident/guide')} style={[s.line, s.lineLast]}>
          <Text style={s.label}>Waste Segregation Guide</Text>
          <Text style={s.link}>Open ›</Text>
        </Pressable>
      </Card>

      <LogoutCard />
    </>
  );
}
