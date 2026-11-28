import { UserReportsView } from '@/shared/components/UserReportsView';

const residentCategories = ['Waste ready for pickup', 'Missed Pickup', 'Illegal Dumping', 'Overflowing Bin', 'Schedule Concern', 'Other'] as const;

export default function ResidentReportsScreen() {
  return (
    <UserReportsView
      description="Report household waste for pickup or submit a collection issue"
      formTitle="Report waste or a collection issue"
      categories={residentCategories}
      placeholder="For pickup, describe the waste at your registered home and how much is ready."
    />
  );
}
