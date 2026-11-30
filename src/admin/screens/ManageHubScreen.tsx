import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AdminIcon, type AdminIconName } from '../components/AdminIcon';
import { Card } from '../components/Card';
import { PageHeading } from '../components/PageHeading';
import { useAdminOperations } from '../data/useAdminOperations';
import { usePhase1 } from '../data/usePhase1';
import { forest, green, ink, mutedInk, styles as s } from '../styles/admin.styles';
import { filterRouteResidences } from '@/shared/utils/residenceFilters';

type ManageRow = {
  title: string;
  description: string;
  icon: AdminIconName;
  href: Href;
  badge: string;
};

type ManageGroup = {
  title: string;
  items: ManageRow[];
};

const ls = StyleSheet.create({
  banner: {
    backgroundColor: forest,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  bannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bannerEyebrow: {
    color: '#b7e9ab',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  bannerTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  bannerStats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  bannerStat: {
    flex: 1,
    minWidth: 92,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 2,
  },
  bannerStatValue: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  bannerStatLabel: {
    color: '#e2f0e5',
    fontSize: 11,
  },
  rowItem: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomColor: '#edf0ed',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowPressed: {
    opacity: 0.72,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: '#edf8ee',
    borderWidth: 1,
    borderColor: '#d7ebd9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: ink,
  },
  rowDesc: {
    fontSize: 12,
    color: mutedInk,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  countPill: {
    backgroundColor: '#e6f7e6',
    borderRadius: 20,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  countPillText: {
    color: '#146525',
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  chevron: {
    color: green,
    fontSize: 18,
    fontWeight: '700',
  },
});

export default function ManageHubScreen() {
  const { collectors, trucks, areas, routes, assignments, loading } = usePhase1();
  const { schedules, residences } = useAdminOperations();

  const activeCollectors = collectors.filter(c => c.status === 'active').length;
  const availableTrucks = trucks.filter(t => t.status === 'available').length;
  const hasCurrentResidence = (areaId: string, areaName: string) =>
    filterRouteResidences(residences, { areaId, areaName }).length > 0;
  const activeRoutes = routes.filter(r =>
    r.is_active && areas.some(area => area.id === r.area_id && area.is_active) &&
    hasCurrentResidence(r.area_id, r.areaName),
  ).length;
  const currentAreas = areas.filter(a =>
    a.is_active && (
      a.description !== 'Auto-populated from registered resident pickup locations' ||
      hasCurrentResidence(a.id, a.name)
    ),
  ).length;

  const formatCount = (count: number, unit: string) =>
    loading && count === 0 ? '—' : `${count} ${unit}`;

  const groups: ManageGroup[] = [
    {
      title: 'Personnel & Fleet',
      items: [
        {
          title: 'Collectors',
          description: 'Activate, suspend, and review collector accounts',
          icon: 'Residents',
          href: '/admin/collectors',
          badge: formatCount(activeCollectors, 'active'),
        },
        {
          title: 'Garbage Trucks',
          description: 'Register fleet units, capacity, and availability',
          icon: 'truck',
          href: '/admin/trucks',
          badge: formatCount(availableTrucks, 'ready'),
        },
      ],
    },
    {
      title: 'Areas & Routing',
      items: [
        {
          title: 'Barangays',
          description: 'Manage barangays populated from resident pickup locations',
          icon: 'Routes',
          href: '/admin/barangays',
          badge: formatCount(currentAreas, 'areas'),
        },
        {
          title: 'Collection Routes',
          description: 'Organize collection paths per barangay',
          icon: 'Routes',
          href: '/admin/manage-routes',
          badge: formatCount(activeRoutes, 'routes'),
        },
      ],
    },
    {
      title: 'Dispatch & Calendar',
      items: [
        {
          title: 'Collection Schedules',
          description: 'Set collection dates, time windows, and routes',
          icon: 'calendar',
          href: '/admin/schedules',
          badge: formatCount(schedules.filter(sc => sc.status === 'scheduled').length, 'open'),
        },
        {
          title: 'Driver & Truck Assignments',
          description: 'Pair collectors and trucks with scheduled shifts',
          icon: 'clipboard',
          href: '/admin/assignments',
          badge: formatCount(assignments.length, 'assigned'),
        },
      ],
    },
  ];

  return (
    <>
      <PageHeading
        title="Operations & Setup"
        description="Configure personnel, fleet, coverage areas, and dispatch"
      />

      <View style={ls.banner}>
        <View style={ls.bannerHeader}>
          <View>
            <Text style={ls.bannerEyebrow}>Readiness</Text>
            <Text style={ls.bannerTitle}>Phase 1 Operations Center</Text>
          </View>
          <AdminIcon name="clipboard" size={20} color="#b7e9ab" />
        </View>
        <View style={ls.bannerStats}>
          <View style={ls.bannerStat}>
            <Text style={ls.bannerStatValue}>{loading && collectors.length === 0 ? '—' : activeCollectors}</Text>
            <Text style={ls.bannerStatLabel}>Active Collectors</Text>
          </View>
          <View style={ls.bannerStat}>
            <Text style={ls.bannerStatValue}>{loading && trucks.length === 0 ? '—' : availableTrucks}</Text>
            <Text style={ls.bannerStatLabel}>Ready Trucks</Text>
          </View>
          <View style={ls.bannerStat}>
            <Text style={ls.bannerStatValue}>{loading && routes.length === 0 ? '—' : activeRoutes}</Text>
            <Text style={ls.bannerStatLabel}>Active Routes</Text>
          </View>
        </View>
      </View>

      {groups.map(group => (
        <Card key={group.title} title={group.title}>
          {group.items.map((item, index) => (
            <Pressable
              key={String(item.href)}
              accessibilityRole="button"
              accessibilityLabel={`${item.title}: ${item.description}`}
              onPress={() => router.push(item.href)}
              style={({ pressed }) => [
                ls.rowItem,
                index === group.items.length - 1 && s.lineLast,
                pressed && ls.rowPressed,
              ]}
            >
              <View style={ls.iconBox}>
                <AdminIcon name={item.icon} size={20} color="#16822e" />
              </View>
              <View style={ls.rowBody}>
                <Text style={ls.rowTitle}>{item.title}</Text>
                <Text style={ls.rowDesc} numberOfLines={1}>{item.description}</Text>
              </View>
              <View style={ls.rowRight}>
                <View style={ls.countPill}>
                  <Text style={ls.countPillText}>{item.badge}</Text>
                </View>
                <Text style={ls.chevron}>›</Text>
              </View>
            </Pressable>
          ))}
        </Card>
      ))}
    </>
  );
}
