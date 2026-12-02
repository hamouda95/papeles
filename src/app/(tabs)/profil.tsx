import { router } from 'expo-router';
import { Linking, Text, View } from 'react-native';

import { NotificationSettings } from '@/components/notification-settings';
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
        <Muted>Les autres utilisateurs voient seulement « {profile?.initials} » jusqu'au rendez-vous confirmé.</Muted>
        {!profile?.verified ? (
          <Button title="🪪 Vérifier mon identité" onPress={() => router.push('/verification')} />
        ) : null}
      </Card>

      <NotificationSettings />

      <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primarySoft }}>
        <Label>💚 Soutenir {APP_NAME}</Label>
        <Muted>L'app est gratuite et sans publicité. Un petit don aide à payer les serveurs et la vérification des membres.</Muted>
        <Button title="Faire un don" onPress={() => router.push('/soutenir')} />
      </Card>

      <Card>
        <Label>Rappel des règles</Label>
        <Muted>• Rendez-vous uniquement dans un lieu public (gare, aéroport).</Muted>
        <Muted>• Documents papier uniquement, enveloppe ouverte.</Muted>
        <Muted>• Aucune contrepartie pour le voyageur.</Muted>
        <Muted>• En cas de doute sur le contenu : refusez.</Muted>
        <Muted>
          • Ni photo ni sexe : on choisit sur le trajet, pas sur la personne. Seules les initiales sont visibles ; le
          prénom apparaît une fois le rendez-vous confirmé, pour se retrouver.
        </Muted>
      </Card>

      <Card>
        <Label>Un problème ?</Label>
        <Muted>Un voyageur ne vient pas, un document perdu, un comportement gênant : écrivez-nous, nous répondons vite.</Muted>
        <Button
          title="✉️ Contacter l'équipe"
          variant="secondary"
          onPress={() =>
            Linking.openURL(
              `mailto:contact.papeles@gmail.com?subject=${encodeURIComponent('Aide Papeles')}&body=${encodeURIComponent(
                `Mon e-mail de compte : ${session?.user.email ?? ''}\n\n`,
              )}`,
            )
          }
        />
      </Card>

      <Button title="Se déconnecter" variant="secondary" onPress={signOut} />

      <Muted style={{ textAlign: 'center' }}>
        {APP_NAME} · {SLOGAN}
      </Muted>
    </Screen>
  );
}
