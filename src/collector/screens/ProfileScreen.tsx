import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, Switch, Text, View } from 'react-native';

import { useAuthSession } from '@/features/auth/AuthSession';
import { Card } from '@/shared/components/Card';
import { LogoutCard, ProfileAccountCard } from '@/shared/components/ProfileAccountCard';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { SummaryRow } from '@/shared/components/SummaryRow';
import { green, styles as base } from '@/shared/styles/portal.styles';
import { useCollectorData } from '../data/useCollectorData';
import { styles as c } from '../styles/collector.styles';

function getInitials(name?: string) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CL';
  return parts
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() ?? '')
    .join('');
}

export default function CollectorProfileScreen() {
  const { profile } = useAuthSession();
  const { primaryTruck } = useCollectorData();
  const [gpsSharing, setGpsSharing] = useState(true);
  const [dispatchAlerts, setDispatchAlerts] = useState(true);

  return (
    <>
      <View style={c.driverBadge}>
        <View style={c.avatarCircle}>
          <Text style={c.avatarText}>{getInitials(profile?.full_name)}</Text>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={base.spread}>
            <Text style={base.heading}>{profile?.full_name || 'Field Collector'}</Text>
            <StatusBadge status={profile?.status ?? 'active'} />
          </View>
          <Text style={base.muted}>
            {primaryTruck
              ? `Assigned Truck ${primaryTruck.truck_number} · ${primaryTruck.plate_number}`
              : 'Waste Collection Field Crew'}
          </Text>
        </View>
      </View>

      <ProfileAccountCard title="Collector Information" />

      <Card title="Assigned Vehicle">
        {primaryTruck ? (
          <>
            <SummaryRow label="Truck number" value={primaryTruck.truck_number} />
            <SummaryRow label="Plate number" value={primaryTruck.plate_number} />
            <SummaryRow label="Capacity" value={`${primaryTruck.capacity_kg} kg`} last />
          </>
        ) : (
          <Text style={base.muted}>No truck currently assigned.</Text>
        )}
      </Card>

      <Card title="Account & Shift Settings">
        <View style={base.line}>
          <Text style={base.label}>Live GPS telemetry during active shifts</Text>
          <Switch
            accessibilityLabel="Live GPS telemetry during active shifts"
            value={gpsSharing}
            onValueChange={setGpsSharing}
            trackColor={{ false: '#c8d2cc', true: '#9bd8a4' }}
            thumbColor={gpsSharing ? green : '#f4f4f4'}
          />
        </View>
        <View style={[base.line, base.lineLast]}>
          <Text style={base.label}>New assignment & schedule alerts</Text>
          <Switch
            accessibilityLabel="New assignment and schedule alerts"
            value={dispatchAlerts}
            onValueChange={setDispatchAlerts}
            trackColor={{ false: '#c8d2cc', true: '#9bd8a4' }}
            thumbColor={dispatchAlerts ? green : '#f4f4f4'}
          />
        </View>
      </Card>

      <Card title="Field Operations">
        <Pressable accessibilityRole="button" onPress={() => router.push('/collector/reports')} style={base.line}>
          <Text style={base.label}>Incident Reports</Text>
          <Text style={base.link}>Open ›</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/collector/alerts')}
          style={[base.line, base.lineLast]}
        >
          <Text style={base.label}>Dispatch Notifications</Text>
          <Text style={base.link}>Open ›</Text>
        </Pressable>
      </Card>

      <LogoutCard />
    </>
  );
}
