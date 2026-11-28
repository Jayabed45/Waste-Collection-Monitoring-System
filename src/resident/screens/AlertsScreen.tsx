import { AlertsView } from '@/shared/components/AlertsView';
import { useResidentData } from '../data/useResidentData';

const residentFilters = [
  { key: 'all', label: 'All' },
  { key: 'proximity', label: 'Approaching Truck' },
  { key: 'schedule', label: 'Schedule Changes' },
  { key: 'announcement', label: 'Announcements' },
] as const;

export default function ResidentAlertsScreen() {
  const { announcements } = useResidentData();

  return (
    <AlertsView
      description="Approaching truck alerts, schedule updates, and barangay announcements"
      filters={residentFilters}
      announcements={announcements}
    />
  );
}
