import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { AlertsCard } from '@/components/alerts-card';
import { EditName } from '@/components/edit-name';
import { NotificationSettings } from '@/components/notification-settings';
import { HeroPage } from '@/components/page-hero';
import { TextSizeCard } from '@/components/text-size-card';
import { memberSince } from '@/components/trust';
import { Badge, Button, Card, Label, Muted, Bullets } from '@/components/ui';
import { APP_NAME, SLOGAN } from '@/constants/brand';
import { colors, space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { confirmAction } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import type { MyStats } from '@/lib/types';

export default function Profil() {
  const { profile, session, signOut } = useAuth();
  const [stats, setStats] = useState<MyStats | null>(null);
  useFocusEffect(
    useCallback(() => {
      supabase.rpc('my_stats').then(({ data }) => setStats((Array.isArray(data) ? data[0] : data) ?? null));
    }, []),
  );
  const rating = stats?.rating != null && stats.reviews > 0 ? Number(stats.rating).toLocaleString('fr-FR', { minimumFractionDigits: 1 }) : '—';

  return (
    <HeroPage title="Profil" subtitle={(memberSince(stats?.member_since) ?? ' ').replace(/^m/, 'M')}>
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
            <Text style={{ fontSize: 18, fontWeight: '700', color: colors.primary }} accessibilityElementsHidden importantForAccessibility="no">
              {profile?.initials?.replace(/[.\s]/g, '')}
            </Text>
          </View>
          <View style={{ gap: space.xs, flex: 1 }}>
            <Text style={{ fontSize: 18, fontWeight: '700', color: colors.text }}>
              {profile?.first_name} {profile?.last_name}
            </Text>
            <Muted>{session?.user.email}</Muted>
            {profile?.verified ? <Badge label="Identité vérifiée" tone="success" /> : <Badge label="Identité non vérifiée" tone="warning" />}
          </View>
        </View>
        <View style={styles.stats}>
          <Stat value={rating} label={stats?.reviews ? `⭐ ${stats.reviews} avis` : '⭐ note'} />
          <View style={styles.vsep} />
          <Stat value={String(stats?.deliveries ?? 0)} label="remises réussies" />
          <View style={styles.vsep} />
          <Stat value={profile?.verified ? '✓' : '—'} label="identité" />
        </View>
        <Muted>Les autres utilisateurs voient seulement « {profile?.initials} » jusqu'au rendez-vous confirmé.</Muted>
        <EditName />
        {!profile?.verified ? (
          <Button title="Vérifier mon identité" onPress={() => router.push('/verification')} />
        ) : null}
      </Card>

      <AlertsCard />

      <NotificationSettings />

      <TextSizeCard />

      <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primarySoft }}>
        <Label>Soutenir {APP_NAME}</Label>
        <Muted>L'app est gratuite et sans publicité. Un petit don aide à payer les serveurs et la vérification des membres.</Muted>
        <Button title="Faire un don" onPress={() => router.push('/soutenir')} />
      </Card>

      <Card>
        <Label>Rappel des règles</Label>
        <Bullets
          items={[
            'Rendez-vous uniquement dans un lieu public (gare, aéroport).',
            'Documents papier uniquement, enveloppe ouverte.',
            'Aucune contrepartie pour le voyageur.',
            'En cas de doute sur le contenu : refusez.',
            'Ni photo ni sexe : on choisit sur le trajet, pas sur la personne. Seules les initiales sont visibles ; le prénom apparaît une fois le rendez-vous confirmé, pour se retrouver.',
          ]}
        />
      </Card>

      <Card>
        <Label>Un problème ?</Label>
        <Muted>Un voyageur ne vient pas, un document perdu, un comportement gênant : voyez « Que faire si… » ou écrivez-nous.</Muted>
        <Button title="Règles, douane et « Que faire si… »" variant="secondary" onPress={() => router.push('/regles')} />
        <Button
          title="Contacter l'équipe"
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

      <Button title="Vos données et votre vie privée" variant="secondary" onPress={() => router.push('/donnees')} />
      <Button title="Qui sommes-nous · mentions légales" variant="secondary" onPress={() => router.push('/a-propos')} />
      <Button
        title="Se déconnecter"
        variant="secondary"
        onPress={() => confirmAction('Se déconnecter ?', 'Vous ne recevrez plus de notifications sur cet appareil.', signOut, 'Se déconnecter')}
      />

      <Muted style={{ textAlign: 'center' }}>
        {APP_NAME} · {SLOGAN}
      </Muted>
    </HeroPage>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.background, borderRadius: 16, paddingVertical: space.md },
  vsep: { width: 1, alignSelf: 'stretch', backgroundColor: colors.border },
  statValue: { fontSize: 22, fontWeight: '900', color: colors.text },
  statLabel: { fontSize: 12, fontWeight: '700', color: colors.textMuted, textAlign: 'center' },
});
