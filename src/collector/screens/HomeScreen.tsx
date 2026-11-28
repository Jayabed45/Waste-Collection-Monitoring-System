import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { useAuthSession } from '@/features/auth/AuthSession';
import { AppIcon } from '@/shared/components/AppIcon';
import { Card } from '@/shared/components/Card';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { useNotifications } from '@/shared/data/useNotifications';
import { green, styles as base } from '@/shared/styles/portal.styles';
import { useCollectorData } from '../data/useCollectorData';
import { styles as c } from '../styles/collector.styles';

export default function CollectorHomeScreen() {
  const { profile } = useAuthSession();
  const { assignments, trips, logs, primaryTruck, activeTrip, loading, failed } = useCollectorData();
  const { unreadCount } = useNotifications();

  const todayIso = new Date().toISOString().slice(0, 10);
  const todaysQueue = assignments.filter(item => item.schedule?.collection_date === todayIso);
  const queue = todaysQueue.length > 0 ? todaysQueue : assignments.slice(0, 4);

  const activeAssignment =
    (activeTrip ? assignments.find(item => item.id === activeTrip.assignment_id) : undefined) ??
    queue[0] ??
    null;

  const collected = logs.filter(log => log.status === 'collected').length;
  const missed = logs.filter(log => log.status === 'missed').length;
  const skipped = logs.filter(log => log.status === 'skipped').length;
  const totalLogs = logs.length;
  const collectedPct = totalLogs > 0 ? Math.round((collected / totalLogs) * 100) : 0;
  const completedTrips = trips.filter(trip => trip.status === 'completed').length;

  return (
    <>
      <View
        style={[
          c.dispatchHero,
          activeTrip?.status === 'paused' && c.dispatchPaused,
          !activeTrip && c.dispatchIdle,
        ]}
      >
        <View style={c.heroTop}>
          <Text style={c.heroEyebrow}>
            {profile?.full_name ? `Driver · ${profile.full_name}` : 'Collector Dispatch'}
          </Text>
          <View style={c.heroPill}>
            <View style={c.heroDot} />
            <Text style={c.heroPillText}>
              {activeTrip ? activeTrip.status : assignments.length > 0 ? 'Assigned' : 'Standby'}
            </Text>
          </View>
        </View>

        <Text style={c.heroTitle}>
          {activeAssignment?.route?.route_name ?? 'No Route Dispatched Yet'}
        </Text>
        <Text style={c.heroSub}>
          {activeAssignment
            ? [
                activeAssignment.area?.name,
                activeAssignment.schedule
                  ? `${activeAssignment.schedule.start_time.slice(0, 5)}–${activeAssignment.schedule.end_time.slice(0, 5)}`
                  : null,
                activeAssignment.schedule?.waste_type,
              ]
                .filter(Boolean)
                .join(' · ')
            : 'Assigned collection shifts will appear here once scheduled by admin.'}
        </Text>

        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.replace(
              activeAssignment
                ? { pathname: '/collector/active', params: { assignmentId: activeAssignment.id } }
                : '/collector/active',
            )
          }
          style={({ pressed }) => [c.heroCta, pressed && base.buttonPressed]}
        >
          <Text style={c.heroCtaText}>
            {activeTrip ? 'Open Active Collection →' : 'Start Route Shift →'}
          </Text>
        </Pressable>
      </View>

      {failed && <Text style={base.muted}>Could not refresh collector dispatch data.</Text>}

      <View style={c.truckStrip}>
        <View style={base.metricIcon}>
          <AppIcon name="truck" size={24} color={green} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={base.spread}>
            <Text style={base.itemTitle}>
              {primaryTruck ? `Truck ${primaryTruck.truck_number}` : 'No Assigned Vehicle'}
            </Text>
            {primaryTruck ? <StatusBadge status={primaryTruck.status} /> : null}
          </View>
          {primaryTruck ? (
            <View style={base.row}>
              <View style={c.plateTag}>
                <Text style={c.plateTagText}>{primaryTruck.plate_number}</Text>
              </View>
              <Text style={base.muted}>{primaryTruck.capacity_kg} kg load capacity</Text>
            </View>
          ) : (
            <Text style={base.muted}>Vehicle details will display once assigned.</Text>
          )}
        </View>
      </View>

      <Card
        title={todaysQueue.length > 0 ? 'Today’s Route Queue' : 'Assigned Route Queue'}
        action="All tasks"
        onPress={() => router.replace('/collector/assignments')}
      >
        {loading && queue.length === 0 ? (
          <Text style={base.muted}>Loading route queue…</Text>
        ) : queue.length === 0 ? (
          <Text style={base.muted}>No routes in your queue yet.</Text>
        ) : (
          queue.map((item, index) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              onPress={() => router.replace({ pathname: '/collector/active', params: { assignmentId: item.id } })}
              style={({ pressed }) => [
                c.queueRow,
                index === queue.length - 1 && base.lineLast,
                pressed && base.buttonPressed,
              ]}
            >
              <View style={c.queueIndex}>
                <Text style={c.queueIndexText}>{String(index + 1).padStart(2, '0')}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={base.itemTitle}>{item.route?.route_name ?? 'Assigned Route'}</Text>
                <Text style={base.muted}>
                  {[
                    item.area?.name,
                    item.schedule
                      ? `${item.schedule.collection_date} (${item.schedule.start_time.slice(0, 5)}–${item.schedule.end_time.slice(0, 5)})`
                      : null,
                    item.schedule?.waste_type,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
              <StatusBadge status={item.trip?.status ?? item.schedule?.status ?? 'scheduled'} />
            </Pressable>
          ))
        )}
      </Card>

      <Card title="Collection Summary" action="History" onPress={() => router.replace('/collector/history')}>
        <View style={base.spread}>
          <Text style={base.muted}>Stop completion rate ({completedTrips} completed trips)</Text>
          <Text style={base.valueText}>{collectedPct}%</Text>
        </View>
        <View style={c.progressTrack}>
          <View style={[c.progressFill, { width: `${collectedPct}%` }]} />
        </View>
        <View style={c.statRow}>
          <View style={c.statBox}>
            <Text style={c.statValue}>{collected}</Text>
            <Text style={c.statLabel}>Collected</Text>
          </View>
          <View style={c.statBox}>
            <Text style={c.statValue}>{missed}</Text>
            <Text style={c.statLabel}>Missed</Text>
          </View>
          <View style={c.statBox}>
            <Text style={c.statValue}>{skipped}</Text>
            <Text style={c.statLabel}>Skipped</Text>
          </View>
        </View>
      </Card>

      <Card title="Dispatch Actions">
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/collector/reports')}
          style={({ pressed }) => [base.line, pressed && base.buttonPressed]}
        >
          <AppIcon name="Reports" size={18} color={green} />
          <Text style={base.label}>Report Truck Breakdown / Road Blockage</Text>
          <Text style={base.link}>Report ›</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/collector/alerts')}
          style={({ pressed }) => [base.line, base.lineLast, pressed && base.buttonPressed]}
        >
          <AppIcon name="bell" size={18} color={green} />
          <Text style={base.label}>
            Dispatch Notifications{unreadCount > 0 ? ` (${unreadCount} unread)` : ''}
          </Text>
          <Text style={base.link}>View ›</Text>
        </Pressable>
      </Card>
    </>
  );
}
