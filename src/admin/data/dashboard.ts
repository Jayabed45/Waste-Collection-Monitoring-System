export const statuses = [
  { label: 'Completed', count: 286, color: '#248c36' },
  { label: 'In progress', count: 36, color: '#b7e9ab' },
  { label: 'Pending', count: 14, color: '#dedfde' },
];
export const totalCollections = statuses.reduce((sum, status) => sum + status.count, 0);
export const completedPercent = Math.round(statuses[0].count / totalCollections * 100);

export const routes = [
  { area: 'Malaya', time: 'Today, 2:00 PM', residents: 183, active: true },
  { area: 'Pag-asa', time: 'Today, 3:30 PM', residents: 164, active: true },
  { area: 'Mabini', time: 'Tomorrow, 8:00 AM', residents: 192, active: false },
  { area: 'Poblacion', time: 'Tomorrow, 9:00 AM', residents: 175, active: true },
  { area: 'San Jose', time: 'Tomorrow, 10:30 AM', residents: 120, active: false },
  { area: 'Bagong Silang', time: 'Tomorrow, 1:00 PM', residents: 146, active: false },
  { area: 'Sampaguita', time: 'Tomorrow, 2:00 PM', residents: 127, active: false },
  { area: 'San Isidro', time: 'Tomorrow, 3:30 PM', residents: 141, active: false },
];
export const residents = routes.reduce((sum, route) => sum + route.residents, 0);
export const activeRoutes = routes.filter(route => route.active);
