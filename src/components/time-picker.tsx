import { View } from 'react-native';

import { Chip, ChipRow, Muted } from '@/components/ui';
import { space } from '@/constants/theme';

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const MINUTES = ['00', '15', '30', '45'];

type Props = {
  value: string | null; // « HH:MM » ou null (« je ne sais pas encore »)
  onChange: (value: string | null) => void;
};

// Choix de l'heure en deux touches : l'heure, puis les minutes.
export function TimePicker({ value, onChange }: Props) {
  const hour = value ? Number(value.slice(0, 2)) : null;
  const minute = value ? value.slice(3, 5) : null;
  const pad = (h: number) => String(h).padStart(2, '0');

  return (
    <View style={{ gap: space.sm }}>
      <ChipRow>
        <Chip label="Pas encore connue" selected={value === null} onPress={() => onChange(null)} />
        {HOURS.map((h) => (
          <Chip key={h} label={`${h}h`} selected={hour === h} onPress={() => onChange(`${pad(h)}:${minute ?? '00'}`)} />
        ))}
      </ChipRow>
      {value ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Muted>Minutes :</Muted>
          {MINUTES.map((m) => (
            <Chip key={m} label={m} selected={minute === m} onPress={() => onChange(`${pad(hour ?? 0)}:${m}`)} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
