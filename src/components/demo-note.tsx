// Version de démonstration : les éléments déjà présents sont des exemples
// (les testeurs se demandaient « c'est le compte de qui ? »).
import { Text, View } from 'react-native';

import { colors, radius, space } from '@/constants/theme';
import { DEMO } from '@/lib/supabase';

export function DemoNote({ what }: { what: string }) {
  if (!DEMO) return null;
  return (
    <View style={{ backgroundColor: colors.warningSoft, borderRadius: radius.md, padding: space.md }}>
      <Text style={{ color: colors.text, fontSize: 13 }}>
        Démonstration : {what} déjà présents sont des exemples, pour essayer l'app sans attendre.
      </Text>
    </View>
  );
}
