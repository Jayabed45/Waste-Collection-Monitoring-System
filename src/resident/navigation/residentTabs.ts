import type { PortalTab } from '@/shared/navigation/PortalNavigation';

export const residentTabs = [
  { label: 'Home', href: '/resident', icon: 'Dashboard' },
  { label: 'Track', href: '/resident/track', icon: 'Routes' },
  { label: 'Schedules', href: '/resident/schedules', icon: 'calendar' },
  { label: 'Profile', href: '/resident/profile', icon: 'Residents' },
] as const satisfies readonly PortalTab[];
