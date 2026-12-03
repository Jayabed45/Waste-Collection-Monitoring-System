import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { Role } from '@/backend/auth/auth.service';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { CityHouseholdMap } from '../components/CityHouseholdMap';
import type { Outline } from '../components/areaGeometry';
import { Card } from '../components/Card';
import { PageHeading } from '../components/PageHeading';
import { useAdminOperations } from '../data/useAdminOperations';
import { styles as s } from '../styles/admin.styles';

const emptyOutline: Outline = [];
const inspectMap = () => {};

export default function ResidentsScreen() {
  const { profiles, residences, areas, loading, failed, setUserAccess } = useAdminOperations();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [emailWarning, setEmailWarning] = useState('');

  const [cityKey, setCityKey] = useState('');
  const [chooseCity, setChooseCity] = useState(false);
  const cities = new Map(areas.filter(area => area.city && area.province)
    .map(area => [JSON.stringify([area.province, area.city]), { city: area.city!, region: area.province! }]));
  for (const home of residences) {
    const city = home.city?.trim();
    const region = home.region?.trim();
    if (city && region) cities.set(JSON.stringify([region, city]), { city, region });
  }
  const selectedCity = cities.get(cityKey);

  const pendingAccounts = profiles.filter(p => p.status === 'pending');

  async function approve(userId: string, role: Role) {
    setBusyId(userId);
    setFeedback('');
    setEmailWarning('');
    try {
      const result = await setUserAccess(userId, role, 'active');
      setFeedback(result.emailSent
        ? `Resident approved. Approval email sent to their registered email address.`
        : `Account activated as ${role}.`);
      if (!result.emailSent) setEmailWarning(`Account is active, but the approval email was not sent: ${result.emailError || 'Check Gmail SMTP secrets and Edge Function logs.'}`);
    } catch (error) {
      const message = error instanceof Error
        ? error.message
        : typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string'
          ? error.message
          : 'Could not update account access. Check the account-access RPC and administrator permissions in Supabase.';
      setFeedback(message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHeading title="Users & Residents" description="Pending approvals and registered households" />
      {failed && <Text style={s.muted}>Could not load user directory.</Text>}
      {feedback ? <Text style={s.successText}>{feedback}</Text> : null}
      {emailWarning ? <Text style={s.errorText}>{emailWarning}</Text> : null}

      <Card title="Household pickup map">
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: chooseCity }}
          style={s.secondaryButton} onPress={() => setChooseCity(open => !open)}>
          <Text style={s.secondaryButtonText}>{selectedCity?.city || 'All registered pickup locations'}</Text>
        </Pressable>
        {chooseCity && <View>
          <Pressable accessibilityRole="button" style={s.listItem} onPress={() => { setCityKey(''); setChooseCity(false); }}>
            <Text style={s.itemTitle}>All registered pickup locations</Text>
          </Pressable>
          {[...cities].sort((a, b) => a[1].city.localeCompare(b[1].city)).map(([key, place]) =>
            <Pressable key={key} accessibilityRole="button" style={s.listItem}
              onPress={() => { setCityKey(key); setChooseCity(false); }}>
              <Text style={s.itemTitle}>{place.city}, {place.region}</Text>
            </Pressable>)}
        </View>}
        <CityHouseholdMap region={selectedCity?.region ?? ''} city={selectedCity?.city ?? ''} outline={emptyOutline} draft={null}
          focus={null} onPoint={inspectMap} fitHomes />
      </Card>

      <Card title={`Pending Approvals (${pendingAccounts.length})`}>
        {loading && profiles.length === 0 ? (
          <Text style={s.muted}>Loading accounts…</Text>
        ) : pendingAccounts.length === 0 ? (
          <Text style={s.muted}>No pending account requests.</Text>
        ) : (
          pendingAccounts.map((account, index) => {
            const busy = busyId === account.id;
            return (
              <View key={account.id} style={[s.listItem, index === pendingAccounts.length - 1 && s.lineLast]}>
                <View style={s.spread}>
                  <Text style={s.itemTitle}>{account.full_name || 'Unnamed User'}</Text>
                  <StatusBadge status={account.status} />
                </View>
                <View style={s.chipRow}>
                  {(['resident', 'collector', 'admin'] as const).map(role => (
                    <Pressable
                      key={role}
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() => approve(account.id, role)}
                      style={({ pressed }) => [s.secondaryButton, (pressed || busy) && s.buttonPressed]}
                    >
                      <Text style={s.secondaryButtonText}>Approve {role}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            );
          })
        )}
      </Card>

      <Card title={`Registered Residences (${residences.length})`}>
        {residences.length === 0 ? (
          <Text style={s.muted}>No registered residences available.</Text>
        ) : (
          residences.map((item, index) => (
            <View key={item.id} style={[s.listItem, index === residences.length - 1 && s.lineLast]}>
              <View style={s.spread}>
                <Text style={s.itemTitle}>{item.residentName}</Text>
                <StatusBadge status={item.areaName} />
              </View>
              <Text style={s.itemBody}>{item.address}</Text>
            </View>
          ))
        )}
      </Card>
    </>
  );
}
