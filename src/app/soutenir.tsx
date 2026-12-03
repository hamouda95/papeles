import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button, Card, Label, Muted, Screen, Title, Bullets } from '@/components/ui';
import { APP_NAME } from '@/constants/brand';
import { colors, radius, space } from '@/constants/theme';
import { DEMO } from '@/lib/supabase';
import { Heart } from '@/components/lucide';

const AMOUNTS = [
  { value: 2, label: '2 €', hint: 'Un café' },
  { value: 5, label: '5 €', hint: 'Une vérification d’identité' },
  { value: 10, label: '10 €', hint: 'Un mois de serveur' },
];

// Le paiement passera par l'achat intégré d'Apple / Google (« pourboire »),
// obligatoire sur les stores. Il sera branché quand l'association et les
// comptes développeur seront créés : en attendant, l'écran affiche un message.
const PAYMENTS_READY = false;

export default function Soutenir() {
  const [amount, setAmount] = useState(5);
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <Screen>
        <View style={{ height: space.xl }} />
        <View style={{ alignItems: 'center' }}>
          <Heart size={48} color={colors.primary} fill={colors.primarySoft} strokeWidth={1.8} aria-hidden />
        </View>
        <Title>Merci !</Title>
        <Muted>
          {DEMO
            ? `Dans la vraie app, votre don de ${amount} € serait réglé via l'App Store ou Google Play. Ici, c'est une démonstration : rien n'a été débité.`
            : `Les dons ouvrent bientôt. Merci de vouloir soutenir ${APP_NAME} !`}
        </Muted>
        <Button title="Retour" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Title subtitle={`${APP_NAME} est gratuit, sans publicité et repose sur des voyageurs bénévoles.`}>
        Soutenir {APP_NAME}
      </Title>

      <Card>
        <Label>À quoi servent les dons ?</Label>
        <Bullets
          items={[
            "Les serveurs et l'envoi des codes de connexion",
            "La vérification d'identité des membres",
            'Le suivi des vols en temps réel',
          ]}
        />
        <Muted>Les voyageurs ne reçoivent jamais d'argent : le service reste 100 % bénévole.</Muted>
      </Card>

      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {AMOUNTS.map((a) => {
          const selected = amount === a.value;
          return (
            <Pressable
              key={a.value}
              onPress={() => setAmount(a.value)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={{
                flex: 1,
                padding: space.md,
                borderRadius: radius.lg,
                borderWidth: 2,
                borderColor: selected ? colors.primary : colors.border,
                backgroundColor: selected ? colors.primarySoft : colors.surface,
                alignItems: 'center',
                gap: space.xs,
              }}>
              <Text style={{ fontSize: 22, fontWeight: '700', color: selected ? colors.primary : colors.text }}>{a.label}</Text>
              <Text style={{ fontSize: 12, color: colors.textMuted, textAlign: 'center' }}>{a.hint}</Text>
            </Pressable>
          );
        })}
      </View>

      <Button title={`Faire un don de ${amount} €`} onPress={() => setDone(true)} />
      <Muted style={{ textAlign: 'center' }}>
        {PAYMENTS_READY ? 'Paiement sécurisé par l’App Store ou Google Play.' : 'Paiement via l’App Store ou Google Play (bientôt disponible).'}
      </Muted>
    </Screen>
  );
}
