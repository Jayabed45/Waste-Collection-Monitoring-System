import { AlertsView } from '@/shared/components/AlertsView';
import { useCollectorData } from '../data/useCollectorData';

const collectorFilters = [
  { key: 'all', label: 'All' },
  { key: 'assignment', label: 'New Assignments' },
  { key: 'schedule', label: 'Schedule Changes' },
  { key: 'announcement', label: 'Announcements' },
] as const;

export default function CollectorAlertsScreen() {
  const { announcements } = useCollectorData();

  return (
    <AlertsView
      description="New assignments, schedule changes, and admin announcements"
      filters={collectorFilters}
      announcements={announcements}
    />
  );
}
