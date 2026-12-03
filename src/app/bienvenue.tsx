import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DataContent } from '@/components/data-content';
import { AboutContent } from '@/components/about-content';
import { RulesContent } from '@/components/rules-content';

import { Button, Card, ErrorText, Input, Label, Muted, Screen, Title, Bullets } from '@/components/ui';
import { colors, space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

export default function Bienvenue() {
  const { session, refreshProfile, signOut } = useAuth();
  // Connexion Google : prénom et nom pré-remplis (modifiables)
  const meta = (session?.user.user_metadata ?? {}) as { given_name?: string; family_name?: string; full_name?: string };
  const [firstName, setFirstName] = useState((meta.given_name ?? meta.full_name?.split(' ')[0] ?? '').slice(0, 50));
  const [lastName, setLastName] = useState(
    (meta.family_name ?? meta.full_name?.split(' ').slice(1).join(' ') ?? '').slice(0, 50),
  );
  const [accepted, setAccepted] = useState(false);
  const [sheet, setSheet] = useState<'regles' | 'donnees' | 'apropos' | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    if (firstName.trim().length < 2 || lastName.trim().length < 2) {
      setError('Indiquez votre prénom et votre nom.');
      return;
    }
    // Lettres (tous alphabets), espaces, tirets et apostrophes ; 40 caractères au plus
    const valid = /^[\p{L}][\p{L}\p{M} '’-]{1,39}$/u;
    if (!valid.test(firstName.trim()) || !valid.test(lastName.trim())) {
      setError('Prénom et nom : des lettres seulement, 40 caractères au plus.');
      return;
    }
    if (!accepted) {
      setError('Cochez « J’accepte ces règles » pour continuer.');
      return;
    }
    setLoading(true);
    const { error } = await supabase
      .from('profiles')
      .update({ first_name: firstName.trim(), last_name: lastName.trim() })
      .eq('id', session!.user.id);
    setLoading(false);
    if (error) setError(error.message);
    else await refreshProfile();
  }

  return (
    <Screen>
      {/* Règles et données lisibles avant de finir l'inscription */}
      <Modal visible={!!sheet} animationType="slide" onRequestClose={() => setSheet(null)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
          <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg }}>
            {sheet === 'regles' ? <RulesContent /> : sheet === 'apropos' ? <AboutContent /> : <DataContent />}
            <Button title="Fermer" variant="secondary" onPress={() => setSheet(null)} />
          </ScrollView>
        </SafeAreaView>
      </Modal>
      <Title subtitle="Pas de photo de profil : on choisit un trajet, pas une personne. Les autres ne voient que vos initiales jusqu'au rendez-vous confirmé.">
        Bienvenue
      </Title>

      <View style={{ gap: space.md }}>
        <Label>Prénom</Label>
        <Input value={firstName} onChangeText={setFirstName} autoComplete="given-name" textContentType="givenName" maxLength={40} accessibilityLabel="Prénom" />
        <Label>Nom</Label>
        <Input value={lastName} onChangeText={setLastName} autoComplete="family-name" textContentType="familyName" maxLength={40} accessibilityLabel="Nom" />
      </View>

      <Card>
        <Label>Les règles de la communauté</Label>
        <Bullets
          items={[
            "Uniquement des documents papier (pas d'objet, d'argent, de carte bancaire ni de chèque).",
            "L'enveloppe est remise ouverte : le voyageur vérifie le contenu.",
            'Service 100 % bénévole : aucune contrepartie pour le voyageur, ni argent ni cadeau.',
            "Le voyageur est bénévole : il n'est pas responsable d'une perte. Gardez une copie de vos documents.",
          ]}
        />
        <Text style={{ color: colors.primary, fontWeight: '700', paddingVertical: space.xs }} accessibilityRole="link" onPress={() => setSheet('regles')}>
          Lire toutes les règles (douane, responsabilités…) ›
        </Text>
        <Pressable
          onPress={() => setAccepted(!accepted)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: accepted }}
          aria-checked={accepted}
          hitSlop={8}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 }}>
          <View
            style={{
              width: 26,
              height: 26,
              borderRadius: 7,
              borderWidth: 2,
              borderColor: accepted ? colors.primary : colors.textMuted,
              backgroundColor: accepted ? colors.primary : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            {accepted ? <Text style={{ color: '#fff', fontWeight: '900' }}>✓</Text> : null}
          </View>
          <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text, flex: 1 }}>J'accepte ces règles</Text>
        </Pressable>
      </Card>

      <ErrorText message={error} />
      <Button title="Continuer" onPress={save} loading={loading} />
      <Text style={{ color: colors.textMuted, textAlign: 'center', textDecorationLine: 'underline' }} accessibilityRole="link" onPress={() => setSheet('donnees')}>
        Vos données et votre vie privée
      </Text>
      <Text style={{ color: colors.textMuted, textAlign: 'center', textDecorationLine: 'underline' }} accessibilityRole="link" onPress={() => setSheet('apropos')}>
        Qui sommes-nous · mentions légales
      </Text>
      <Button title="Se déconnecter" variant="secondary" onPress={signOut} />
    </Screen>
  );
}
