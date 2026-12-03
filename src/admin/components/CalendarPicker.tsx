import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { green, ink, mutedInk, styles as s } from '../styles/admin.styles';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  return toIsoDate(dt.getFullYear(), dt.getMonth(), dt.getDate());
}

const cs = StyleSheet.create({
  wrapper: {
    borderWidth: 1,
    borderColor: '#dfe5e0',
    borderRadius: 12,
    backgroundColor: '#fafafa',
    padding: 8,
    gap: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: ink,
  },
  navBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#d0d9d2',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: green,
  },
  weekRow: {
    flexDirection: 'row',
  },
  weekCell: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
    color: mutedInk,
    paddingVertical: 0,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.285%',
    height: 31,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 7,
  },
  dayToday: {
    borderWidth: 1,
    borderColor: green,
  },
  daySelected: {
    backgroundColor: green,
  },
  dayText: {
    fontSize: 12,
    fontWeight: '500',
    color: ink,
    fontVariant: ['tabular-nums'],
  },
  dayTextSelected: {
    color: '#ffffff',
    fontWeight: '700',
  },
  dayTextMuted: {
    color: '#9aa79f',
  },
});

export function CalendarPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (isoDate: string) => void;
}) {
  const todayIso = useMemo(() => {
    const now = new Date();
    return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const initialYear = value ? Number(value.slice(0, 4)) : Number(todayIso.slice(0, 4));
  const initialMonth = value ? Number(value.slice(5, 7)) - 1 : Number(todayIso.slice(5, 7)) - 1;

  const [viewYear, setViewYear] = useState(initialYear);
  const [viewMonth, setViewMonth] = useState(initialMonth);

  const cells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const list: (number | null)[] = [];
    for (let i = 0; i < firstWeekday; i++) list.push(null);
    for (let d = 1; d <= daysInMonth; d++) list.push(d);
    while (list.length % 7 !== 0) list.push(null);
    return list;
  }, [viewYear, viewMonth]);

  function stepMonth(delta: number) {
    const dt = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth());
  }

  function pickQuick(iso: string) {
    onChange(iso);
    setViewYear(Number(iso.slice(0, 4)));
    setViewMonth(Number(iso.slice(5, 7)) - 1);
  }

  const tomorrowIso = useMemo(() => addDays(todayIso, 1), [todayIso]);
  const nextWeekIso = useMemo(() => addDays(todayIso, 7), [todayIso]);

  return (
    <View style={{ gap: 5 }}>
      <View style={[s.chipRow, { gap: 6 }]}>
        {[
          { label: 'Today', iso: todayIso },
          { label: 'Tomorrow', iso: tomorrowIso },
          { label: '+7 Days', iso: nextWeekIso },
        ].map(opt => (
          <Pressable
            key={opt.label}
            accessibilityRole="button"
            onPress={() => pickQuick(opt.iso)}
            style={[s.chip, { paddingHorizontal: 10, paddingVertical: 7 }, value === opt.iso && s.chipSelected]}
          >
            <Text style={[s.chipText, value === opt.iso && s.chipTextSelected]}>{opt.label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={cs.wrapper}>
        <View style={cs.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => stepMonth(-1)} style={cs.navBtn}>
            <Text style={cs.navBtnText}>‹</Text>
          </Pressable>
          <Text style={cs.monthLabel}>
            {MONTHS[viewMonth]} {viewYear}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Next month" onPress={() => stepMonth(1)} style={cs.navBtn}>
            <Text style={cs.navBtnText}>›</Text>
          </Pressable>
        </View>

        <View style={cs.weekRow}>
          {WEEKDAYS.map(day => (
            <Text key={day} style={cs.weekCell}>{day}</Text>
          ))}
        </View>

        <View style={cs.grid}>
          {cells.map((day, idx) => {
            if (!day) return <View key={`empty-${idx}`} style={cs.dayCell} />;
            const iso = toIsoDate(viewYear, viewMonth, day);
            const selected = value === iso;
            const isToday = iso === todayIso;
            const isPast = iso < todayIso;
            return (
              <Pressable
                key={iso}
                accessibilityRole="button"
                accessibilityLabel={iso}
                onPress={() => onChange(iso)}
                style={[cs.dayCell, isToday && cs.dayToday, selected && cs.daySelected]}
              >
                <Text style={[cs.dayText, isPast && cs.dayTextMuted, selected && cs.dayTextSelected]}>
                  {day}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}
