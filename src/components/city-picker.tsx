import { View } from 'react-native';

import { Chip, ChipRow, Label, Muted } from '@/components/ui';
import { space } from '@/constants/theme';
import type { City } from '@/lib/places';

type Props = {
  label: string;
  cities: City[];
  value: City | null;
  onChange: (city: City | null) => void;
  allowAny?: boolean; // affiche une puce « Toutes » (pour la recherche)
};

export function CityPicker({ label, cities, value, onChange, allowAny }: Props) {
  const countries = [...new Set(cities.map((c) => c.country))];
  return (
    <View style={{ gap: space.sm }}>
      <Label>{label}</Label>
      {allowAny ? (
        <ChipRow>
          <Chip label="Toutes" selected={!value} onPress={() => onChange(null)} />
        </ChipRow>
      ) : null}
      {countries.map((country) => (
        <View key={country} style={{ gap: space.xs }}>
          {countries.length > 1 ? <Muted>{country}</Muted> : null}
          <ChipRow>
            {cities
              .filter((c) => c.country === country)
              .map((c) => (
                <Chip
                  key={c.name}
                  label={c.name}
                  selected={value?.name === c.name}
                  onPress={() => onChange(value?.name === c.name && allowAny ? null : c)}
                />
              ))}
          </ChipRow>
        </View>
      ))}
    </View>
  );
}
