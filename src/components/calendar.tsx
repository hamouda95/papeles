import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { colors, radius, space } from '@/constants/theme';
import { toIsoDate } from '@/lib/places';

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

type Props = {
  value: string | null; // AAAA-MM-JJ
  onChange: (iso: string) => void;
  minDate?: string; // AAAA-MM-JJ (inclus)
  maxDate?: string; // AAAA-MM-JJ (inclus)
};

// Calendrier mensuel, semaine commençant le lundi. Fonctionne pareil sur iOS, Android et web.
export function Calendar({ value, onChange, minDate, maxDate }: Props) {
  const initial = value ?? minDate ?? toIsoDate(new Date());
  const [year, setYear] = useState(Number(initial.slice(0, 4)));
  const [month, setMonth] = useState(Number(initial.slice(5, 7)) - 1);
  const today = toIsoDate(new Date());

  const offset = (new Date(year, month, 1).getDay() + 6) % 7; // lundi = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7) cells.push(null);

  const monthLabel = new Date(year, month, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  const iso = (day: number) => toIsoDate(new Date(year, month, day));
  const firstOfMonth = toIsoDate(new Date(year, month, 1));
  const lastOfMonth = toIsoDate(new Date(year, month, daysInMonth));
  const canPrev = !minDate || firstOfMonth > minDate;
  const canNext = !maxDate || lastOfMonth < maxDate;

  function shift(delta: number) {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  }

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.border,
        padding: space.md,
        gap: space.sm,
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <NavButton label="‹" onPress={() => shift(-1)} disabled={!canPrev} accessibilityLabel="Mois précédent" />
        <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text, textTransform: 'capitalize' }}>{monthLabel}</Text>
        <NavButton label="›" onPress={() => shift(1)} disabled={!canNext} accessibilityLabel="Mois suivant" />
      </View>

      <View style={{ flexDirection: 'row' }}>
        {WEEKDAYS.map((d, i) => (
          <Text key={i} style={{ flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '600', color: colors.textMuted }}>
            {d}
          </Text>
        ))}
      </View>

      {Array.from({ length: cells.length / 7 }, (_, row) => (
        <View key={row} style={{ flexDirection: 'row' }}>
          {cells.slice(row * 7, row * 7 + 7).map((day, i) => {
            if (day === null) return <View key={i} style={{ flex: 1, height: 42 }} />;
            const d = iso(day);
            const disabled = (minDate && d < minDate) || (maxDate && d > maxDate);
            const selected = d === value;
            const isToday = d === today;
            return (
              <Pressable
                key={i}
                disabled={!!disabled}
                onPress={() => onChange(d)}
                accessibilityRole="button"
                accessibilityState={{ selected, disabled: !!disabled }}
                accessibilityLabel={new Date(year, month, day).toLocaleDateString('fr-FR', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
                style={{ flex: 1, height: 42, alignItems: 'center', justifyContent: 'center' }}>
                <View
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 19,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: selected ? colors.primary : 'transparent',
                    borderWidth: isToday && !selected ? 1 : 0,
                    borderColor: colors.primary,
                  }}>
                  <Text
                    style={{
                      fontSize: 15,
                      fontWeight: selected || isToday ? '700' : '500',
                      color: selected ? '#fff' : disabled ? colors.border : colors.text,
                    }}>
                    {day}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function NavButton(props: { label: string; onPress: () => void; disabled?: boolean; accessibilityLabel: string }) {
  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel}
      style={{
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: props.disabled ? 'transparent' : colors.primarySoft,
      }}>
      <Text style={{ fontSize: 22, fontWeight: '700', color: props.disabled ? colors.border : colors.primary }}>
        {props.label}
      </Text>
    </Pressable>
  );
}
