import { Text, View } from 'react-native';

import { Badge, Button, Card, Label, Muted, Screen, Title } from '@/components/ui';
import { APP_NAME, SLOGAN } from '@/constants/brand';
import { colors, space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';

export default function Profil() {
  const { profile, session, signOut } = useAuth();

  return (
    <Screen>
      <Title>Profil</Title>

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View
            style={{
              width: 56,
              height: 56,
              borderRadius: 28,
              backgroundColor: colors.primarySoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Text style={{ fontSize: 18, fontWeight: '700', color: colors.primary }}>{profile?.initials}</Text>
          </View>
          <View style={{ gap: space.xs, flex: 1 }}>
            <Text style={{ fontSize: 18, fontWeight: '700', color: colors.text }}>
              {profile?.first_name} {profile?.last_name}
            </Text>
            <Muted>{session?.user.email}</Muted>
            {profile?.verified ? <Badge label="Identité vérifiée" tone="success" /> : <Badge label="Identité non vérifiée" tone="warning" />}
          </View>
        </View>
        <Muted>Les autres utilisateurs voient seulement « {profile?.initials} » tant qu'une demande n'est pas acceptée.</Muted>
      </Card>

      <Card>
        <Label>Rappel des règles</Label>
        <Muted>• Documents papier uniquement, enveloppe ouverte.</Muted>
        <Muted>• Aucune contrepartie pour le voyageur.</Muted>
        <Muted>• En cas de doute sur le contenu : refusez.</Muted>
      </Card>

      <Button title="Se déconnecter" variant="secondary" onPress={signOut} />

      <Muted style={{ textAlign: 'center' }}>
        {APP_NAME} · {SLOGAN}
      </Muted>
    </Screen>
  );
}
