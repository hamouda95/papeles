// Profil (version web) : choisir la taille du texte. Sur téléphone, c'est le
// réglage du système qui s'applique, la carte n'est pas affichée.
import { Platform, View } from 'react-native';

import { Card, Chip, Label, Muted } from '@/components/ui';
import { space } from '@/constants/theme';
import { setTextSize, TEXT_SIZES, useTextSize } from '@/lib/text-size';

export function TextSizeCard() {
  const current = useTextSize();
  if (Platform.OS !== 'web') return null;
  return (
    <Card>
      <Label>Taille du texte</Label>
      <Muted>S’ajoute au réglage de votre navigateur. La page garde sa mise en page.</Muted>
      <View role="radiogroup" aria-label="Taille du texte" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {TEXT_SIZES.map((s) => (
          <Chip key={s.value} label={s.label} selected={current === s.value} onPress={() => setTextSize(s.value)} />
        ))}
      </View>
    </Card>
  );
}
