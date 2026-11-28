import type { PortalTab } from '@/shared/navigation/PortalNavigation';

export const collectorTabs = [
  { label: 'Home', href: '/collector', icon: 'Dashboard' },
  { label: 'Tasks', href: '/collector/assignments', icon: 'clipboard' },
  { label: 'Collection', href: '/collector/active', icon: 'Collections' },
  { label: 'History', href: '/collector/history', icon: 'calendar' },
  { label: 'Profile', href: '/collector/profile', icon: 'Residents' },
] as const satisfies readonly PortalTab[];
