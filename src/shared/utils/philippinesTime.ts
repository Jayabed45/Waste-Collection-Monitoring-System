const PHILIPPINES_TIME_ZONE = 'Asia/Manila';

function dateParts(date: Date) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: PHILIPPINES_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
}

export function philippinesDateISO(date = new Date()): string {
  const parts = dateParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function formatPhilippinesTime(value: string | number | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  return `${new Intl.DateTimeFormat('en-PH', {
    timeZone: PHILIPPINES_TIME_ZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date)} PHT`;
}

export function formatPhilippinesWallTime(value: string): string {
  const [hourText = '0', minuteText = '00'] = value.split(':');
  const hour = Number(hourText);
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) return value;
  const suffix = hour < 12 ? 'AM' : 'PM';
  const hour12 = hour % 12 || 12;
  return `${hour12}:${minuteText.slice(0, 2).padStart(2, '0')} ${suffix}`;
}

export function formatPhilippinesDateTime(value: string | number | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  return `${new Intl.DateTimeFormat('en-PH', {
    timeZone: PHILIPPINES_TIME_ZONE,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date)} PHT`;
}

export function philippinesScheduleStart(collectionDate: string, startTime: string): Date {
  return philippinesScheduleInstant(collectionDate, startTime);
}

export function philippinesScheduleEnd(collectionDate: string, endTime: string): Date {
  return philippinesScheduleInstant(collectionDate, endTime);
}

function philippinesScheduleInstant(collectionDate: string, wallTime: string): Date {
  const [year, month, day] = collectionDate.split('-').map(Number);
  const [hour, minute] = wallTime.split(':').map(Number);
  // Schedules store Philippines wall-clock time (UTC+8); convert it to an absolute instant.
  return new Date(Date.UTC(year, month - 1, day, hour - 8, minute));
}
